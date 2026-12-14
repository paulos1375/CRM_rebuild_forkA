# Testing and how to change things

## How the code is tested

```mermaid
flowchart TB
  subgraph browser ["Browser tests: the e2e scripts in scripts (16 scripts, Playwright)"]
    e2e["Real app + real database<br/>clicks through screens, checks the database"]
  end
  subgraph unit ["Unit tests: the test files in src (Vitest, about 420 tests)"]
    u["Pure domain rules, list/board logic,<br/>logo rules, security headers, structure checks"]
  end
  unit --- note1["fast, no network,<br/>written before the code"]
  browser --- note2["slower, one script per area,<br/>Chromium by default, WebKit before a merge"]
```

| Level | What it proves | How to run |
|---|---|---|
| **Unit** | Every business rule and pure helper | `npm test` |
| **Structure tests** | Every server action checks its ids (`ids.test.ts`) | part of `npm test` |
| **Browser** | The whole path: screen, action, database, timeline | start `npm run dev`, then `node .claude/skills/playwright-skill/run.js scripts/e2e-<name>.js` |

Rules of the house:

- **Rules first, test first.** A new rule starts as a failing unit test in `src/lib/domain`, then the code.
- **Shared test code is in `scripts/lib/e2e-helpers.js`**: browser choice, app address (`BASE_URL`), database access, `step` and `assert`, the result summary and the exit code. A new script imports it and writes only its own checks.
- **Browser tests create their own data**, named `ZZ ...` (or `zz.example`), and delete it at the end. They never touch the seed records. A win starts a process, so a test that wins a scratch opportunity cleans up with `deleteProcessesOf` from the helpers, which also deletes its project. Moving a Won opportunity out of Won asks for a confirmation when a process is running, so a test that does it clicks "Move".
- **Run `BROWSER=webkit` in front** to use Safari's engine. Safari treats focus and clicks differently from Chrome and has caught real bugs. Setup once: `npx playwright install webkit` in `.claude/skills/playwright-skill`.
- **The logo test** starts a fake Logo.dev on port 4010. Its image steps need a production build started with `LOGO_DEV_API_KEY=x LOGO_DEV_BASE_URL=http://localhost:4010` (the commands are in the script header).
- **Static checks** before any commit: `npm run typecheck`, `npm run lint`, `npm test`, `npm run build`.

### When to run what

The full suite is slow (measured on 10 Dec 2026: about 30 to 100 seconds per browser script, `typecheck` about 15 seconds, `build` about 70 seconds), so run what the change needs, not everything, every time.

