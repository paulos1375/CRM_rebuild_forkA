# Process specs: the index

Every process type has its own file in this folder, named `process-<type>.md`, so the numbered specs do not grow with every new process. This page lists them. What every process shares is not repeated in the files:

- `../08-processes.md`: the core rules of every process (tasks, mandatory tasks and skipping with a reason, completing stages, overdue and escalation, cancelling, the timeline entries) and the first type, project start.
- `../10-process-types.md`: what a process type is, the rules that apply to every type (templates, one running process per type per opportunity, automatic and manual starts, the independent review), the views (overview, models, process page, map) and two more types.
- `../12-guided-tasks.md`: the forms, widgets and win messages inside the tasks.
- `../15-process-catalogue.md`: the catalogue of 28 processes (built and ideas), each with a short and a long description. It is the overview; the detailed spec of a process goes in this folder.

## The types

| Type | Starts | File | Status |
|---|---|---|---|
| Project start | Automatically when an opportunity is won | `process-project-start.md` | Built |
| Proposal review | By hand from the opportunity page | `process-proposal-review.md` | Built |
| Lost deal follow-up | Automatically when an opportunity is lost | `process-lost-deal-follow-up.md` | Built |
| RFP response | By ticking the RFP flag of an opportunity | `process-rfp-response.md` | Decided, not built |

## Adding a process

1. Write `process-<type>.md` here. Say what starts it, its stages and tasks with due dates and marks, its data, what it does with the opportunity, and what is out of scope and deferred.
2. Add a row to the table above, update its entry in `../15-process-catalogue.md` (status and a link to the file), and add one line to `../00-overview.md` only when the process needs one.
3. Log it in `../CHANGES.md`, and add the slice to `plan.md`.
4. Anything that every process needs (a new rule, a new kind of step) is a change to `08`, `10` or `12`, not to the file of one type.

## History

Project start, proposal review and lost deal follow-up were first written in `08-processes.md` and `10-process-types.md`. On 2026-12-13 each was moved into its own file here. `08` keeps the shared rules and a short pointer for each project start rule, so that a reference such as "`08` rule 12" still finds its rule, and `10` keeps what every type shares.
