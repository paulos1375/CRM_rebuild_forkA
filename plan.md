# Plan

The build order for version 1. The spec in `spec/` says what to build; this file says in what order and what is done. Each slice is a vertical cut (data, rules, screen, tests) on its own branch. Tick a box when the slice is finished and checked.

Every slice ends with: typecheck, unit tests, lint and build passing; browser check for UI work; `web-design-guidelines` review for UI work; a thorough review of my own diff against the spec (see below); one commit; a short report.

## Review rule

Before every commit I review my own work thoroughly, not in passing:

1. Read the whole staged diff line by line, with the `review` skill.
2. Check each changed behaviour against the spec sentence by sentence, not from memory.
3. Look for what the tests do not cover: error paths, empty and very long input, concurrent edits, past and future dates, archived records, the Amsterdam time zone.
4. Check security: the secret key stays on the server, every write validates its input on the server, RLS is untouched.
5. Fix what I find, re-run all checks, and say in the report what the review found.

## Done

- [x] **1. Scaffold** — Next.js, Tailwind, shadcn/ui, Supabase client, Vitest. (`spec/05`)
- [x] **2. Schema and seed** — 10 tables, RLS, hand-written migration, seed data. (`spec/01`, `spec/06`)
- [x] **3. Core rules** — stage gates, stage changes, closing and reopening, promotion, next action, tracked changes, validation, as tested pure functions. (`spec/02`, `spec/04`)
- [x] **4. Opportunity list** — filters, sort, default order, paging, user switcher. (`spec/03`)
- [x] **Review of slices 1 to 5** — fixed: reopening skipped the gates, a deal value entered in the stage dialog was not logged, the stage dialog accepted owner, name and priority. Open items went to slice 7 and the loose ends.
- [x] **5. Opportunity page** — inline editing, stage changes with the missing-fields dialog, next action, notes, contacts, timeline. Atomic write functions migration. (`spec/02`, `spec/03`)
- [x] **6. Board view** — one column per stage with count and total (compact euros, "without value" note), Won and Lost limited to the current quarter in Amsterdam time, cards, same filters as the list, drag between columns using the same gate dialog, switch between list and board. (`spec/03`)

## To do

- [x] **7. Companies and contacts**, in four steps, each its own branch and commit
  - [x] **7a. Lists and pages** — company and contact lists (columns, sorting, owner and relationship filters, paging), company and contact pages with their own timelines and notes, navigation links, links between records. (`spec/03`)
  - [x] **7b. Editing** — inline editing of every company and contact field, owner changes logged, "company changed" entries when a contact moves, changing an opportunity's company (logged, linked contacts stay). Migration `edit_functions` adds `apply_company_update`, `apply_contact_update` and a `company_id` key on `apply_opportunity_update`. Not logged, because the spec does not ask for it: a manual relationship change. (`spec/02`, `spec/03`)
  - [x] **7c. Creating** — Add buttons on the three lists and, on a company page, for its contacts and opportunities. Required fields first, defaults (prospect, current user, stage New), a "created" entry for each record. Inline: a new company (name only) while creating an opportunity, a new contact (first and last name) while linking, joining the opportunity's company. Duplicate warnings and suggestions that never block (company name, contact email). Empty states with the create action on the three lists and the board. Migration `create_functions`. Creation of an opportunity takes only name, company, owner and priority; the rest is edited on its page. (`spec/03`, `spec/04`)
  - [x] **7d. Archiving** — Archive and Restore on the company, contact and opportunity pages (archiving asks first, restoring does not), each with an "archived" or "restored" timeline entry. A company with open opportunities cannot be archived, and an open opportunity cannot be restored under an archived company; both are checked in the action and again inside the database function under a lock. An archived contact cannot be linked (the check is now in the action too). A missing or archived company is refused as a target by one tested rule, `isUsableCompany`, used by every create and move. "Archived" views at `/companies/archived`, `/contacts/archived` and `/opportunities/archived`, linked from each list: plain name-sorted tables without filters or paging; a record is restored from its own page. Migration `archive_functions`. Not specified, so not built: making an archived record read-only. (`spec/03`, `spec/04`)
  - (`spec/03`, `spec/04`)
- [x] **8. Search, empty states, settings**
  - [x] Global search grouped by type, archived excluded (header search box, results by type, keyboard use, wildcards matched literally; names only, as the spec says)
  - [x] Empty states for every list, the board and every timeline (message plus the one action: lists and the board have their create action since 7c; timelines say "Add a note above"; an opportunity without contacts, and a contact linked to nothing, say how to link). Still no browser test with a fully empty database, see the loose ends.
  - [x] Proposition settings (add, rename, deactivate): Settings link in the header, a page with the list, usage count per proposition, deactivating asks first and keeps the proposition on opportunities that use it. Not built, because the spec does not ask for it: reactivating, duplicate-name checks, deleting.
  - (`spec/03`, `spec/01`)