| Moment | Run | Browser |
|---|---|---|
| While building | `npm test` (or one test file) and the one e2e script of the area you touched | Chromium only |
| After a logical change | `npm run typecheck`, once, not after every edit | |
| Before a commit | `npm run lint`, plus the scripts of every area the diff touches | Chromium |
| Before a merge | The full e2e suite, and `npm run build` | Chromium, plus WebKit for `e2e-search.js` and any new interactive widget. The pull request must also show a passing SonarCloud check and a Vercel preview, see [operations](05-security-and-operations.md#code-quality-sonarcloud) |

- **Put logic in unit tests.** Anything that is a rule or a pure function is tested in Vitest (milliseconds), not in a browser. Browser tests are for what only a browser shows: focus, clicks, layout and the path through the database.
- **Wait for an element, not for time.** Use `waitFor` on what the test needs. A fixed `waitForTimeout` makes every run slower and still flaky.
- **Do not chain scripts and browsers in one loop while iterating.** Two scripts in two browsers is four runs, about two minutes. Run one script in one browser, look at the result, then widen.
- **Parallel runs are possible** because each script creates and deletes only its own `ZZ` records. Use a separate dev server port per run (`BASE_URL`), and never run two scripts that touch the same records together.
- **A run that takes much longer than its usual time is a hang**, not a slow test. Stop it and look; do not wait it out.

| Script | Area |
|---|---|
| `e2e-opportunity-page`, `e2e-board` | Opportunity page (stage gates, next action, contacts, notes), board (drag, columns) |
| `e2e-companies-contacts`, `e2e-editing`, `e2e-creating` | Lists and pages, inline editing, creation with duplicate warnings |
| `e2e-archiving`, `e2e-search`, `e2e-settings`, `e2e-empty-states` | Archive rules and views, global search, propositions, empty messages |
| `e2e-logos`, `e2e-security`, `e2e-text-limits` | Logo route and cache, headers and cookie, 5,000-character limit |
| `e2e-appearance` | Themes and options: picker, saved for everybody in the database and copied in the cookie, reload, a browser that never chose, a change made elsewhere, a damaged value, a change that is not lost when the page changes before the save finished, current page in the header, status colours (spec/05). It changes the shared look while it runs and puts it back at the end, so do not use the app meanwhile |
| `e2e-list-memory` | Lists open the way they were left: view and filters per user, the header, logo and Back links, the defaults, a damaged cookie (spec/03) |
| `e2e-skills` | Skills, technologies, employees and levels (spec/09) |
| `e2e-akta` | The AKTA profile against a fake akta.pro: the free lookup before the paid request, candidates, no website, the copy into empty fields, the Industry list, failures and retries, the monthly limit and several requests at once, removing a profile (spec/13). Needs the dev server started with `AKTA_API_KEY=fake-key AKTA_BASE_URL=http://localhost:4011/api`, see its header. It stops at the first step when the server does not use the fake, so it cannot spend real credits |
| `e2e-employee-pictures` | Upload, replace and remove a picture, refused files, the private bucket, the initials fallback, the team strip on the project page and in the Projects list, "+N" above 8 (spec/14) |
| `e2e-projects` | A win creates the project, leaving Won asks first and suspends it, winning again resumes it, internal and manual projects, statuses, dates, and the guards of the database. Each run adds a few error lines to the Supabase logs |
| `e2e-staffing` | Roles needed card: add, edit, remove, pick list with booked FTE, over-allocation, read-only when not active, the scheduling task rules, the Staffing column and the employee page (spec/11). Checks the guards on purpose, so each run adds a few error lines to the Supabase logs |
| `e2e-guided-tasks` | The forms of the invoicing, contract and handover tasks, the dates, roles and employee screens, Done blocked until the required fields are filled in, the win message with its pasted text, skipping saving nothing, My tasks opening the same forms, and the guard of the database (spec/12). Run it with `BASE_URL` to test another dev server |
| `e2e-process-screens` | Processes overview, process page with its column of steps, focus area, History and win message, My tasks, the Processes cards (spec/08, spec/12) |
| `e2e-process-types` | Losing an opportunity starts the lost deal follow-up and leaving Lost cancels it, a proposal review started by hand, one running process per type, the independent review refused for the owner (functions and triggers), Won to Lost and back, the stages of each type on the process page, Type column, filter and counts, Start process with the reviewer choice, the Process models area and the process map (spec/10) |
| `e2e-rfp` | The RFP flag and details, the 14 days rule, due dates from the key dates, the flag locked while it runs, Change dates (tasks move, hand-moved tasks stay, presentation tasks, no clearing), an RFP from the New opportunity form with no question round, escalation after one day, Lost cancels and Won keeps it, the models page. Needs `CRON_SECRET` for the escalation step |
| `e2e-processes` | A win starts a process, leaving Won cancels it, the process functions and the overdue check (spec/08). Needs `CRON_SECRET` on the dev server. It checks the guards on purpose, so each run adds about six error lines to the Supabase logs (`task_not_open`, `process_not_running`, `mandatory_open`, `stage_changed`, a unique violation) |

## Recipes

### Add a rule or a validation

```mermaid
flowchart LR
  t["1. Failing unit test<br/>in a test file in src/lib/domain"] --> f["2. Pure function<br/>in src/lib/domain"]
  f --> a["3. Call it from the<br/>server action"]
  a --> m["4. Message in<br/>src/lib/text.ts"]
  m --> d["5. Database check if it is<br/>a hard rule (new migration)"]
  d --> e["6. Browser test of the<br/>screen behaviour"]
```

### Add a field to a record

1. **Migration:** `npx supabase migration new add_x`, write the SQL (column, check), `--dry-run`, then apply. Never edit an applied migration.
2. **Write path:** add the key to the matching `apply_*_update` / `create_*` function (new migration with `create or replace`) and to the `sanitize...` function in `src/lib/domain` (the allow-list: unknown keys are dropped).
3. **Read path:** add the column to the query in `src/lib/data/*` and to its row type.
4. **Screen:** add an `InlineField` (or a form field) and the label in `src/lib/text.ts`.
5. **Test:** unit test for the sanitizer, browser test for the edit.
6. If the field is part of the spec, update `spec/01-data-dictionary.md` and log it in `spec/CHANGES.md` first.

### Add a server action

Copy the shape of a neighbour in the same file:

1. `isId` on every id argument (a test fails otherwise).
2. Clean the input with a `sanitize...` function.
3. Read the current state, plan with domain functions, write through a data-layer function (a Postgres function if more than one row changes).
4. `revalidatePath("/", "layout")`, and wrap in `try/catch` with `logActionError`.

### Add a screen

Server component page with the slow parts inside `<Suspense>` (anything reading cookies or `params`), data from `src/lib/data`, interactive parts as small client components. Put all text in `src/lib/text.ts` and add a browser test for the empty and the filled state.

### Change the database safely

There is one shared database. Add columns and functions in a way the currently deployed code still works with, then deploy the code. Re-check `supabase db push --dry-run` before applying.
