# Spec changes

The spec was frozen at version 1.0 on 2026-11-20. Any change to a file in `spec/` after that date is logged here, newest first. Each change also gets its own git commit, separate from code changes.

An entry says what changed and why. If the change came from something the build revealed (a gap, a contradiction, an unclear rule), say what you ran into.

## Entry format

### YYYY-MM-DD: short title
- **File:** which spec file and section
- **Change:** what it said before and what it says now
- **Why:** what made the change necessary

## Log

### 2026-11-20: lowercase screenshots folder name
- **File:** `spec/05-design-brief.md`, first section (layout references)
- **Change:** the reference folder was named `ScreenShots/`; it is now `screenshots/`.
- **Why:** CLAUDE.md and `.gitignore` already use `screenshots/`. The mixed spelling would be two different folders on case-sensitive systems (GitHub, Linux, Vercel), though one folder on macOS.
