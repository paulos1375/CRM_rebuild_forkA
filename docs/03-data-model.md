# Data model

Sixteen tables in the `public` schema of Supabase Postgres. The field-by-field definitions (labels, allowed values) are in [`spec/01-data-dictionary.md`](../spec/01-data-dictionary.md). This page shows the shape and the rules the database enforces itself.

## Entities and relations

```mermaid
erDiagram
  app_users ||--o{ companies : "owns"
  app_users ||--o{ contacts : "owns"
  app_users ||--o{ opportunities : "owns"
  companies ||--o{ contacts : "has"
  companies ||--o{ opportunities : "has"
  opportunities ||--o| next_actions : "has at most one"
  opportunities ||--o{ opportunity_propositions : ""
  propositions ||--o{ opportunity_propositions : ""
  opportunities ||--o{ opportunity_contacts : ""
  employees ||--o{ employee_levels : "level 1 to 4"
  opportunities ||--o{ processes : "one running per type"
  processes ||--o{ process_tasks : ""
  opportunities ||--o| projects : "created by the win"
  companies ||--o{ projects : "external projects"
  projects ||--o{ timeline_entries : "entries of the project"
  projects ||--o{ role_needs : "what the project needs staffed"
  role_needs ||--o{ role_need_items : "required skills and technologies"
  items ||--o{ role_need_items : ""
  employees ||--o{ role_needs : "fills"
  processes ||--o{ timeline_entries : "entries of the process"
  items ||--o{ employee_levels : ""
  contacts ||--o{ opportunity_contacts : "role per link"
  companies ||--o{ timeline_entries : ""
  contacts ||--o{ timeline_entries : ""
  opportunities ||--o{ timeline_entries : ""
  companies ||--o{ notes : ""
  contacts ||--o{ notes : ""
  opportunities ||--o{ notes : ""
  notes ||--o| timeline_entries : "a note shows as an entry"

  companies {
    bigint id PK
    text name
    text website "drives the logo"
    text relationship "prospect or customer"
    text invoice_email "set by the invoicing task"
    text customer_reference
    smallint payment_term_days "0 to 365"
    bool archived
  }
  contacts {
    bigint id PK
    text first_name
    text last_name
    text email
    bigint company_id FK "may be null"
    bool archived
  }
  opportunities {
    bigint id PK
    text name
    text stage "new to lost"
    numeric deal_value
    text closing_reason
    date closed_date
    bool archived
  }
  opportunity_contacts {
    bigint opportunity_id FK
    bigint contact_id FK
    text role
  }
  next_actions {
    bigint opportunity_id FK "unique"
    text type
    date due_date
    text note
  }
  timeline_entries {
    bigint id PK
    text entry_type
    text detail
    bigint note_id FK
    bigint actor_id FK
  }
```

Notes on the shape:

- **A timeline entry or a note belongs to exactly one record.** Three nullable foreign keys (`company_id`, `contact_id`, `opportunity_id`) and a check that exactly one is set. The same pattern is used by `notes`.
- **The timeline is the only history.** There are no audit tables. System entries (`created`, `stage_changed`, `owner_changed`, ...) are inserted by the write functions in the same transaction as the change.
- **A note appears on the timeline** through `timeline_entries.note_id` (deleting the note removes its entry).
- **Archived is a flag**, not a deletion. There is no delete in version 1.
- **A contact link is history.** `opportunity_contacts` holds one role per contact and opportunity (unique pair). A trigger refuses a link when the contact is not at the opportunity's company at the time of linking.
- **Creator and owner** are `app_users`. There is no login, "who" is the user switcher.

## Rules the database enforces itself

The application validates first and shows messages. These constraints are the backstop, so nothing can store bad data even if the app is bypassed.

