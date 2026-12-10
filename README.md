<div align="center">

# Life Plan

### Make your life better, one quest at a time.

A friendly coach in Claude Duet. It finds what to work on, nudges you every day, and cheers every small win.

<a href="#get-started"><img src="docs/figures/btn-add.svg" alt="Add Life Plan to Claude Duet" height="56"></a>

Free · Private · Kind · Built on research

</div>

<br/>

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/figures/hero-dark.png">
  <img src="docs/figures/hero-light.png" alt="Three phone screens. Take a short quiz: a question with five answer buttons. Duet checks in daily: a morning message with today's small step, an evening 'Did you do it?' answered with one tap, and a celebration. Level up as you go: your life game with your level, quest, streak and wins." width="100%">
</picture>

## Get started

<p align="center"><img src="docs/figures/steps.svg" alt="Three steps: 1, send Duet the Life Plan link. 2, tap Save on the card Duet shows. 3, say Start my Life Plan, then take your quiz and say done." width="100%"></p>

**The link to send Duet:**

```
https://github.com/vladshumlin/life-plan/blob/main/skills/life-plan-coach/SKILL.md
```

Your coach makes your quiz (about 15 minutes). When you finish, just say **done**. It suggests one small daily step, and you start tomorrow.

## Your life game

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/figures/life-game-dark.png">
  <img src="docs/figures/life-game-light.png" alt="The life game: your character and level, your current quest and today's step, a calendar of your days, and your recent wins." width="100%">
</picture>

Every step adds up: your level, your streak, and every small win, on one page that's yours.

## One quest at a time

<p align="center"><img src="docs/figures/quest-path.svg" alt="One quest at a time: start small, build on it, make it a habit, see your progress with a few quick questions, then pick the next quest." width="100%"></p>

No deadlines. You move on when it sticks. Every quest and every step comes from published research.

## Kind, but it won't let you drift

<p align="center"><img src="docs/figures/kind-coach.svg" alt="Kind, but it won't let you drift. Busy day: do the tiny version, it still counts. Missed a few: make it easier, or try another time. Gone quiet: it asks how you are, and never scolds." width="100%"></p>

## Questions

<details><summary><b>What research is it built on?</b></summary><br>

**The quiz** uses short, published questionnaires:

- Personality (Big Five): Mini-IPIP, Donnellan et al., 2006
- Grit: Short Grit Scale, Duckworth & Quinn, 2009
- Self-control: Brief Self-Control Scale, Tangney, Baumeister & Boone, 2004
- Confidence: General Self-Efficacy Scale, Schwarzer & Jerusalem, 1995
- Growth mindset: Dweck, 2006
- Life satisfaction: Satisfaction with Life Scale, Diener et al., 1985
- Wellbeing: PERMA-Profiler, Butler & Kern, 2016
- Motivation and autonomy: self-determination theory, Deci & Ryan, 2000
- Life skills: World Economic Forum, Future of Jobs Report 2025

**The coaching** follows well-studied findings:

- A plan like "if it's 8 pm after dinner, then I do it" makes you far more likely to follow through (Gollwitzer & Sheeran, 2006, a review of 94 studies).
- Habits form through daily repetition, and missing a single day doesn't undo them (Lally et al., 2010).
- Keeping track of progress, and sharing it, helps people reach goals (Harkin et al., 2016, a review of 138 studies).
- Small wins keep motivation going (Amabile & Kramer, 2011).
- Being kind to yourself after a slip works better than shame (Breines & Chen, 2012).

[How it works](docs/how-it-works.md) has more.

</details>

<details><summary><b>Is it free?</b></summary><br>

Life Plan is free and open source. The daily check-ins that come to you need Claude Duet, which comes with paid Claude plans. On a free plan it works in a regular chat.

</details>

<details><summary><b>Do I need Claude Duet?</b></summary><br>

No. It works in any Claude chat: say "Start my Life Plan", and say "check in" in the evening. Duet is what lets your coach message you first.

</details>

<details><summary><b>Other ways to add it</b></summary><br>

- **Claude app:** open **Plugins → Add → Add marketplace**, type `vladshumlin/life-plan`, then click **Add**.
- **Team or Enterprise:** an admin can add it for everyone under **Organization settings → Plugins & skills**.
- **Claude Code:** `/plugin marketplace add vladshumlin/life-plan`, then `/plugin install life-plan@life-plan`.

</details>

<details><summary><b>Is my data private?</b></summary><br>

Your quiz is your own page in your Claude account, and its result goes only to your coach. Your progress lives in your own Claude account too, and Life Plan has no server of its own. Your coach never messages anyone else unless you approve it.

</details>

<details><summary><b>Is this a test or therapy?</b></summary><br>

No. It's a self-reflection game built on research questionnaires. It doesn't diagnose anything. If you're struggling, please talk to someone you trust or a professional.

</details>

<details><summary><b>Why is it built this way?</b></summary><br>

It keeps things small, it notices when you go quiet, and it celebrates progress instead of chasing perfection. [How it works](docs/how-it-works.md) has the details and the science.

</details>

<br/>

<sub>**For builders:** the questions and quests live in [`index.html`](index.html), the coach is [`SKILL.md`](skills/life-plan-coach/SKILL.md), and the pages it publishes are in [`pages/`](skills/life-plan-coach/pages). See [CONTRIBUTING.md](CONTRIBUTING.md) to translate it or add quests. [MIT license](LICENSE). Not affiliated with Anthropic. Claude and Claude Duet are trademarks of Anthropic.</sub>