- [x] **10. Company logos** (added 2026-11-23, see `spec/CHANGES.md`) — the logo is found from the domain of the company's website with Logo.dev and nothing is stored. Pure rules (`src/lib/logo.ts`: domain, address, letter) with tests. The app serves logos itself from `/logo/[domain]`: its server fetches each one from Logo.dev once and passes it on with a 30-day cache (1 day for "no logo", failures never cached), so browsers never contact the service and the key stays on the server (`spec/CHANGES.md`, second logo entry). `CompanyLogo` and `CompanyName` components with a letter fallback, no broken image, and a check for images that failed before hydration. Shown in the company, opportunity and contact lists, on board cards, in the company page header (40 px), on the opportunity and contact pages, in the company selects of the dialogs and inline fields, in the company suggestions while typing, and in search results. Credit link in the footer. The key is `LOGO_DEV_API_KEY`, read on the server. The seed now uses real Fortune 500 company names. Browser test: `scripts/e2e-logos.js`, which starts a fake service and checks the route, its cache and every place a logo is shown. Not built, on purpose: uploads, overriding a logo, lookups by name, the logo in the Archived views.
- [ ] **9. Hardening and release**
  - [x] `security-audit` skill pass (2026-11-23, run by me, not in a fresh session): nothing critical or high. Clean: secrets in files, git history and transcripts; RLS on all 10 tables with no policies and no grants for anon, only `service_role` can run the write functions (checked live with the browser key); every URL behind Vercel sign-in; no injection sinks; no look-alike packages. Findings: #1 ids not checked at runtime (fixed, see below), the rest are loose ends.
  - [x] Design review against `spec/05` and the reference images (2026-11-23, 11 screens at 5 widths from 1024 to 1920, in Chromium and WebKit). Matches the brief: dense tables with sortable headers and filters, a board with one column per stage and no weighted value, record pages with fields on top and the timeline below, shadcn defaults, light theme, and colour only for Won, Lost, overdue and no next action, with company logos as the one exception. Found and fixed: on a laptop screen the whole board page scrolled sideways, not only the board, because the cards' hidden select inputs were positioned against the page (test added to `e2e-board.js`). Left as small polish, see the loose ends.
  - [x] Vercel: environment variables for Production and Preview, `vercel.json` with the Next.js framework, Deployment Protection for all deployments (checked 2026-11-21)
  - [x] Merge the slice branches to `main` (first merge 2026-11-21, production builds from `main`)
  - [x] Merge slice 7a to 7c to `main` (2026-11-21, build log checked)
  - [ ] Merge slice 7d and later to `main`, and check the production build log each time

## Next version: processes, skills and staffing

The specs `08`, `09` and `10` are agreed (2026-12-08) and extend version 1. Engine decision: `docs/07-process-engine.md` (own engine in Postgres behind a boundary, Temporal optional later). Each slice is its own branch and commit, in this order. `CLAUDE.md` says to build only version 1; it needs one line pointing to these specs when slice 11 starts.

