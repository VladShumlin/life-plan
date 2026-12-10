# Contributing

Thanks for helping people get the best out of themselves. The project is deliberately small: one Claude skill in a single file, the two pages it publishes for each person, and one Node script that builds them. No frameworks and no packages to install: Node builds it, and any static file server shows the pages.

## Project layout

| Path | What it is |
|---|---|
| `index.html` | The source of the quiz: its questions, stats and quests (the data block), plus a full stand-alone quiz page for builders |
| `skills/life-plan-coach/SKILL.md` | The skill. When someone sends Claude Duet a link to it, Duet saves only this file, so every rule and all the data live here. The coaching rules at the top are hand-written. The sections at the end, between `<!-- generated: … -->` markers, are **generated**: the quiz in 8 chat rounds, the scoring key (for scoring the chat quiz by hand) and the 21 quests. Keep it under 64 KB, so a fetch gets it whole |
| `skills/life-plan-coach/pages/` | **Generated.** The quiz page and the life game page the coach publishes for each person. The coach fetches them by their raw GitHub link, pinned to the commit that holds these exact pages, so a saved coach always gets the pages it was tested with. After changing a page: commit it, run `node scripts/build-skill.mjs` again (it updates the pinned links), and commit `SKILL.md`. CI fails until the pin is fresh |
| `scripts/quiz.template.html`, `scripts/life-game.template.html` | The two pages the coach publishes for each person: their look, text and script (hand-written). The build injects the quiz data and writes them to `skills/life-plan-coach/pages/` |
| `.claude-plugin/` | Plugin manifest and marketplace: the repo is its own plugin marketplace |
| `dist/` | Build output, not in git. Each GitHub Release builds and attaches `life-plan-coach.zip` (the folder with `SKILL.md` and `pages/`) |
| `docs/figures/` | README pictures. `src/hero.html` renders the hero image, `src/*-example.html` are **generated** copies of the two pages for screenshots, and the SVGs are hand-written |
| `scripts/build-skill.mjs` | Regenerates everything marked generated. It replaces only the text between the markers in `SKILL.md`, and running it twice changes nothing |
| `scripts/test-score.mjs` | Checks that the quiz page and the scoring key both score exactly like `index.html`, and that the quiz and quests in `SKILL.md` match it (CI runs it) |

## Run it locally

```bash
python3 -m http.server 8000
```

Then open http://localhost:8000 for the full quiz page, or http://localhost:8000/docs/figures/src/quiz-example.html and http://localhost:8000/docs/figures/src/life-game-example.html for the two pages the coach publishes for each person (the same pages that sit in `SKILL.md`). Outside Claude the quiz page has no data store, so at the end it only says to go back to Duet. Opening the files directly also works, but the clipboard buttons on the full quiz page need `localhost` or `https`.

## Change questions, stats or quests

Everything lives in the data block in `index.html`, between `/*__DATA_START__*/` and `/*__DATA_END__*/`. Never edit the generated sections of `SKILL.md` by hand. After any change:

```bash
node scripts/build-skill.mjs
node scripts/test-score.mjs
```

The build rewrites the generated sections of `SKILL.md` (the quiz, the scoring key, the quests and both pages) and the figure copies. Commit them with your change. CI fails if they are out of date, or if the test finds that the quiz page or the scoring key no longer scores like `index.html`.

- **Questions.** Statement numbers in the quiz and the scoring key follow the order of `ITEMS`, so adding, removing or moving a question renumbers everything after it. That is fine: the build and the test keep them in step. Keep exactly one attention check (`s:"check"`).
- **Scoring rules.** If you change `computeScores` or `archetype` in `index.html` (for example the balanced-class threshold of 12), update the matching constants at the top of `scripts/build-skill.mjs` and the functions in `scripts/quiz.template.html`, then run the test.
- **Quests.** Each needs an icon, a title, a one-line `why`, exactly 3 steps and an `anchor`. Don't use " · " inside them: the quests section uses it as a separator, and the build stops if it finds one.

If you have Claude Code, also check the plugin:

```bash
claude plugin validate . --strict
claude --plugin-dir . plugin details life-plan
```

To release, bump `version` in both `.claude-plugin/plugin.json` and `.claude-plugin/marketplace.json`, merge, then push a matching tag (for example `v1.1.0`). The Release workflow builds the skill zip and attaches it to a GitHub Release, which is where the README's skill file link points.

What makes a quest change likely to be accepted:

- **Evidence.** Each quest cites research for its approach (`anchor`). Link the study or meta-analysis.
- **Small, concrete steps.** Something a person can start today in under 10 minutes.
- **Neutral, kind wording.** Both ends of a personality trait have trade-offs, so never frame a low score as bad.

## Change the coach

`SKILL.md` is the product. Edit only its hand-written part, above the generated markers. Before opening a PR, test your change by role-playing a few days with Claude: onboarding, a done day, a silent day, three misses in a row. Describe what you tested in the PR.

Write the skill as plain instructions that use what Duet already has: memory, routines, channels, the calendar, Claude Docs and artifacts. No scripts: Duet won't bring them along. The only other files are the two generated pages, which the coach fetches by link. Don't rely on pinning (Duet's agent can't pin), and don't assume a routine was created until you check.

The core rules are load-bearing; please don't remove them without discussion: silence counts as a miss, one quest at a time, XP only for done, never shaming.

## Translations

The coach talks in the user's own language already. To translate the quiz itself: translate the data block in `index.html` (keep keys like `consc` unchanged) and the visible text in `scripts/quiz.template.html` and `scripts/life-game.template.html` on a branch, run `node scripts/build-skill.mjs` and `node scripts/test-score.mjs`, and open a pull request. The generated sections of `SKILL.md` then carry the translated statements, quests and pages; the hand-written coaching rules can stay in English. Keep translated question wording close to the original meaning. Open an issue first so we can agree on how to offer several languages.

## Ground rules

- No trackers, analytics, accounts or servers. User data stays with the user, in their browser and their own Claude account.
- No new dependencies without a strong reason.
- Be kind in issues and reviews; see the [Code of Conduct](CODE_OF_CONDUCT.md).
