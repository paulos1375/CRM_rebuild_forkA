# Code map

Where things live, and how the screens are put together.

## Folder map

```text
src/
├── app/                       Next.js App Router
│   ├── layout.tsx             Frame: header, search, credit footer, logo provider
│   ├── opportunities/         list + board, [id] page, archived view
│   ├── companies/             list, [id] page, archived view
│   ├── contacts/              list, [id] page, archived view
│   ├── settings/              propositions, skills and technologies, skill-actions.ts (skill and employee actions)
│   ├── companies/akta-actions.ts  Server actions of the AKTA profile: the free lookup, the paid fetch, remove (docs/01)
│   ├── employees/             Employees overview, [id] employee page with levels, [id]/picture/route.ts (serves a picture), picture-actions.ts (upload and remove)
│   ├── rfp/actions.ts        Server actions of the RFP response: start, change the key dates, remove the flag
│   ├── processes/             Processes overview, [id] process page, actions.ts (task and process actions)
│   ├── tasks/                 My tasks
│   ├── projects/              Projects list, [id] project page, actions.ts (project actions), staffing-actions.ts (role needs and picks)
│   ├── logo/[domain]/route.ts Route handler: cached logo proxy
│   ├── api/cron/check-overdue/route.ts  Route handler: the daily overdue check (needs CRON_SECRET)
│   ├── **/actions.ts          Server actions ("use server"), one file per area
│   └── action-support.ts      Shared result type and helpers for actions
├── components/
│   ├── ui/                    shadcn components (generated, lightly edited)
│   ├── opportunity/           Opportunity page parts: InlineField, StageControl, Timeline...
│   ├── opportunities/         List, table, board, filters
│   ├── companies/ contacts/   Tables
│   ├── records/               Create dialogs, archive button, duplicate warnings, form fields
│   ├── lists/                 Sortable header, filters, pagination shared by the company and contact lists
│   ├── company/               CompanyLogo, CompanyName, logo context
│   ├── settings/              Proposition and skill lists, AppearanceSettings (themes and options)
│   ├── list-link.tsx, remember-list.tsx   The links that open a list the way it was left, and the part of a list page that keeps its address (spec/03, Remembered lists)
│   ├── nav-link.tsx           Header link that marks the current page (aria-current)
│   ├── employees/             Employee overview with all skills, employee page editor, EmployeeAvatar (picture or initials circle), PictureControls, TeamStrip (spec/14)
│   ├── rfp/                   The RFP flag, the details dialog, the key dates and Change dates
│   ├── process/               Overview table and filters, the column of steps and the focus area of the process page (the form of a guided task, the dates, roles and employee panels and the win message are panels inside the focus area), Collected so far, the skip and reason dialogs, History, Processes card
│   └── project/               Projects list, filters, new project dialog, project page controls, Roles needed card, Project card
└── lib/
    ├── domain/                Pure business rules + their unit tests
    ├── data/                  Supabase access (server-only)
    ├── process-engine/        The engine interface and the Postgres engine (docs/07)
    ├── supabase/server.ts     The one place the secret key is used
    ├── text.ts                All interface text (one object)
    ├── akta-client.ts         The conversation with akta.pro: search, fetch, retries, the key (server-only)
    ├── picture-process.ts     Turns an upload into the stored square WebP with sharp (server-only)
    ├── appearance.ts          Theme and option names, cookie parsing, the init script (pure, tested)
    ├── list-memory.ts         Remembered lists: the cookie, what is kept per user and list, the address a header or Back link opens (pure, tested)
    └── *.ts                   List/board/logo helpers, formats (pure)
supabase/
├── migrations/                Hand-written SQL, applied with the Supabase CLI
└── seed.sql                   Reloadable demo data
scripts/                       Playwright browser tests (e2e-*.js)
spec/                          The functional specification (source of truth)
docs/                          This documentation
```

## The domain layer (`src/lib/domain`)

Pure functions, no I/O. Each file answers one kind of question. Every file has a `.test.ts` beside it.

| File | Answers |
|---|---|
| `types.ts` | The vocabulary: stages, roles, priorities, reasons, entry types |
| `stage-gates.ts`, `stage-change.ts` | Which fields a stage needs. What a stage change does and logs |
| `derived.ts` | `isOpen`, `isOverdue`, `needsAttention`, `lastActivity` |
| `next-action.ts` | Next-action validation, timeline entries for set / change / complete |
| `validation.ts`, `inputs.ts` | Limits (names 200, free text 5,000), cleaning raw input from the browser |
| `record-edits.ts`, `record-creation.ts` | Company and contact edits and creation, duplicate matching |
| `relations.ts`, `archiving.ts` | Link rules, what may be archived or restored |
| `tracked-changes.ts` | Which field changes are written to the timeline |
| `process-focus.ts` | The selected step of the process page (from the address), the status of each step in the column, and Collected so far: what the records and the tasks have gathered, and the History lines |
| `task-forms.ts` | Forms of guided tasks: field kinds and limits, checking the answers, sorting them by where they are saved (task, company, project lead), the History lines |
| `rfp.ts` | The RFP response: the check of the details, the plan of the start and the plan of a change of the key dates |
| `processes.ts`, `skills.ts` | The process types, their stages and templates, process and task rules, escalation. Skills, levels and the employee pick list |
| `staffing.ts` | Role need rules: validation, the requirements text, load in tenths of an FTE, warnings, the completion rules of the scheduling tasks, plans for add, change, remove and pick with their timeline entries |
| `projects.ts`, `project-views.ts` | The project rules (create, dates, suspend, resume, complete, cancel, the leaving-Won confirmation text) and what the Projects list shows |
| `process-views.ts`, `win-messages.ts` | What the process screens show: overview rows, filters in the URL, My tasks groups, the History; the prefilled win messages |
| `search.ts`, `propositions.ts`, `notes.ts`, `ids.ts`, `dates.ts` | Search words, proposition names, note text, id check, Amsterdam dates |

