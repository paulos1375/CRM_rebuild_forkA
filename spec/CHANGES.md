# Spec changes

The spec was frozen at version 1.0 on 2026-11-20. Any change to a file in `spec/` after that date is logged here, newest first. Each change also gets its own git commit, separate from code changes.

An entry says what changed and why. If the change came from something the build revealed (a gap, a contradiction, an unclear rule), say what you ran into.

## Entry format

### YYYY-MM-DD: short title
- **File:** which spec file and section
- **Change:** what it said before and what it says now
- **Why:** what made the change necessary

## Log

### 2026-11-20: clarify closing and the skip rule
- **File:** `spec/02-stages-and-rules.md`, "Stage gates" rules and "Closing and reopening"
- **Change:** added two rules. Lost asks only for its own gate and the gate of New, and Won from an open stage asks for the gates of every stage up to Negotiation. A direct move between Won and Lost needs a new closing reason. Reopening now also clears the closing reason and closing note, not only the closed date.
- **Why:** building the stage rules showed that the skip rule, read literally, makes a move from New to Lost ask for Qualified, Proposal, Negotiation and even Won, which is nonsense for a lost deal. The spec also did not say what happens to the closing reason on reopening. The seed data already assumes it is cleared and kept in the timeline.

### 2026-11-20: move reference images to spec/references/
- **File:** `spec/05-design-brief.md`, first section; the 7 HubSpot reference images moved from `screenshots/` to `spec/references/`
- **Change:** the design brief pointed to `screenshots/` for layout references; it now points to `spec/references/`.
- **Why:** `.gitignore` ignores `screenshots/` (Playwright test output), so new reference images there would be ignored and would mix with test output. References belong with the spec.

### 2026-11-20: lowercase screenshots folder name
- **File:** `spec/05-design-brief.md`, first section (layout references)
- **Change:** the reference folder was named `ScreenShots/`; it is now `screenshots/`.
- **Why:** CLAUDE.md and `.gitignore` already use `screenshots/`. The mixed spelling would be two different folders on case-sensitive systems (GitHub, Linux, Vercel), though one folder on macOS.

### 2026-11-21: reopening applies the stage gates
- **File:** `spec/02-stages-and-rules.md`, Stage gates
- **Change:** added a rule that reopening a Won or Lost opportunity into an open stage applies that stage's gates.
- **Why:** found in the self-review. "Moving to an earlier stage is always allowed" treated Lost as earlier than every open stage, so an opportunity lost from New could be reopened straight into Proposal without a deal value or dates, which contradicts "can only enter a stage once its gate fields are filled in".