| Table | Constraint |
|---|---|
| all names | trimmed, 1 to 200 characters |
| `contacts.email` | looks like an email |
| `opportunities` | `rfp` (yes or no, default no) is locked on while an RFP response runs (trigger `guard_rfp_flag`, `rfp_locked`); stage in the six values; deal value 0 or more; win percentage 0 to 100; end date not before start date; closed date set exactly when the stage is Won or Lost; closing reason must match Won or Lost; reason "other" needs a note |
| `next_actions` | one per opportunity; type "other" needs a note |
| free text | notes, closing note, next-action note at most 5,000 characters; timeline detail at most 11,000 |
| `propositions` | unique name, ignoring case and spaces (unique index on `lower(btrim(name))`) |
| `items` | skills and technologies in one list: kind is skill or technology and cannot be changed (trigger); unique name across both kinds, ignoring case and spaces |
| `employee_levels` | one row per employee and item, level 1 to 4; level 0 is no row |
| `projects` | internal (no company, no opportunity) or external (a company); at most one per opportunity (partial unique index); end not before start; a reason exactly when suspended or cancelled; ended exactly when completed or cancelled |
| `role_needs` | FTE share 0.2, 0.4, 0.6, 0.8 or 1.0; at most one employee; belongs to a project |
| `role_need_items` | one row per role need and item, minimum level 1 to 4; the application demands at least one skill |
| `processes` | one running process per opportunity and type (partial unique index); the stage must belong to the type (project start: kickoff, scheduling, start; proposal review: prepare, review, send; lost deal follow-up: debrief, stay_in_touch; RFP response: qualify, questions, reply, present); ended exactly when not running; a cancel reason exactly when cancelled. An RFP response has the key dates `question_round`, `question_deadline`, `submission_deadline` and `presentation_date`, complete and in order (`processes_key_dates_check`); the other types have none |
| `process_tasks` | closed (done or skipped) exactly when it has a closing time; titles 1 to 200 characters; notes at most 5,000; `answers` is a JSON object (the answers of the task's form, kept only on a done task); `moved_by_hand` is set when a user changes the due date, so a change of the RFP key dates does not move it; `escalate_after_days` (1 to 30) lets a template task escalate sooner than the usual 3 days |
| `companies` | `invoice_email` looks like an email and is at most 200 characters; `customer_reference` 1 to 200; `payment_term_days` 0 to 365 |
| `timeline_entries` | exactly one record; a note entry has a note |

## Write functions

Multi-step writes are Postgres functions called with `rpc(...)`. All run as the caller (security invoker), and `execute` is granted to `service_role` only.

| Function | Does, in one transaction |
|---|---|
| `apply_opportunity_update` | Update fields, replace propositions, set or clear the next action, promote the company to Customer, insert timeline entries |
| `apply_company_update`, `apply_contact_update` | Update fields, insert timeline entries |
| `create_company`, `create_contact`, `create_opportunity` | Insert the record and its "created" entry; an opportunity can create its company first; a contact can link to an opportunity |
| `add_note` | Insert the note and its timeline entry |
| `apply_opportunity_stage_change` | Everything `apply_opportunity_update` does. When the opportunity is won: starts a process (with its tasks and entry) and creates its project, or resumes a suspended one. When it leaves Won: cancels the running project start and suspends the project. `p_start_processes` and `p_cancel_processes` start and cancel the other types (Lost: lost deal follow-up) |
| `create_process`, `start_manual_process` | Store a started process with its tasks and entry. `start_manual_process` is the start by hand of a proposal review: refused with `opportunity_not_open` (not open or archived) and `process_running` |
| `start_rfp_response`, `create_rfp_opportunity`, `clear_rfp_flag`, `update_rfp_dates` | The RFP response (`spec/processes/process-rfp-response.md`): start it on an open opportunity and set the flag (`opportunity_not_open`, `process_running`), create an opportunity that is an RFP and start it in one transaction, remove the flag (`rfp_locked` while it runs), change the key dates with the tasks that move and the tasks that appear (`process_not_running`). `create_process` also reads the key dates and the escalation days; `update_process_task` marks a due date changed by hand |
| `guard_independent_review_task`, `guard_independent_review_owner` (triggers) | The assignee of an independent review task is never the owner of its process: `review_by_owner`, on any insert or update of either |
| `create_project`, `update_project_dates`, `update_project`, `change_project_status` | Create an internal project or an external one without an opportunity, change the dates, rename and re-lead, move a project between statuses. They re-check the status under a lock and raise a code (`project_wrong_status`, `opportunity_not_won`) when it changed |
| `add_role_need`, `update_role_need`, `remove_role_need`, `set_role_need_employee` | Add, change (items are replaced), remove and fill a role need, with the project's timeline entry. Each locks the project and accepts only an active one (`project_wrong_status`); a pick also raises `role_need_changed` when the role need has another employee than the one the application saw, and `role_need_not_found` |
| `close_process_task`, `add_process_task`, `update_process_task` | Mark a task done or skipped (closing can also check the roles of the project under its lock: `needs_role_need`, `needs_employees`), add a task, change an assignee or due date, each with its entries. They re-check state under a lock and raise a code (`task_not_open`, `process_not_running`) when it changed |
| `complete_guided_task` | Completes a task together with what it collected: the answers on the task, any of the invoicing fields on the company, the lead or the delivery dates of the project, and the entries of the process and the project, in one transaction. Raises `task_not_open`, `process_not_running` or `needs_project` |
| `complete_process_stage`, `cancel_process`, `set_process_owner` | Move the process on or end it, change its owner, with entries |
| `escalate_tasks` | Flag tasks and processes as escalated, once per task, with an entry each |
| `set_record_archived` | Archive or restore, re-checking the rules under a lock: a company with open opportunities cannot be archived, an open opportunity cannot be restored under an archived company |

The application builds the timeline entries (what to say, with domain functions). The function only stores them. That keeps the rules testable without a database.

## Security of the data

```mermaid
flowchart LR
  anon["Browser key (anon)"] -. "no grants, no policies" .-x tables
  app["App server<br/>secret key = service_role"] --> fn["Write functions<br/>(execute: service_role only)"]
  app --> tables[("Tables<br/>RLS on, 0 policies")]
  fn --> tables
```

Row-level security is on for every table with **no policies**, which means deny-all for the public roles. `anon` and `authenticated` have no table grants and cannot run the functions. Only the server's secret key, which bypasses RLS, can read or write. More in [security](05-security-and-operations.md).

## Migrations and seed

| File | Adds |
|---|---|
| `20261120224946_create_crm_schema` | Tables, constraints, indexes, RLS |
| `20261120234101_add_write_functions` | `apply_opportunity_update`, `add_note` |
| `20261121122321_edit_functions` | Company and contact update functions |
| `20261121124118_create_functions` | The three create functions |
| `20261121211601_archive_functions` | `set_record_archived` |
| `20261123225901_text_limits_and_unique_propositions` | Length checks, unique proposition names |
| `20261211213056_app_settings` | `app_settings` (key, JSON value, `updated_at`): the settings of the whole application, the appearance first |
| `20261211141728_akta_profile` | `industries`, the six `akta_*` section tables, `akta_requests`, the `akta_profile` entry type and the functions `begin_akta_request`, `fail_akta_request`, `store_akta_profile`, `remove_akta_profile`, `ensure_industry` |
| `20261210233521_employee_pictures` | `employees.picture_key` and the private storage bucket `employee-pictures` (2 MB, WebP only, no policies) |
| `20261208214610_skills_and_employees` | `items`, `employees`, `employee_levels`, the 15 starting skills and technologies |
| `20261209231807_projects` | `projects`, `timeline_entries.project_id`, the project entry types, the project functions, the new `apply_opportunity_stage_change`, and a project for every opportunity that was already won |
| `20261213231138_rfp_response` | `opportunities.rfp` with its guard, the type `rfp_response` and its stages, the key date columns, `process_tasks.moved_by_hand` and `escalate_after_days`, the entry types `rfp_changed` and `rfp_dates_changed`, the four RFP functions |
| `20261210224120_process_types` | The two new types and their stages, `process_tasks.independent_review` with its two triggers, `create_process`, `start_manual_process` and the new `apply_opportunity_stage_change` |
| `20261210100319_guided_task_dates` | `complete_guided_task` gets `p_dates`, so the delivery dates widget saves the dates and completes the task together |
| `20261210093904_guided_tasks` | The invoicing columns on `companies`, `process_tasks.answers`, the entry type `project_lead_changed`, `complete_guided_task` |
| `20261210083350_staffing_task_checks` | `close_process_task` gets the optional `p_check` argument for the two staffing tasks |
| `20261210002752_role_needs` | `role_needs`, `role_need_items` and their four write functions |
| `20261209155638_processes` | `processes`, `process_tasks`, `timeline_entries.process_id`, the process entry types, the process functions |

Never edit an applied migration; add a new one. `supabase/seed.sql` empties every table and loads demo data (real company names, fictional people and deals, dates relative to today). It is run by pasting it into the Supabase SQL Editor, not as a migration.
