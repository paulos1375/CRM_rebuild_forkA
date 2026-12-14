# CLAUDE.md

A learning prototype of a small HubSpot-inspired CRM for the sales team of an IT firm. It is not a production system. Company names and websites in the seed data are real Fortune 500 companies, so logos can be seen; everything else is fictional. Treat anything typed into it as potentially real.

## Project facts

- The spec in `spec/` is the source of truth. Start with `spec/00-overview.md`.
- Technical documentation for developers (architecture, code map, data model, rules, security, testing, with diagrams) is in `docs/`. Update the matching page in the same commit when you change the architecture, a table or a rule, and run `node .claude/skills/playwright-skill/run.js scripts/check-docs-diagrams.js` to check the diagrams.
- `plan.md` is the build order: slices to do and done, the review rule, and loose ends. Read it at the start of a session and keep it up to date.
- Field names, keys and allowed values come from `spec/01-data-dictionary.md`. Use those keys exactly.
- Behaviour: stage gates and rules in `spec/02`, views in `spec/03`, data handling in `spec/04`, look and feel in `spec/05`, seed data in `spec/06`.
- Build only what version 1 describes. Everything in `spec/07-deferred-and-open.md` is out of scope unless the user says otherwise.
- The next version (agreed 2026-12-08) is described in `spec/08-processes.md`, `spec/09-employee-skills.md` and `spec/10-process-types.md`, built slice by slice as listed in `plan.md`. The engine decision is in `docs/07-process-engine.md`.
- Stack: Next.js with TypeScript, Tailwind and shadcn/ui, Supabase Postgres, deployed on Vercel.
- Commands (run from the project root):
  - `npm run dev` starts the dev server on http://localhost:3000
  - `npm run typecheck` generates the Next.js route types, then runs `tsc --noEmit`
  - `npm test` runs the Vitest unit tests once
  - `npm run lint` runs ESLint, and `npm run build` makes a production build
  - `scripts/e2e-opportunity-page.js`, `scripts/e2e-board.js`, `scripts/e2e-companies-contacts.js`, `scripts/e2e-editing.js`, `scripts/e2e-creating.js`, `scripts/e2e-archiving.js`, `scripts/e2e-search.js`, `scripts/e2e-settings.js`, `scripts/e2e-empty-states.js`, `scripts/e2e-security.js`, `scripts/e2e-text-limits.js`, `scripts/e2e-skills.js`, `scripts/e2e-employee-pictures.js`, `scripts/e2e-akta.js` (needs a dev server with a fake akta.pro, see its header), `scripts/e2e-appearance.js`, `scripts/e2e-list-memory.js`, `scripts/e2e-projects.js`, `scripts/e2e-staffing.js`, `scripts/e2e-guided-tasks.js`, `scripts/e2e-process-screens.js`, `scripts/e2e-process-types.js`, `scripts/e2e-rfp.js` (needs `CRON_SECRET=e2e-secret` for its escalation step), `scripts/e2e-processes.js` (needs `CRON_SECRET=e2e-secret` on the dev server) and `scripts/e2e-logos.js` (its image steps need a key and a fake logo service, see its header) are browser tests, with the run command in each header. They write only their own scratch records. The dev server must be running. Run them with `BROWSER=webkit` in front to use WebKit, the engine of Safari (one-time setup: `npx playwright install webkit` in the skill folder). Safari behaves differently from Chrome for focus and clicks, so run `e2e-search.js` and any new interactive widget in WebKit as well.
- Next.js here is a newer version than most training data. `AGENTS.md` says to read the docs in `node_modules/next/dist/docs/` before writing Next.js code, and to follow it.
- Everything is in English: interface, code, comments and docs. Amounts are in euros. Dates look like 20 Nov 2026.

## Conventions

