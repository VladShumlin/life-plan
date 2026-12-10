// Builds the generated parts of the coach from the quiz's own data in index.html, so the coach and the quiz
// never drift apart. When a user sends Claude Duet a link to SKILL.md, Duet saves only that one file, so it holds
// all the rules and data. The two pages the coach publishes are separate files (pages/), which the coach fetches
// by their raw GitHub link, which keeps SKILL.md small enough to fetch whole.
//
// The build replaces only the text between each pair of markers, and leaves the hand-written rest alone:
//   <!-- generated: quiz -->            the 73 statements, numbered, in the 8 rounds of the chat quiz
//   <!-- generated: scoring -->         the scoring key, precise enough to score the chat quiz by hand
//   <!-- generated: quests -->          the 21 quests
// Each ends at the matching <!-- /generated: … --> marker. Same input, same output: running it twice changes nothing.
//   <!-- generated: page-links -->      the raw links to the two pages, pinned to the commit that holds these exact
//                                       pages, so a saved coach always gets the pages it was tested with (and a
//                                       later change to the repo can't reach it). After changing a page: commit,
//                                       run the build again, commit SKILL.md. CI fails until the pin is fresh.
// It also writes the two pages:
//   skills/life-plan-coach/pages/quiz.html       scripts/quiz.template.html with the quiz data injected: the page the
//                                                coach publishes for each person (it scores itself and saves the block)
//   skills/life-plan-coach/pages/life-game.html  scripts/life-game.template.html with the quiz data injected
// and the README picture sources from the same pages:
//   docs/figures/src/quiz-example.html       the quiz page with the name Alex filled in
//   docs/figures/src/life-game-example.html  the life game page with its example data
// Then it zips the skill into dist/ (each GitHub Release attaches the zip).
// scripts/test-score.mjs checks that the quiz page and the scoring key both score exactly like index.html.
// Usage: node scripts/build-skill.mjs
import { readFileSync, writeFileSync, readdirSync, rmSync, mkdirSync, existsSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const html = readFileSync(join(root, "index.html"), "utf8");
const start = html.indexOf("/*__DATA_START__*/");
const end = html.indexOf("/*__DATA_END__*/");
if (start < 0 || end < 0) throw new Error("data markers not found in index.html");

// The data block is plain const declarations with no side effects. It is evaluated as code,
// so treat changes to it like code changes: review data-block edits in pull requests before building.
const { ITEMS, SCALES, QUESTS, ATTRS, LIKERT, CLASSES, EPITHETS, ACTS } = new Function(
  html.slice(start, end) + "\nreturn { ITEMS, SCALES, QUESTS, ATTRS, LIKERT, CLASSES, EPITHETS, ACTS };"
)();
const APP_VERSION = (html.match(/const APP_VERSION = "([^"]+)"/) || [])[1];
if (!APP_VERSION) throw new Error("APP_VERSION not found in index.html");

// Rules that live in index.html's code rather than its data (computeScores and archetype).
// scripts/test-score.mjs fails if the scoring key and index.html ever disagree.
const ROUNDS = 8;                                 // the chat quiz: 73 statements in 8 rounds
const CHECK_ANSWER = 4;                           // the attention check asks for "Agree"
const BALANCED_GAP = 12;                          // highest − lowest attribute below this: the balanced class
const BALANCED_EPITHET = "of the Balanced Path";

const SKILL_MAX = 200 * 1024;  // a guard against a runaway build, not a target
const QUIZ_MAX = 30 * 1024;    // the coach writes the quiz page out in full to publish it

const skillDir = join(root, "skills", "life-plan-coach");
const skillPath = join(skillDir, "SKILL.md");
const figDir = join(root, "docs", "figures", "src");
const SEP = " · ";

// ---- checks on the data, so the generated text stays unambiguous ----
const statKeys = Object.keys(SCALES);
const checks = ITEMS.filter((it) => it.s === "check");
if (checks.length !== 1 || ITEMS.some((it) => it.t.startsWith("-"))) throw new Error("expected one attention check and no item starting with -");
for (const it of ITEMS) {
  if (it.s !== "check" && !SCALES[it.s]) throw new Error(`item for unknown stat ${it.s}: ${it.t}`);
  if (/\n/.test(it.t)) throw new Error(`item text has a line break: ${it.t}`);
}
for (const k of statKeys) {
  const q = QUESTS[k];
  if (!q || q.steps.length !== 3) throw new Error(`stat ${k} needs a quest with 3 steps`);
  if (!ATTRS[SCALES[k].attr]) throw new Error(`stat ${k} has unknown attribute ${SCALES[k].attr}`);
  for (const f of [q.icon, q.title, q.why, SCALES[k].name, ...q.steps]) {
    if (f.includes(SEP) || /\n/.test(f)) throw new Error(`quest ${k}: "${f}" must not contain " · " or a line break`);
  }
}
if (Object.keys(QUESTS).length !== statKeys.length) throw new Error("expected one quest per stat");
for (const a of Object.keys(ATTRS)) if (!CLASSES[a] || !EPITHETS[a]) throw new Error(`attribute ${a} needs a class and an epithet`);

const N = ITEMS.length;
const scale = LIKERT.map((l, i) => `${i + 1} ${l}`).join(SEP);
const checkNo = ITEMS.indexOf(checks[0]) + 1;
const nosOf = (k) => ITEMS.map((it, i) => (it.s === k ? `${i + 1}${it.r ? "R" : ""}` : null)).filter(Boolean);

// ---- quiz: every statement in quiz order, grouped into the chat rounds ----
const sizes = Array.from({ length: ROUNDS }, (_, r) => Math.floor(N / ROUNDS) + (r >= ROUNDS - (N % ROUNDS) ? 1 : 0));
let quiz = `## Quiz\n\nThe ${N} statements, numbered in quiz order, in the ${ROUNDS} rounds of the chat quiz. Answers: ${scale}. ★ marks the attention check (the right answer is ${CHECK_ANSWER}); never show the ★.\n`;
let n = 0;
sizes.forEach((size, r) => {
  quiz += `\n**Round ${r + 1} of ${ROUNDS}** · statements ${n + 1}–${n + size}\n`;
  for (let j = 0; j < size; j++, n++) quiz += `${n + 1}. ${ITEMS[n].t}${ITEMS[n].s === "check" ? " ★" : ""}\n`;
});

// ---- scoring: computeScores and archetype in index.html, written out for scoring by hand ----
// A stat's score is round((mean − 1) / 4 × 100). It is written as a sum → score table per statement count,
// so nobody has to divide. Each entry is computed exactly the way computeScores computes it.
const counts = [...new Set(statKeys.map((k) => nosOf(k).length))].sort((a, b) => a - b);
const sumTable = (c) => Array.from({ length: 4 * c + 1 }, (_, j) => `${c + j}→${Math.round(((c + j) / c - 1) / 4 * 100)}`).join(SEP);
const attrKeys = Object.keys(ATTRS);
let key = `## Scoring key\n\nFor the chat quiz only (the quiz page scores itself). Score by hand from the ${N} answers in statement order; it gives exactly the numbers the quiz page gives.\n`;
key += "1. **Stat score.** Take the answers to its statements (table below). Flip each R: 6 − answer. Add them up, then read the score for that many statements:\n";
for (const c of counts) key += `   - ${c} statements, sum→score: ${sumTable(c)}\n`;
key += "   That is round((mean − 1) / 4 × 100), with .5 rounded up. The boss fight scores the same way.\n";
key += "2. **Attribute score** = round(mean of its stats' scores), .5 rounded up. **Overall** = round(mean of all 21 stat scores).\n";
key += `3. **Class.** Order the six attributes high to low; on a tie, keep the order of the attribute table. ` +
  `If highest − lowest < ${BALANCED_GAP}, the class is "${CLASSES.BALANCED.cls} ${BALANCED_EPITHET}". ` +
  `Otherwise it is the highest attribute's class, a space, then the second-highest attribute's epithet, for example "${CLASSES[attrKeys[0]].cls} ${EPITHETS[attrKeys[3]]}".\n`;
key += "4. **Top 3:** the stats high to low; on a tie, the one listed earlier first. **Lowest 3:** the stats low to high; on a tie, the one listed later first.\n";
key += "5. **First quest:** the first of the lowest 3 (the lowest stat; on a tie, the one listed later).\n";
key += `6. **Attention check:** statement ${checkNo} must be answered ${CHECK_ANSWER}. If it isn't, say the result is a rough sketch and can be retaken.\n\n`;
key += "| Key | Stat | Attribute | Statements (R = reverse-scored) |\n|---|---|---|---|\n";
for (const k of statKeys) key += `| \`${k}\` | ${SCALES[k].name} | ${ATTRS[SCALES[k].attr].name} | ${nosOf(k).join(", ")} |\n`;
key += "\n| Attribute | Class (if highest) | Epithet (if second) |\n|---|---|---|\n";
for (const a of attrKeys) key += `| ${ATTRS[a].icon} ${ATTRS[a].name} | ${CLASSES[a].cls} | ${EPITHETS[a]} |\n`;

// ---- quests, compact: key · icon · stat · title · why, then the 3 steps ----
let quests = "## Quests\n\nOne per stat. Each line: key · icon · stat · title · why it works. Then the 3 steps.\n";
for (const k of statKeys) {
  const q = QUESTS[k];
  quests += `\n\`${k}\`${SEP}${q.icon}${SEP}${SCALES[k].name}${SEP}${q.title}${SEP}${q.why}\n`;
  quests += q.steps.map((s, i) => `${i + 1}. ${s}`).join("\n") + "\n";
}

// ---- the two pages: a template with the quiz data put between its markers, and a "generated" note ----
// < is written as \u003c so the data can never close its <script> tag.
const M0 = "<!--QUIZ_DATA_START-->", M1 = "<!--QUIZ_DATA_END-->";
function fillTemplate(name, json, note) {
  const tpl = readFileSync(join(root, "scripts", name), "utf8");
  const i0 = tpl.indexOf(M0), i1 = tpl.indexOf(M1);
  if (i0 < 0 || i1 < i0) throw new Error(`quiz data markers not found in scripts/${name}`);
  const injected = `${M0}<script id="quiz" type="application/json">${json.replace(/</g, "\\u003c")}</script>`;
  return (tpl.slice(0, i0) + injected + tpl.slice(i1)).replace(/^<!DOCTYPE html>\n/i,
    (d) => `${d}<!-- Generated by scripts/build-skill.mjs from scripts/${name} and index.html. Do not edit by hand.${note ? " " + note : ""} -->\n`);
}
const pick = (obj, fn) => Object.fromEntries(Object.entries(obj).map(([k, v]) => [k, fn(v)]));

// The life game page: the coach replaces only its <script id="game"> block, per user.
const gameData = {
  LIKERT,
  SCALES: pick(SCALES, (s) => ({ name: s.name, attr: s.attr })),
  ATTRS: pick(ATTRS, (a) => ({ name: a.name, icon: a.icon })),
  CLASSES: pick(CLASSES, (c) => ({ cls: c.cls, tag: c.tag })),
  EPITHETS,
  QUESTS: pick(QUESTS, (q) => ({ icon: q.icon, title: q.title, steps: q.steps })),
};
const gamePage = fillTemplate("life-game.template.html", JSON.stringify(gameData), 'The coach replaces only the <script id="game"> block.');

// The quiz page: the coach publishes it as each user's own artifact, filling in only the <script id="cfg"> block.
// It carries only what the quiz needs, kept small because the coach writes the whole page out to publish it.
// Item order, scoring and the saved <life-plan> block mirror index.html (scripts/test-score.mjs checks this).
// Each stat lists its items in quiz order, reverse-scored ones marked with a leading "-". The part is the index
// in ACTS: the page shuffles items within each part, in ACTS order, like buildOrder in index.html (the attention
// check sits in the part actOf gives it).
const part = (act) => ACTS.findIndex((a) => a.key === act);
const quizData = {
  v: APP_VERSION,
  likert: LIKERT,
  scales: pick(SCALES, (s) => [s.name, s.attr, part(s.act), []]),
  check: [part("craft"), checks[0].t], // actOf in index.html puts the check in "craft"
  classes: Object.fromEntries(attrKeys.map((a) => [a, [CLASSES[a].cls, EPITHETS[a]]])),
  balanced: [CLASSES.BALANCED.cls],
  quests: pick(QUESTS, (q) => [q.icon, q.title, q.why, ...q.steps, q.anchor]),
};
ITEMS.forEach((it) => it.s !== "check" && quizData.scales[it.s][3].push((it.r ? "-" : "") + it.t));
if (Object.values(quizData.scales).some((s) => s[2] < 0)) throw new Error("the quiz page expects every stat in ACTS");
// One entry per line, no indent: small, and easy to write out without mistakes.
const flatLines = (obj) => "{" + Object.entries(obj).map(([k, v]) => {
  if (!v || typeof v !== "object" || (Array.isArray(v) && v.every((x) => typeof x !== "object"))) return `${JSON.stringify(k)}:${JSON.stringify(v)}`;
  const arr = Array.isArray(v);
  const rows = arr ? v.map((x) => JSON.stringify(x)) : Object.entries(v).map(([kk, vv]) => `${JSON.stringify(kk)}:${JSON.stringify(vv)}`);
  return `${JSON.stringify(k)}:${arr ? "[" : "{"}\n${rows.join(",\n")}${arr ? "]" : "}"}`;
}).join(",\n") + "}";
// The page's own CSS and script lose their comments and indentation: they are for maintainers, not for the coach.
const lean = (page) => page.replace(/<(style|script)>([\s\S]*?)<\/\1>/g, (m, tag, body) =>
  `<${tag}>${body.replace(/^[ \t]*\/\*[\s\S]*?\*\/[ \t]*\n/gm, "").replace(/^[ \t]+/gm, "")}</${tag}>`);
const quizPage = lean(fillTemplate("quiz.template.html", flatLines(quizData), ""));
const CFG = '<script id="cfg" type="application/json">{"name":"","avatar":""}</script>';
if (!quizPage.includes(CFG)) throw new Error("the empty cfg block was not found in scripts/quiz.template.html");
const kb = (s) => (Buffer.byteLength(s) / 1024).toFixed(1) + " KB";
if (Buffer.byteLength(quizPage) > QUIZ_MAX) throw new Error(`the quiz page is ${kb(quizPage)}; keep it at 30 KB or less`);
for (const [name, page] of [["quiz", quizPage], ["life game", gamePage]]) {
  if (!page.trimEnd().endsWith("</html>")) throw new Error(`the ${name} page must end with </html>: the coach checks that to spot a cut-off fetch`);
}

// The README pictures use the real pages (docs/figures/src/hero.html shows both). The quiz copy has the
// example person's name filled in, the life game copy keeps the template's example data.
mkdirSync(figDir, { recursive: true });
const writeIfChanged = (path, text) => { if (!existsSync(path) || readFileSync(path, "utf8") !== text) writeFileSync(path, text); };
writeIfChanged(join(figDir, "quiz-example.html"), quizPage.replace(CFG, CFG.replace('{"name":"","avatar":""}', '{"name":"Alex","avatar":"🦊"}')));
writeIfChanged(join(figDir, "life-game-example.html"), gamePage);
const pagesDir = join(skillDir, "pages");
mkdirSync(pagesDir, { recursive: true });
writeIfChanged(join(pagesDir, "quiz.html"), quizPage);
writeIfChanged(join(pagesDir, "life-game.html"), gamePage);

// ---- write the sections between their markers ----
function fill(src, name, body) {
  const open = `<!-- generated: ${name} -->`, close = `<!-- /generated: ${name} -->`;
  const a = src.indexOf(open), b = src.indexOf(close);
  if (a < 0 || b < a) throw new Error(`SKILL.md needs the markers ${open} … ${close}`);
  if (src.indexOf(open, a + 1) >= 0 || src.indexOf(close, b + 1) >= 0) throw new Error(`SKILL.md has the ${name} markers twice`);
  if (body.includes(open) || body.includes(close)) throw new Error(`the ${name} section contains its own marker`);
  return src.slice(0, a + open.length) + "\n" + body.trimEnd() + "\n" + src.slice(b);
}
// ---- page links, pinned to the newest commit whose pages match these exactly ----
const PAGES_REL = "skills/life-plan-coach/pages";
const gitOut = (...a) => { try { return execFileSync("git", a, { cwd: root, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }); } catch { return null; } };
const pinSha = (gitOut("log", "-1", "--format=%H", "--", PAGES_REL) || "").trim();
const pinned = /^[0-9a-f]{40}$/.test(pinSha) &&
  gitOut("show", `${pinSha}:${PAGES_REL}/quiz.html`) === quizPage && gitOut("show", `${pinSha}:${PAGES_REL}/life-game.html`) === gamePage;
const rawLink = (f) => `https://raw.githubusercontent.com/vladshumlin/life-plan/${pinSha}/${PAGES_REL}/${f}`;
const currentLinks = (() => { const s = readFileSync(skillPath, "utf8"), o = "<!-- generated: page-links -->", c = "<!-- /generated: page-links -->"; return s.slice(s.indexOf(o) + o.length, s.indexOf(c)).trim(); })();
const pageLinks = pinned ? `- Quiz page: ${rawLink("quiz.html")}\n- Life game page: ${rawLink("life-game.html")}` : currentLinks;
if (!pinned) console.warn("pages/ changed since its last commit: commit it, then run this build again to pin the page links");

const sections = [["quiz", quiz], ["scoring", key], ["quests", quests], ["page-links", pageLinks]];
const before = readFileSync(skillPath, "utf8");
const skill = sections.reduce((s, [name, body]) => fill(s, name, body), before);
if (Buffer.byteLength(skill) > SKILL_MAX) throw new Error(`SKILL.md would be ${kb(skill)}; something is runaway (the guard is 200 KB)`);
writeIfChanged(skillPath, skill);

// The skill folder holds SKILL.md and the two pages, nothing else.
const extra = readdirSync(skillDir).filter((f) => !["SKILL.md", "pages", ".DS_Store"].includes(f))
  .concat(readdirSync(pagesDir).filter((f) => !["quiz.html", "life-game.html", ".DS_Store"].includes(f)).map((f) => "pages/" + f));
if (extra.length) throw new Error(`skills/life-plan-coach holds only SKILL.md and pages/{quiz,life-game}.html; found: ${extra.join(", ")}`);

// Zip with the folder at the top level, which is what claude.ai skill upload expects.
const zipPath = join(root, "dist", "life-plan-coach.zip");
mkdirSync(join(root, "dist"), { recursive: true });
rmSync(zipPath, { force: true });
execFileSync("zip", ["-r", "-X", "-q", zipPath, "life-plan-coach", "-x", "*.DS_Store"], { cwd: join(root, "skills") });

const lines = skill.split("\n").length - (skill.endsWith("\n") ? 1 : 0);
console.log(`SKILL.md: ${kb(skill)}, ${lines} lines${skill === before ? " (unchanged)" : ""} · sections: ` +
  sections.map(([name, body]) => `${name} ${kb(body)}`).join(", ") +
  ` · pages: quiz ${kb(quizPage)}, life game ${kb(gamePage)} · ${N} statements · ${statKeys.length} quests · zip: dist/life-plan-coach.zip`);
