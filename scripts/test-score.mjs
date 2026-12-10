// Checks the life-plan-coach skill against index.html, the source of the quiz.
//  1. The quiz page (skills/life-plan-coach/pages/quiz.html) scores exactly like index.html: the same items and reverse flags, the
//     same order rule, and the <life-plan> block it saves for the coach matches the one in index.html's kickoffText,
//     field by field.
//  2. The scoring key in SKILL.md (used for the chat quiz): scoring by hand with only what the key says gives
//     index.html's computeScores, overall, class and epithet, top and lowest 3, and first quest.
//     Both run on the example person (exampleState), a balanced set, a failed attention check and 300 random sets.
//  3. The Quiz and Quests sections of SKILL.md match index.html's statements and quests.
//  4. The skill's shape: SKILL.md plus pages/, its frontmatter, the raw page links in SKILL.md, the zip, the life
//     game page, and the README figure copies of both pages.
// Usage: node scripts/build-skill.mjs && node scripts/test-score.mjs
import { readFileSync, readdirSync, existsSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import assert from "node:assert/strict";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const html = readFileSync(join(root, "index.html"), "utf8");
const dataBlock = html.slice(html.indexOf("/*__DATA_START__*/"), html.indexOf("/*__DATA_END__*/"));
const skillDir = join(root, "skills", "life-plan-coach");
const skill = readFileSync(join(skillDir, "SKILL.md"), "utf8");

// ---- index.html: its own data and scoring functions ----
// Pull one top-level function's source out of a page by matching braces.
function fnSource(name, src = html, file = "index.html") {
  const at = src.indexOf(`function ${name}(`);
  if (at < 0) throw new Error(`function ${name} not found in ${file}`);
  let depth = 0;
  for (let i = src.indexOf("{", at); i < src.length; i++) {
    if (src[i] === "{") depth++;
    else if (src[i] === "}" && --depth === 0) return src.slice(at, i + 1);
  }
  throw new Error(`unbalanced braces in ${name}`);
}
const appVersion = html.match(/const APP_VERSION = "([^"]+)"/)[1];
// window, state and Date are parameters, so kickoffText reads the test's values.
const page = new Function("window", "state", "Date",
  dataBlock + `\nconst TOTAL = ITEMS.length, APP_VERSION = "${appVersion}", QUIZ_URL = "(retake url)", COACH_RULES = "(coach rules)";\n` +
  ["rev", "computeScores", "archetype", "exampleState", "shuffle", "actOf", "buildOrder", "kickoffText"].map((n) => fnSource(n)).join("\n") +
  "\nreturn { ITEMS, ACTS, SCALES, ATTRS, QUESTS, LIKERT, computeScores, archetype, exampleState, actOf, buildOrder, kickoffText };"
);
const FixedDate = class extends Date { constructor(...a) { super(...(a.length ? a : ["2026-12-10T12:00:00Z"])); } };
const pageState = { _results: null }, indexState = { quest: null };
const index = page(pageState, indexState, FixedDate);

// What index.html shows for one set of answers (renderResults): scores, class, overall, top and lowest 3, quest.
function indexProfile(ans) {
  const { scores, attrs, checkPassed } = index.computeScores(ans);
  const arch = index.archetype(attrs), all = Object.values(scores);
  const sorted = Object.entries(scores).sort((a, b) => b[1] - a[1]);
  const low3 = sorted.slice(-3).reverse().map(([k]) => k);
  return { scores, attrs, checkPassed, cls: `${arch.cls} ${arch.epi}`, overall: Math.round(all.reduce((s, v) => s + v, 0) / all.length),
    top3: sorted.slice(0, 3).map(([k]) => k), low3, quest: low3[0] };
}

// The answer sets both checks run on.
const { answers, name, avatar } = index.exampleState();
const checkAt = index.ITEMS.findIndex((it) => it.s === "check");
const missed = answers.slice(); missed[checkAt] = 2;
let seed = 42;
const rand = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648);
const sets = [["example", answers], ["all 3s (balanced)", index.ITEMS.map(() => 3)], ["failed check", missed],
  ...[1, 2, 4, 5].map((v) => [`all ${v}s`, index.ITEMS.map(() => v)]),
  ...Array.from({ length: 300 }, (_, i) => [`random #${i}`, index.ITEMS.map(() => 1 + Math.floor(rand() * 5))])];