Outside `domain/`, `src/lib/*.ts` has the pure helpers for list screens (`opportunity-list.ts`, `company-list.ts`, `contact-list.ts`: filter, sort, page, parse the URL), the board (`board.ts`), formats and the logo rules (`logo.ts`, `logo-fetch.ts`).

## The data layer (`src/lib/data`)

Each file is a thin wrapper over Supabase. Reads return typed objects. Writes call Postgres functions (see [data model](03-data-model.md#write-functions)).

| File | Provides |
|---|---|
| `opportunities.ts`, `companies.ts`, `contacts.ts` | List rows with what the lists show |
| `opportunity-detail.ts` | One opportunity with company, contacts, propositions, next action |
| `timeline.ts` | Timeline of any record, last-activity dates |
| `opportunity-writes.ts`, `record-writes.ts`, `record-creates.ts` | Calls to the write functions |
| `archiving.ts`, `propositions.ts`, `users.ts`, `search.ts`, `logo-domains.ts` | Archive, settings, current user, search, "is this a company domain" |
| `skills.ts` | Skills, technologies, employees and their levels |
| `processes.ts` | Process state, tasks, the new customer check and the overdue candidates (reads), guard codes of the process functions |
| `staffing-view.ts` | What the Roles needed card shows for a project (role needs, warnings, pick lists). Used by the project page and by the staffing screens of the tasks |
| `projects.ts` | Reads for projects: the list, one project, the project of an opportunity, its timeline, what leaving Won would affect. Writes are in `src/lib/project-service.ts` |
| `staffing.ts` | Reads for staffing: role needs of a project, counts per project, the bookings of active projects (the load), over-allocated projects, the projects of an employee. Writes are in `src/lib/staffing-service.ts` |
| `process-lists.ts` | Reads for the process screens: overview rows, a process with its tasks and entries, My tasks, the overdue count, the win message data |
| `fetch-all.ts` | Reads past the 1,000-row API limit |

## Server actions

One file per area, each exported function is a public endpoint. Every action follows the same steps (see the write diagram in [architecture](01-architecture.md#how-a-write-works)): check ids with `isId`, clean input, read, plan with domain rules, write, `revalidatePath`. Errors are logged on the server with `logActionError` and a friendly message goes back.

A test (`src/lib/domain/ids.test.ts`) fails if an action takes an id and does not check it.

## How a screen is composed

The opportunity page as an example. Server components fetch the data and pass it down; the client components (marked) handle interaction.

```mermaid
flowchart TB
  page["opportunities/[id]/page.tsx<br/>(server)"]
  page --> head["Header: title (InlineField),<br/>StageBadge, ArchiveButton, CompanyName"]
  page --> details["DetailsPanel"]
  page --> na["NextActionPanel"]
  page --> cp["ContactsPanel"]
  page --> tl["Timeline"]

  details --> inl["InlineField x6<br/>(client): pencil, editor, save"]
  details --> sc["StageControl<br/>(client): gate dialog"]
  na --> nae["NextActionEditor<br/>(client): set, change, complete"]
  cp --> link["Link / create-and-link dialog<br/>(client)"]
  tl --> note["AddNoteForm, note edit/delete<br/>(client)"]

  inl --> act1["updateOpportunityField,<br/>changeOpportunityCompany"]
  sc --> act2["changeStage"]
  nae --> act3["saveNextAction,<br/>completeNextAction"]
  link --> act4["linkContact, createAndLinkContact,<br/>changeContactRole, unlinkContact"]
  note --> act5["addNote, editNote, deleteNote"]
```

## Reusable building blocks

| Piece | Used for |
|---|---|
| `InlineField` | Shows a value with a pencil that becomes an editor. Works for opportunities, companies and contacts. Kinds: `text`, `money`, `percent`, `date`, `select`, `propositions` (multi-select) |
| `SelectField`, `TextField` (`records/fields.tsx`) | Form fields with labels and error messages |
| `useMatches` | Debounced lookups while typing (duplicate warnings, similar company names) |
| `CompanyLogo`, `CompanyName` | A logo (or a letter) next to a company name, everywhere a company appears |
| `text.ts` | Every interface string. Add text here, never inline |
| `describeResult`, `describeCreateError` | Turn an action's error result into messages for the form |

## Conventions

- **Interface text** lives in `src/lib/text.ts`. Everything is English; the single file keeps translation possible.
- **Time and money:** dates are calendar dates in the Europe/Amsterdam zone (`todayInAmsterdam`), amounts are euros (`formatEuro`).
- **IDs** from the browser are checked with `isId` before use.
- **Filters and sorting** are kept in the URL, parsed by pure functions, so a list is a shareable link.
