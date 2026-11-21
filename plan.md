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

## To do

- [ ] **6. Board view** — one column per stage with count and total (compact euros, "without value" note), Won and Lost limited to the current quarter in Amsterdam time, cards, same filters as the list, drag between columns using the same gate dialog, switch between list and board. (`spec/03`)
- [ ] **7. Companies and contacts**
  - [ ] Company and contact lists (columns, sorting, owner filter, relationship filter)
  - [ ] Company and contact pages with their own timelines
  - [ ] Add buttons and creation forms, including creating opportunities
  - [ ] Inline creation: new company while creating an opportunity, new contact while linking
  - [ ] Duplicate warnings (company name, contact email) wherever a record is created
  - [ ] Archive and restore, with the "Archived" views and the open-opportunities rule
  - [ ] System timeline entries for created, company change, archived, restored
  - [ ] Navigation links for Companies, Contacts and Settings
  - [ ] On the opportunity page: link the company name to its company page, and let the company be changed (logs a company_changed entry on the opportunity)
  - [ ] The linkContact action must refuse archived contacts (the screen already hides them)
  - (`spec/03`, `spec/04`)
- [ ] **8. Search, empty states, settings**
  - [ ] Global search grouped by type, archived excluded
  - [ ] Empty states for every list, the board and every timeline
  - [ ] Proposition settings (add, rename, deactivate)
  - (`spec/03`, `spec/01`)
- [ ] **9. Hardening and release**
  - [ ] `security-audit` skill pass
  - [ ] Design review against `spec/05` and the reference images
  - [ ] Vercel: environment variables, Deployment Protection (including production), deploy from GitHub
  - [ ] Merge the slice branches to `main`

## Loose ends

- [ ] Push the slice branches (`core-rules`, `opportunity-list`, `opportunity-page`) and decide how to merge them to `main`.
- [ ] Switch `supabase db push --db-url` to `--remote` at the next migration (`--db-url` is deprecated).
- [ ] Re-check the 19 `unused_index` advisor notes once the app runs more queries.
- [ ] Check the past-close-date warning and "Last activity" in the browser.

- [ ] The opportunity list reads every opportunity and every timeline entry on each load. Fine for about 1,000 records (`spec/04`); revisit if it gets slow.

## Out of scope

Everything in `spec/07-deferred-and-open.md`, unless the user says otherwise.