// ---- SKILL.md: its generated sections ----
function section(name) {
  const open = `<!-- generated: ${name} -->`, close = `<!-- /generated: ${name} -->`;
  const a = skill.indexOf(open), b = skill.indexOf(close);
  assert.ok(a >= 0 && b > a, `SKILL.md has the ${name} section (run node scripts/build-skill.mjs)`);
  assert.equal(skill.indexOf(open, a + 1), -1, `the ${name} markers appear once`);
  return skill.slice(a + open.length, b).trim();
}
const pageFile = (f) => readFileSync(join(skillDir, "pages", f), "utf8");
const hand = skill.slice(0, skill.indexOf("<!-- generated: quiz -->"));
for (const h of ["**Quiz**", "**Scoring key**", "**Quests**", "**Pages**"]) {
  assert.ok(hand.includes(h), `the hand-written part points to ${h}`);
}

// ======== 1. The quiz page: it scores itself and saves the <life-plan> block ========
const quizHtml = pageFile("quiz.html");
const dataMatch = quizHtml.match(/<script id="quiz" type="application\/json">([\s\S]*?)<\/script>/);
assert.ok(dataMatch, "the quiz page has its quiz data block");
const quizData = JSON.parse(dataMatch[1]);
const quiz = new Function("D", ["flat", "score", "block", "order"].map((n) => fnSource(n, quizHtml, "the quiz page")).join("\n") +
  "\nconst IT = flat(D);\nreturn { IT, score, block, order };")(quizData);

// Same items, stats and reverse flags as index.html; the page keeps them in its own order.
const itemKey = (s, t) => `${s}\u0000${t}`;
const indexAt = new Map(index.ITEMS.map((it, i) => [itemKey(it.s, it.t), i]));
assert.equal(quiz.IT.length, index.ITEMS.length, "quiz page item count");
const toIndex = quiz.IT.map(([s, t, r]) => {
  const i = indexAt.get(itemKey(s, t));
  assert.ok(i !== undefined, `quiz page item not in index.html: ${t}`);
  assert.equal(r, !!index.ITEMS[i].r, `reverse flag: ${t}`);
  return i;
});
assert.equal(new Set(toIndex).size, index.ITEMS.length, "every index.html item appears once in the quiz page");
const asQuiz = (ans) => toIndex.map((i) => ans[i]);

// Same order rule: the same part at every position, and the same items in each part.
const quizPart = (j) => index.ACTS[quiz.IT[j][3]].key;
const idxOrder = index.buildOrder(), qOrder = quiz.order();
assert.deepEqual(qOrder.map(quizPart), idxOrder.map((i) => index.actOf(index.ITEMS[i])), "order: part at each position");
for (const a of index.ACTS) {
  const want = idxOrder.filter((i) => index.actOf(index.ITEMS[i]) === a.key).sort((x, y) => x - y);
  const got = qOrder.filter((j) => quizPart(j) === a.key).map((j) => toIndex[j]).sort((x, y) => x - y);
  assert.deepEqual(got, want, `order: items in ${a.key}`);
}