- The interface follows `spec/05-design-brief.md`: shadcn/ui, light themes only (Mono by default, others chosen in Settings, see Appearance in the brief), colour for status never changes with the theme. Never copy HubSpot's logo, colours or icons.
- Interface text lives in one place, so a translation can be added later.
- Schema changes are hand-written SQL migrations in `supabase/migrations/`, created with `npx supabase migration new <name>` and applied with `npx supabase db push --remote="$DATABASE_URL"` (`--db-url` is deprecated; a remote write needs the user's consent, then `--yes`). Never edit a migration that has been applied: every change is a new file. Do not use Docker or the local Supabase stack.
- Seed data is `supabase/seed.sql`. It empties every table first, then loads the seed data (real company names, fictional everything else) with dates relative to today. The Supabase CLI cannot run a multi-statement file, so load it by pasting the file into the Supabase SQL Editor (`pbcopy < supabase/seed.sql` copies it). It is not a migration.
- Before database work, use the `supabase` and `supabase-postgres-best-practices` skills. After UI work, review it with `web-design-guidelines`.

## Spec changes

You may change the spec if building shows it is wrong, unclear or incomplete. Every change needs:

1. An entry in `spec/CHANGES.md` with the date, the file, what changed and why.
2. Once the project is a git repository: its own commit, separate from code changes. Until then the `spec/CHANGES.md` entry is the record.

Never change the spec silently, and never change code to contradict the spec without changing the spec first.

## Access and secrets

- Access control is Vercel Deployment Protection, set in the Vercel dashboard. The app has no passphrase and no login of its own. Never deploy it without that protection turned on. Search engines are told not to index it.
- Database access happens on the server only. Row-level security is on for every table, with no public policies. The service key never reaches the browser, so it never goes in a `NEXT_PUBLIC_` variable.
- You may read environment variable names. Never print their values.
- Environment variables live in `.env.local`, which is never committed: `NEXT_PUBLIC_SUPABASE_URL`, `SUPABASE_SECRET_KEY` (server only) and `DATABASE_URL` (used only to apply migrations). `LOGO_DEV_API_KEY` is the optional Logo.dev publishable key (starts with `pk_`) for company logos. It is read on the server only and never reaches the browser; without it companies show a letter instead. `AKTA_API_KEY` is the optional akta.pro key for the AKTA profile (server only; without it the feature is off), `AKTA_MONTHLY_CREDIT_LIMIT` its monthly credit limit (95 when not set) and `AKTA_BASE_URL` is for tests only: it points the app at a fake akta.pro and is ignored unless it is an address on this machine. `CRON_SECRET` is the bearer token of the daily overdue check, `/api/cron/check-overdue`, which refuses every request without it. `LOGO_DEV_BASE_URL` is for tests only: it points the app at a fake logo service, and is ignored unless it is an address on this machine. `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` is also present but unused, because the browser never talks to the database. Do not open `.env.local` itself.
- Do not connect the Supabase MCP server. Use the CLI and local files.

## What you can do

- After every UI change, run the dev server, take screenshots with the `playwright-skill` (headless, saved in `screenshots/`), look at them, compare them with the spec and the design brief, and fix what is wrong before moving on.
- Browser testing uses the `playwright-skill`. Its one-time setup is `npm run setup` inside its folder.
- Third-party skills are pinned and recorded in `.claude/skills/SOURCES.md`. Do not update or add one without reviewing it first.

## Failure log

When the same mistake happens twice, or a correction has to be repeated, add a rule here with the date.

- (empty)

## Testing rhythm

Full detail and the reasons are in `docs/06-testing-and-how-to.md` ("When to run what").

- While building: run the unit tests and only the e2e script of the area you touched, in Chromium only.
- Run `npm run typecheck` once per logical change, not after every edit.
- Before a commit: `npm run lint` and the e2e scripts of every area the diff touches.
- Before a merge: the full e2e suite and `npm run build`; WebKit only for `e2e-search.js` and new interactive widgets.
- Rules and pure logic are unit tests (Vitest). Browser tests are only for what a browser shows.
- Never wait out a run that takes far longer than usual: stop it and look for the hang.

## Pushing and merging

Production builds from `main`, so a merge is a deploy. Every push to a branch makes a Vercel preview build.

- Commit as often as you like, but push once per slice, when it is ready, not after every commit.
- One pull request per slice. Small follow-ups (a fix, a docs change) go into the open PR, not into a new one.
- Ask the user to merge only once per PR, and only when the checks of "Testing rhythm, before a merge" have passed. Put it in one message: what changed, the check results and the preview address. Do not ask mid-slice, and do not ask again while the user has not answered.
- Never merge yourself. After the user merges, check the production build log (see `plan.md`).
- Changes to `CLAUDE.md` or `docs/` that every session needs go to `main` first, in their own small PR. Branches and worktrees then merge `main`; do not recommit the same change under a new hash.

## Way of working

You are the only agent on this project. Cover every part of the work yourself: read and apply the spec, design the screens, build, test against the spec, and review your own changes before you commit. Do not delegate work to subagents.

Before every commit, review your own diff thoroughly with the `review` skill and against the spec, as described in `plan.md`. `plan.md` holds the slice order and what is done: tick it off in the same commit as the slice.
