# Spec changes

The spec was frozen at version 1.0 on 2026-11-20. Any change to a file in `spec/` after that date is logged here, newest first. Each change also gets its own git commit, separate from code changes.

An entry says what changed and why. If the change came from something the build revealed (a gap, a contradiction, an unclear rule), say what you ran into.

## Entry format

### YYYY-MM-DD: short title
- **File:** which spec file and section
- **Change:** what it said before and what it says now
- **Why:** what made the change necessary

## Log

### 2026-11-20: move reference images to spec/references/
- **File:** `spec/05-design-brief.md`, first section; the 7 HubSpot reference images moved from `screenshots/` to `spec/references/`
- **Change:** the design brief pointed to `screenshots/` for layout references; it now points to `spec/references/`.
- **Why:** `.gitignore` ignores `screenshots/` (Playwright test output), so new reference images there would be ignored and would mix with test output. References belong with the spec.

### 2026-11-20: lowercase screenshots folder name
- **File:** `spec/05-design-brief.md`, first section (layout references)
- **Change:** the reference folder was named `ScreenShots/`; it is now `screenshots/`.
- **Why:** CLAUDE.md and `.gitignore` already use `screenshots/`. The mixed spelling would be two different folders on case-sensitive systems (GitHub, Linux, Vercel), though one folder on macOS.