// The saved block is index.html's <life-plan> block (only that part of kickoffText), minus any retake line.
function indexBlock(ans) {
  const p = indexProfile(ans), sorted = Object.entries(p.scores).sort((a, b) => b[1] - a[1]);
  pageState._results = { scores: p.scores, attrs: p.attrs, arch: index.archetype(p.attrs), overall: p.overall,
    low3: sorted.slice(-3).reverse(), top3: sorted.slice(0, 3) };
  Object.assign(indexState, { name, avatar, intensity: "firm", quest: p.quest });
  const full = index.kickoffText();
  const b = full.slice(full.indexOf("<life-plan "), full.indexOf("</life-plan>") + "</life-plan>".length);
  assert.ok(b.startsWith("<life-plan "), "index.html's kickoffText has a <life-plan> block");
  return b.replace(/^retake: .*\n/m, "");
}
// "key: value" lines, with numbered lines (steps, retest) joined to the field above them.
function fields(b) {
  const lines = b.split("\n"), out = { open: lines[0], close: lines[lines.length - 1] };
  let k = null;
  for (const l of lines.slice(1, -1)) {
    const m = /^([a-z]+(?: \([^)]*\))?): ?(.*)$/.exec(l);
    if (m) out[(k = m[1])] = m[2];
    else { assert.ok(k, `line before any field: ${l}`); out[k] += "\n" + l; }
  }
  return out;
}
function compareBlock(ans, label) {
  const want = indexBlock(ans), got = quiz.block(quiz.score(asQuiz(ans)), name, avatar, "2026-12-10");
  const fw = fields(want), fg = fields(got);
  assert.deepEqual(Object.keys(fg), Object.keys(fw), `${label}: field names`);
  for (const f of Object.keys(fw)) assert.equal(fg[f], fw[f], `${label}: field "${f}"`);
  assert.equal(got, want, `${label}: whole block`);
  assert.equal(quiz.score(asQuiz(ans)).ok, index.computeScores(ans).checkPassed, `${label}: attention check`);
  return fg;
}
const fg = compareBlock(answers, "example");
assert.equal(fg.intensity, "firm");
assert.ok(!("retake" in fg), "no retake line");
assert.equal(fg.open, `<life-plan v="${appVersion}" date="2026-12-10">`);
assert.equal(quiz.score(asQuiz(missed)).ok, false, "the attention check fails when it should");
for (const [label, ans] of sets.slice(1)) compareBlock(ans, label);