- [x] **11. Skills and employees** (`spec/09`, built 2026-12-08, migration `skills_and_employees`, browser test `scripts/e2e-skills.js`; the required-item tables come with slice 14; not built: reactivating employees, which the spec does not ask for; the employee filter is not in the URL) — tables for items, employees and levels, Settings page for skills and technologies and, from 2026-12-09, an Employees menu entry with an overview of all employees and their skills (adding an employee opens their page to add skills), starting lists, levels 1 to 4 per employee, unit tests for the pick-list rules (all skills, any one technology, minimum levels, ordering).
- [x] **12. Process core** (`spec/08`, project start, built 2026-12-09, migration `processes`, browser test `scripts/e2e-processes.js`; the server actions and screens for tasks come with slice 13, so the engine operations other than the win and the overdue check are not yet called from the app and are tested through the Postgres functions only; the task checks that need staffing, such as dates set and roles defined, come with slice 14; `CRON_SECRET` must be set in Vercel for the daily check) — process and task tables, the template in code, the engine interface and the Postgres engine, start on every win in the same transaction as the win, new-customer tasks, task done, skip with a reason, add, reassign, stage gates, completing, cancelling when the opportunity leaves Won, the overdue check and the escalation flag, the timeline entries. Pure rules first, with tests.
- [x] **13. Process screens** (`spec/08`, `spec/10`, built 2026-12-09, no migration, browser test `scripts/e2e-process-screens.js`; not built here: the Type column and filter, the process map and the Start process button come with slice 15, the Scheduling panel with slice 14; project start is the only type, so the type is shown as text; the idea of a timeline bar chart on the process page was left out) — Processes overview with current stage and open tasks, process page with stepper, tasks, timeline and History, the Processes card on the opportunity and company pages, My tasks, the win messages with a copy button.
- [ ] **14. Staffing** (`spec/08`, `spec/09`) — role needs on the opportunity from Proposal, delivery period from the existing project dates, the pick list with confirmed and pencilled-in FTE, load warnings, the Scheduling panel, the employee page.
- [ ] **15. Two more process types** (`spec/10`) — Proposal review with the independent review, Lost deal follow-up started on Lost, the Type column and filter, the process models area.
- [ ] **16. Optional: Temporal engine** — a second engine behind the same interface, on its own branch, to learn Temporal. Only ids go to Temporal. The worker runs as a serverless worker on Google Cloud Run (changed 2026-12-09 from AWS Lambda at the user's request). Temporal supports Cloud Run worker pools, not Google's functions product, and the feature is in public preview. It needs a Google account with billing, a limited service account and a billing alert, and a Temporal Cloud namespace hosted on GCP, because the namespace's cloud provider must match the compute provider. Decided 2026-12-09: one Temporal namespace and one worker for everything, because this is a learning prototype that never goes to production, so no dev and production split. Test processes are named ZZ and deleted afterwards. Keep only if it earns its place.

Decided: the overdue check runs once a day as a Vercel cron, so escalation after 3 days is noticed within a day. Chosen in slice 12: 05:00 UTC, which is 06:00 or 07:00 in Amsterdam.

## Loose ends

- [x] Switch `supabase db push --db-url` to `--remote="$DATABASE_URL"` (done with the 7b migration; update CLAUDE.md when convenient).
- [x] Audit #1: every server action checks its ids with `isId()`; `src/lib/domain/ids.test.ts` fails when a new action takes an id without it.
- [x] Audit #2: free text (note, closing note, next-action note, outcome note) is at most 5,000 characters and a timeline entry's detail at most 11,000, refused with a message and never cut off, in the app and by database checks (migration `text_limits_and_unique_propositions`). Spec entries in `spec/CHANGES.md`. Found on the way and fixed: a long unbroken text widened a dialog and pushed its buttons out of the window, so text boxes now wrap long words and stop growing at 40% of the window height, and every dialog scrolls instead of trapping its buttons.
- [x] Proposition names are unique, ignoring case and spaces (spec rule added; checked in the action and by a unique index). Still open: a "Reactivate" button, which the spec does not ask for.
- [x] Audit #3: the `crm_user_id` cookie now has `httpOnly` and, in production, `secure`. It is still client-controlled by design (no login), which stays deferred.
- [x] Audit #4: security headers on every response (`src/lib/security-headers.ts`: frame protection, nosniff, referrer policy, permissions policy). Still open: a full CSP, which needs nonces for the inline scripts Next.js emits.
- [x] Audit #5: `/logo/[domain]` only serves domains that belong to a company, and `LOGO_DEV_BASE_URL` is only accepted when it is Logo.dev itself or an address on this machine.
- [ ] Audit #6: `npm audit` shows 4 moderate findings in one chain (`minimatch` through `shadcn` and its CLI tooling), not used at runtime. The suggested fix is a breaking downgrade. Re-check later.
- [ ] Add `LOGO_DEV_API_KEY` in Vercel for Production and Preview, and in `.env.local`. The key is read on the server only. Without it every company shows the letter fallback. The seed must be reloaded to show the real company names.
- [ ] Polish from the design review: the list pages are full width while the record pages are a narrower centred column, so the title jumps when you open a record; the "Create new company..." option in the new-opportunity dialog looks like a company (no separator or icon). Neither is in the spec.
- [ ] No automated accessibility scan yet (for example axe). The `web-design-guidelines` review was done per slice. Adding one means a new dev dependency, so ask first.
- [ ] Upgrade ESLint from 9.39.5 (deprecated, now "maintenance") to 10.x. A dry run of `npm install -D eslint@^10` resolves without conflicts and `eslint-config-next` allows it, but lint is untested on 10. Do it on its own branch and keep it only if lint, typecheck, unit tests and build pass.
- [ ] Re-check the 19 `unused_index` advisor notes once the app runs more queries.
- [ ] Check the past-close-date warning and "Last activity" in the browser.

- [ ] The empty-state create actions (no records at all) have no browser test, because the test data would need an empty database. Check them by eye after a fresh seed with the tables emptied, or add a test with its own empty fixtures.
- [ ] Optional text fields (website, industry, country, city, phone, job title) are capped at 200 characters, which the spec only states for names. Decide: record it in `spec/CHANGES.md` or remove the cap.
- [ ] `scripts/e2e-opportunity-page.js` fails now and then when the dev server is busy (a different step each time, passes on rerun) because of fixed pauses after saves. The contact step now waits for the stored state; the other pauses were doubled. Replace the rest with waits for the saved state.
- [ ] The Archived views read up to 1,000 rows each, without paging. Fine at the spec's scale.
- [ ] The opportunity list reads every opportunity and every timeline entry on each load. Fine for about 1,000 records (`spec/04`); revisit if it gets slow.

## Out of scope

Everything in `spec/07-deferred-and-open.md`, unless the user says otherwise.
