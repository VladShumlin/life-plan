# Security

Where data lives:

- **Quiz answers** stay with the person. The coach makes the quiz as an artifact in the person's own Claude account. When the quiz is done, the page saves the result in that artifact's own data store, which only its owner can read or write, so the coach can pick it up. Life Plan has no server of its own.
- **Results** go only to the person's own coach, in their own Claude account.
- **Coaching progress** (quest, streak, level, wins) is kept by the coach in the person's own Claude memory and in their own life game artifact, which only they own.
- **The coach** is plain text (a skill) that runs inside the person's own Claude account.

If you find a problem, use GitHub's **Report a vulnerability** button (Security tab) rather than a public issue. Examples: a way for crafted text to run script in the quiz or the life game page, or wording in the skill that could make Claude share profile data or send messages without approval. If you can't see the button, open an issue that only asks for a private contact, with no details.