// Artifact-frame rules, checked on the page as it sits in SKILL.md.
const cfg = '<script id="cfg" type="application/json">{"name":"","avatar":""}</script>';
assert.ok(quizHtml.includes(cfg), "the quiz page has the empty cfg block");
assert.match(quizHtml, /<\/title>\n<meta name="claude:search" content="[^"<]+">/, "claude:search meta right after <title>");
assert.ok(!/</.test(dataMatch[1]), "no raw < in the quiz data");
assert.ok(!/clipboard|execCommand|copy|paste/i.test(quizHtml.replace(dataMatch[1], "")), "the quiz page has no copy or paste");
assert.match(quizHtml, /db\.doc\("result\/latest"\)\.set\(\{block:/, "the quiz page saves its block at result/latest");
const script = quizHtml.slice(quizHtml.lastIndexOf("<script>"));
for (const bad of [/\balert\(/, /\bprompt\(/, /\bconfirm\(/, /\bprint\(/, /\bfetch\(/, /XMLHttpRequest/, /\.download\b/, /location\.search/, /https?:\/\//]) {
  assert.ok(!bad.test(script), `the quiz page script must not use ${bad}`);
}
const quizKb = (Buffer.byteLength(quizHtml) / 1024).toFixed(1);
assert.ok(Buffer.byteLength(quizHtml) <= 30 * 1024, `the quiz page is ${quizKb} KB; the cap is 30 KB`);
console.log(`quiz page matches index.html: ${index.ITEMS.length} items, same order rule, the <life-plan> block field by field ` +
  `(example, balanced, failed check, constant sets, 300 random), ${quizKb} KB`);

// ======== 2. The scoring key, for the chat quiz: score by hand with only what it says ========
const keyText = section("scoring");
// The rules the hand scorer below follows, as the key words them.
for (const rule of [".5 rounded up", "keep the order of the attribute table", "on a tie, the one listed earlier first",
  "on a tie, the one listed later first", "the first of the lowest 3", "Flip each R: 6 − answer"]) {
  assert.ok(keyText.includes(rule), `the scoring key says "${rule}"`);
}
const sumTables = {};
for (const m of keyText.matchAll(/^\s*- (\d+) statements, sum→score: (.+)$/gm)) {
  sumTables[m[1]] = new Map(m[2].split(" · ").map((p) => p.split("→").map(Number)));
}
const tableRows = (header) => {
  const at = keyText.indexOf(header);
  assert.ok(at >= 0, `the scoring key has the table "${header}"`);
  const lines = keyText.slice(at).split("\n").slice(2);
  const end = lines.findIndex((l) => !l.startsWith("|"));
  return lines.slice(0, end < 0 ? lines.length : end).map((l) => l.slice(1, -1).split("|").map((c) => c.trim()));
};
const statRows = tableRows("| Key | Stat | Attribute |").map(([k, n, a, nos]) => ({
  key: k.replace(/`/g, ""), name: n, attr: a,
  nos: nos.split(", ").map((x) => ({ no: parseInt(x, 10), r: x.endsWith("R") })),
}));
const attrRows = tableRows("| Attribute | Class").map(([a, cls, epi]) => ({ name: a.replace(/^\S+ /, ""), cls, epi }));
const gap = Number(keyText.match(/If highest − lowest < (\d+), the class is "([^"]+)"/)[1]);
const balancedClass = keyText.match(/If highest − lowest < \d+, the class is "([^"]+)"/)[1];
const [, checkNo, checkRight] = keyText.match(/statement (\d+) must be answered (\d)/).map(Number);

// The key's own tables, checked against index.html's data and its rounding.
assert.deepEqual(statRows.map((r) => r.key), Object.keys(index.SCALES), "the key lists every stat, in index.html's order");
for (const r of statRows) {
  assert.equal(r.name, index.SCALES[r.key].name, `${r.key}: name`);
  assert.equal(r.attr, index.ATTRS[index.SCALES[r.key].attr].name, `${r.key}: attribute`);
  const want = index.ITEMS.map((it, i) => (it.s === r.key ? { no: i + 1, r: !!it.r } : null)).filter(Boolean);
  assert.deepEqual(r.nos, want, `${r.key}: statements and R marks`);
  const t = sumTables[r.nos.length];
  assert.ok(t, `a sum table for ${r.nos.length} statements`);
}
for (const [c, t] of Object.entries(sumTables)) {
  assert.equal(t.size, 4 * c + 1, `the ${c}-statement table covers every sum`);
  for (const [s, v] of t) assert.equal(v, Math.round((s / c - 1) / 4 * 100), `${c} statements, sum ${s}`);
}
assert.deepEqual(attrRows.map((a) => a.name), Object.values(index.ATTRS).map((a) => a.name), "the key lists every attribute, in order");
assert.equal(index.ITEMS[checkNo - 1].s, "check", "the attention check number");

// Scoring by hand: sums and lookups, whole-number rounding, the tie rules as written. Nothing from index.html.
const half = (sum, n) => Math.floor((2 * sum + n) / (2 * n)); // round(sum / n), .5 rounded up, in whole numbers
function byHand(ans) {
  const scores = {};
  for (const r of statRows) scores[r.key] = sumTables[r.nos.length].get(r.nos.reduce((s, x) => s + (x.r ? 6 - ans[x.no - 1] : ans[x.no - 1]), 0));
  const attrs = attrRows.map((a) => {
    const mem = statRows.filter((r) => r.attr === a.name);
    return { ...a, score: half(mem.reduce((s, r) => s + scores[r.key], 0), mem.length) };
  });
  const ranked = attrs.slice().sort((x, y) => y.score - x.score); // a stable sort keeps the table order on ties
  const cls = ranked[0].score - ranked[ranked.length - 1].score < gap ? balancedClass : `${ranked[0].cls} ${ranked[1].epi}`;
  const high = statRows.slice().sort((x, y) => scores[y.key] - scores[x.key]);           // ties: listed earlier first
  const low = statRows.slice().reverse().sort((x, y) => scores[x.key] - scores[y.key]);  // ties: listed later first
  const all = statRows.reduce((s, r) => s + scores[r.key], 0);
  return { scores, attrs: Object.fromEntries(attrs.map((a) => [a.name, a.score])), checkPassed: ans[checkNo - 1] === checkRight,
    cls, overall: half(all, statRows.length), top3: high.slice(0, 3).map((r) => r.key), low3: low.slice(0, 3).map((r) => r.key), quest: low[0].key };
}
const attrName = (k) => index.ATTRS[k].name;
for (const [label, ans] of sets) {
  const want = indexProfile(ans), got = byHand(ans);
  assert.deepEqual(got.scores, want.scores, `${label}: stat scores by hand`);
  assert.deepEqual(got.attrs, Object.fromEntries(Object.entries(want.attrs).map(([k, v]) => [attrName(k), v])), `${label}: attributes by hand`);
  for (const f of ["checkPassed", "cls", "overall", "quest"]) assert.equal(got[f], want[f], `${label}: ${f} by hand`);
  assert.deepEqual(got.top3, want.top3, `${label}: top 3 by hand`);
  assert.deepEqual(got.low3, want.low3, `${label}: lowest 3 by hand`);
}
// Known values for the example person (exampleState in index.html).
const alex = byHand(answers);
for (const [k, v] of Object.entries({ selfctl: 31, vital: 42, money: 42, open: 81, mindset: 81, agree: 75 })) assert.equal(alex.scores[k], v, `${k} should be ${v}`);
assert.equal(alex.cls, "The Sage of the Open Heart");
assert.equal(alex.overall, 60);
assert.equal(alex.quest, "selfctl");
assert.equal(byHand(index.ITEMS.map(() => 3)).cls, balancedClass, "all 3s give the balanced class");
assert.equal(byHand(missed).checkPassed, false, "a failed attention check shows by hand");
console.log(`scoring key matches index.html by hand: ${statRows.length} stats, ${attrRows.length} attributes, class, overall, ` +
  `top and lowest 3, first quest (${sets.length} answer sets; Alex: "${alex.cls}", overall ${alex.overall}, quest ${alex.quest})`);

// ======== 3. The Quiz and Quests sections ========
const quizText = section("quiz");
const statements = [...quizText.matchAll(/^(\d+)\. (.*)$/gm)].map((m) => [Number(m[1]), m[2]]);
assert.deepEqual(statements.map(([no]) => no), index.ITEMS.map((_, i) => i + 1), "Quiz: statements numbered 1–73 in order");
statements.forEach(([no, t]) => {
  const it = index.ITEMS[no - 1];
  assert.equal(t, it.t + (it.s === "check" ? " ★" : ""), `Quiz: statement ${no}`);
});
const rounds = [...quizText.matchAll(/^\*\*Round (\d+) of (\d+)\*\* · statements (\d+)–(\d+)$/gm)].map((m) => m.slice(1).map(Number));
assert.equal(rounds.length, 8, "Quiz: 8 rounds");
rounds.forEach(([r, of, a, b], i) => {
  assert.equal(r, i + 1); assert.equal(of, 8);
  assert.equal(a, i ? rounds[i - 1][3] + 1 : 1, `round ${r} starts where the last ended`);
  const listed = quizText.split(/^\*\*Round /m)[r].match(/^\d+\. /gm).length;
  assert.equal(listed, b - a + 1, `round ${r} lists its statements`);
});
assert.equal(rounds[7][3], index.ITEMS.length, "Quiz: the rounds cover every statement");
assert.ok(index.LIKERT.every((l, i) => quizText.includes(`${i + 1} ${l}`)), "Quiz: the answer scale");

const questText = section("quests");
const questBlocks = [...questText.matchAll(/^`(\w+)` · (.+?) · (.+?) · (.+?) · (.+)\n1\. (.+)\n2\. (.+)\n3\. (.+)$/gm)];
assert.deepEqual(questBlocks.map((m) => m[1]), Object.keys(index.QUESTS), "Quests: one per stat, in order");
for (const [, k, icon, stat, title, why, ...steps] of questBlocks) {
  const q = index.QUESTS[k];
  assert.deepEqual({ icon, stat, title, why, steps }, { icon: q.icon, stat: index.SCALES[k].name, title: q.title, why: q.why, steps: q.steps }, `Quests: ${k}`);
}
console.log(`Quiz and Quests sections match index.html: ${statements.length} statements in ${rounds.length} rounds, ${questBlocks.length} quests`);

// ======== 4. The skill's shape ========
const fm = skill.match(/^---\n([\s\S]*?)\n---\n/);
assert.ok(fm, "SKILL.md starts with frontmatter");
assert.equal(fm[1].match(/^name: (.+)$/m)[1], "life-plan-coach", "frontmatter name");
const desc = fm[1].match(/^description: (.+)$/m)[1];
assert.ok(desc.length <= 1024, `description is ${desc.length} chars; the limit is 1024`);
assert.ok(!/[<>]/.test(desc), "description has no < or >");
assert.deepEqual(readdirSync(skillDir).filter((f) => f !== ".DS_Store").sort(), ["SKILL.md", "pages"], "the skill folder holds SKILL.md and pages/");
assert.deepEqual(readdirSync(join(skillDir, "pages")).filter((f) => f !== ".DS_Store").sort(), ["life-game.html", "quiz.html"], "pages/ holds the two pages");
// SKILL.md links each page by its raw GitHub URL, pinned to a commit that holds exactly this page (never main,
// so a change to the repo can't reach coaches people already saved).
const pins = [...skill.matchAll(/https:\/\/raw\.githubusercontent\.com\/vladshumlin\/life-plan\/([^/\s]+)\/skills\/life-plan-coach\/pages\/(quiz|life-game)\.html/g)];
assert.deepEqual(pins.map((m) => m[2]), ["quiz", "life-game"], "SKILL.md links both pages");
for (const [, ref, name] of pins) {
  assert.match(ref, /^[0-9a-f]{40}$/, `the ${name} link is pinned to a commit, not ${ref}`);
  const committed = execFileSync("git", ["show", `${ref}:skills/life-plan-coach/pages/${name}.html`], { cwd: root, encoding: "utf8" });
  assert.equal(committed, pageFile(`${name}.html`), `the pinned commit holds this exact ${name} page (commit pages/, then rebuild)`);
  assert.ok(committed.trimEnd().endsWith("</html>"), `${name}.html ends with </html> (the coach's cut-off check)`);
}
assert.ok(Buffer.byteLength(skill) <= 64 * 1024, "SKILL.md stays small enough to fetch whole (64 KB)");
assert.ok(!/```html/.test(skill), "SKILL.md no longer inlines a page");
assert.ok(Buffer.byteLength(skill) <= 200 * 1024, "SKILL.md is under the 200 KB guard");
for (const old of ["references/", "assets/", "score.py", "quiz-in-chat", "retest-items"]) assert.ok(!skill.includes(old), `SKILL.md no longer mentions ${old}`);
const zip = join(root, "dist", "life-plan-coach.zip");
assert.ok(existsSync(zip), "dist/life-plan-coach.zip exists (run node scripts/build-skill.mjs first)");
const entries = execFileSync("unzip", ["-Z1", zip], { encoding: "utf8" }).trim().split("\n").filter((e) => e !== "life-plan-coach/");
assert.deepEqual(entries.sort(), ["life-plan-coach/SKILL.md", "life-plan-coach/pages/", "life-plan-coach/pages/life-game.html", "life-plan-coach/pages/quiz.html"], "the zip holds SKILL.md and the two pages");

// The life game page: its scripts parse, its data blocks hold valid JSON with every stat and quest.
const gameHtml = pageFile("life-game.html");
for (const js of [...gameHtml.matchAll(/<script>([\s\S]*?)<\/script>/g)].map((m) => m[1])) new Function(js);
const gameQuiz = JSON.parse(gameHtml.match(/<script id="quiz" type="application\/json">([\s\S]*?)<\/script>/)[1]);
assert.deepEqual(Object.keys(gameQuiz.SCALES), Object.keys(index.SCALES), "life game page: every stat");
assert.deepEqual(Object.keys(gameQuiz.QUESTS), Object.keys(index.QUESTS), "life game page: every quest");
assert.ok(JSON.parse(gameHtml.match(/<script id="game" type="application\/json">([\s\S]*?)<\/script>/)[1]).hero, "life game page: example game block");
for (const js of [...quizHtml.matchAll(/<script>([\s\S]*?)<\/script>/g)].map((m) => m[1])) new Function(js);

// The README pictures use the same pages.
const fig = (f) => readFileSync(join(root, "docs", "figures", "src", f), "utf8");
assert.equal(fig("quiz-example.html"), quizHtml.replace(cfg, cfg.replace('{"name":"","avatar":""}', '{"name":"Alex","avatar":"🦊"}')), "quiz-example.html is the quiz page with Alex filled in");
assert.equal(fig("life-game-example.html"), gameHtml, "life-game-example.html is the life game page");
console.log(`skill shape OK: SKILL.md (${(Buffer.byteLength(skill) / 1024).toFixed(1)} KB), description ${desc.length} chars, zip, life game page, figure copies`);

// The coach's escape rule must name < literally (a plain "<" there would make the rule a no-op).
{
  const { readFileSync: rf } = await import("node:fs");
  const sk = rf(new URL("../skills/life-plan-coach/SKILL.md", import.meta.url), "utf8");
  if (/as `<`/.test(sk) || !/as `\\u003c`/.test(sk)) { console.error("SKILL.md: the escape rule must say: write every `<` as `\\u003c`"); process.exit(1); }
  console.log("escape rule OK");
}

// Start-up and setup rules: the channel opens first and without asking, the life game comes before the plan,
// and the setup steps stay robust (handover, routines, intensity, voice).
{
  const { readFileSync: rf } = await import("node:fs");
  const sk = rf(new URL("../skills/life-plan-coach/SKILL.md", import.meta.url), "utf8");
  const part = (a, b) => { const i = sk.indexOf(a), j = sk.indexOf(b, i + 1); assert.ok(i >= 0 && j > i, `SKILL.md: section "${a}"`); return sk.slice(i, j); };
  const rules = part("## Why it works this way", "## When this skill fires");
  assert.match(rules, /\*\*Act, don't ask\.\*\* "Start my Life Plan" is their yes/, "rule 8: Start my Life Plan is the yes");
  assert.match(rules, /`Life Plan` channel/, "rule 8 covers the channel");
  assert.match(rules, /life game page/, "rule 8 covers the life game");
  const ch = part("**1–2. A new channel, first.**", "**3. Quiz.**");
  assert.match(ch, /Don't ask first/, "step 1-2: don't ask before opening the channel");
  assert.match(ch, /is not a no: open a new one/, "step 1-2: a deleted channel is not a no");
  const s4 = part("**4. Your life game and the plan.**", "**5. Set up");
  const pub = s4.indexOf("Publish it as an artifact, keep the link"), plan = s4.indexOf("Then send the plan");
  assert.ok(pub > 0 && plan > pub, "step 4: the life game is published before the plan is sent");
  assert.match(s4, /Your life game: \[link\]\. Level 1 today\./, "step 4: the plan message carries the life game link");
  assert.match(s4, /`status` `proposed`/, "step 4: the ledger starts as proposed");
  assert.match(s4, /record it in "Life Plan setup"/, "step 4: the life game link goes in the handover");
  const s5 = part("**5. Set up", "**Without Duet**");
  assert.ok(!/Publish it as an artifact/.test(s5), "step 5 never publishes a second life game");
  assert.match(s5, /Keep the same link/, "step 5 updates the same life game");
  assert.ok(/If its `status` is `proposed`[^\n]*send step 4's message again \(same link\)/.test(sk), "a proposed plan is re-sent, not re-run");
  assert.match(ch, /This is a gate: until the channel exists, publish nothing, send no quiz link and no plan, and create no routine\./, "step 1-2 is a hard gate");
  assert.match(sk, /Life Plan setup · channel: Life Plan · quiz: \[link\] \(\[artifact id\]\) \| in chat, round \[n\] of 8 · result: none \| read \[date\] · plan: not sent \| sent \[date\] · life game: none \| \[link\] · status: quiz \| proposed \| active · notes: /, "the handover block keeps its fixed shape");
  assert.ok(!/pin it at the top|pinned message|\bthe pin\b/i.test(sk), "nothing depends on pinning");
  assert.match(s5, /Pin it if you can; if you can't, posting it is enough\./, "step 5: pinning is optional");
  assert.match(s5, /If the skill isn't available, follow Life Plan rules in memory\./, "routines read rules from memory, not a pin");
  assert.match(s5, /Check that all 3 routines exist\./, "step 5: refused routines are caught");
  assert.match(s5, /6\. Send, only then:/, "step 5: 'Done' only after every check-in exists");
  assert.match(s5, /3 minutes past their time/, "step 5: routines avoid on-the-hour drift");
  assert.match(sk, /\| "be hard on me", "push me", [^\n]*"make sure I improve" \| relentless \|/, "intensity phrase table");
  assert.match(s4, /A goal or wish instead of 👍/, "plan-shaped replies count as 👍 plus a change");
  assert.match(s4, /\*\*Look back first:\*\*/, "step 4 looks for a purpose and past plans");
  assert.match(sk, /Write it compact, on one line, with each key once at its level/, "ledger JSON on one line");
  assert.match(s4, /morning = 5 minutes after they usually wake up/, "the morning check-in follows their wake-up");
  assert.match(s5, /don't bind routines to a session/, "routines aren't bound to a session");
  assert.match(sk, /Did yesterday's step happen\? 1 done · 2 small · 3 no/, "the morning follows up an unanswered evening");
  assert.match(sk, /Never ask what you can already see/, "check-ins look before they ask");
  assert.match(sk, /How's the step\? 1 just right · 2 too easy · 3 too hard or wrong time/, "Sunday asks about the plan itself");
  assert.match(sk, /\*\*Voice\.\*\* Separate from intensity/, "a voice setting beside intensity");
  assert.match(sk, /\| Choices \| numbered options \| numbered options \| leads: picks the next concrete rep/, "relentless leads instead of offering menus");
  const fit = part("## Fit it to the person", "## Message style");
  for (const h of ["**Daily action:**", "**Anchor:**", "**Language:**", "**Intensity:**", "**Voice:**", "calibrate from what they do, not by asking", "**Timing:**", "**Difficulty:**", "**What works:**", "**Their words:**", "**Keep it fresh.**"])
    assert.ok(fit.includes(h), `Fit it to the person covers ${h}`);
  assert.match(fit, /don't assume a job, a commute, a partner, children/, "no assumptions about someone's life");
  assert.match(fit, /Every quoted message in this skill is an example of what to say, not fixed wording/, "messages go out in the person's language and voice");
  assert.match(fit, /\*\*Digits only:\*\*/, "every question works with a single digit");
  assert.match(fit, /save them as `quest\.steps`/, "quest steps are rewritten in the person's terms");
  assert.match(fit, /For night workers, a day runs from one main sleep to the next/, "irregular schedules have a clear day");
  assert.match(sk, /📌 How your Life Plan works/, "the channel gets a short, human how-it-works message");
  assert.match(sk, /never post them in the channel/, "the full routine rules stay in memory");
  assert.match(sk, /Never leave two questions open at once\./, "one open question at a time");
  assert.match(s4, /\*\*Fit it to them\*\*/, "step 4 fits the plan to the person");
  console.log("start-up order OK: channel gate, no asking, life game before the plan, handover, routines, intensity, voice, follow-ups, fit");
}

// Shipped files describe the product only: no notes about how it was built or tested, and nothing personal.
{
  const files = execFileSync("git", ["ls-files", "-co", "--exclude-standard"], { cwd: root, encoding: "utf8" }).trim().split("\n")
    .filter((f) => /\.(md|html|mjs|yml|json|svg)$/.test(f) && f !== "scripts/test-score.mjs");
  const banned = [/real (duet|runs?|users?)\b/i, /field notes?/i, /fresh reader/i, /sub-?agent/i, /personal ai/i, /died within/i, /our (chats?|tests?|runs?)\b/i];
  for (const f of files) {
    const text = readFileSync(join(root, f), "utf8");
    for (const re of banned) assert.ok(!re.test(text), `${f} mentions ${re}: describe the product, not how it was made`);
  }
  console.log(`no build-process notes in ${files.length} shipped files`);
}
