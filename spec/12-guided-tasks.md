# Guided tasks: forms and widgets inside the steps of a process

Status: DRAFT, 2026-12-09, assumptions not yet reviewed. Not part of version 1.0 and not yet built. It extends `08-processes.md`: a task is no longer only a line to tick off, it can guide the user through a form or a widget before it is completed.
Like the rest of the spec, this describes behaviour only. How the forms are drawn, and how this works with another process engine, is a technical choice recorded in `docs/`.

## Purpose

In `08` a task has a title, a due date, an assignee and a note. Doing the work happens outside the application, and the task is the reminder and the record that it was done. That keeps processes simple, but it leaves the user alone at the moments that matter: confirming the dates, defining the roles, picking the people. A **guided task** opens the form or widget for that step, checks it, saves what it collects, and only then completes. What a task collects is part of the process definition, so it is visible in the template, in the process models of `10`, and in the History.

```mermaid
flowchart LR
  T["Open task"] -->|"user opens it"| F["Form or widget"]
  F -->|"completion rule not met"| F
  F -->|"completion rule met"| D["Done<br/>data saved with the task"]
  T -->|"mandatory: reason"| S["Skipped"]
```

## Terms

| Term | Meaning |
|---|---|
| Form | A short list of fields a task asks for, for example a date and a note. The answers are saved on the task |
| Widget | A named screen part that edits something that lives elsewhere, for example the role needs of the project. It saves where that data lives |
| Completion rule | What must be true before the task can be completed, for example "both delivery dates are set" |
| Guided task | A task of a template that has a form or a widget and a completion rule |

## Rules

1. **A template task can have a form or a widget.** The template says which one, which fields it has and which are required, and the completion rule. A task without either keeps the optional note of `08`.
2. **Doing a task opens its form or widget.** The task is completed from inside it. The **Done** button stays disabled, with the reason shown next to it, until the completion rule is met. The answers are saved in the same step as the completion, so a task is never done without its data.
3. **Fields.** A form field is text (at most 200 characters), long text (at most 5,000), a date, an email address, a number, a choice, a user, or yes or no. Each is required or optional, with the checks of `04-data-handling.md`. A form has at most ten fields.
4. **Widgets edit the real data.** A widget does not keep a copy. Confirming the delivery dates edits the dates of the project, defining roles edits its role needs, and picking employees fills them. The same data can also be edited on the project page (`11`). The task only checks the completion rule and completes.
5. **Where answers live.** The answers of a form are saved on the task and shown on it once it is done, read-only (`08` rule 8). The data a widget wrote is not repeated on the task.
6. **Completion by data, not by order.** A completion rule looks at the data only. A task of a later stage can be done early if its rule is met, as in `08` rule 8. A rule that needs earlier work says so, for example "pick employees" needs at least one role need.
7. **Skipping.** A mandatory task is skipped with a reason, as in `08` rule 9, and nothing from its form is saved. An optional task is skipped without one.
8. **Added tasks.** A task a user adds has no form, only the optional note, and is never mandatory.
9. **Versions.** The forms belong to the versioned template. A running process keeps the forms of the version it started with.
10. **History.** The History of `08` shows, next to each done task, what it collected: the answers of its form, or a short line for a widget such as "Delivery dates set: 3 Jan 2027 to 30 Jun 2027".
11. **Process models.** The process models of `10` show, for every task, whether it has a form or a widget and what it collects.
12. **Timeline.** Completing a guided task writes the entry of `08`. A widget writes its own entries too, for example `delivery_dates_set` and `staffing_changed`.

## Forms and widgets of project start

The tasks of `08`. "Task" means the template task; fields marked with * are required.

| Task | Form or widget | Collects | Completion rule | Saved on |
|---|---|---|---|---|
| Announce the win internally | Win message widget | Subject* and message* (prefilled, editable) | A message text is written | The task note |
| Communicate the win to the customer | Win message widget | Subject* and message* (prefilled, editable), the addresses it was sent to | A message text is written | The task note |
| Register the customer for invoicing | Form | Invoice email*, customer or reference number, payment term in days | The invoice email is filled in | The company |
| Confirm the agreed delivery dates | Delivery dates widget | Start date*, end date* | Both dates are set and the end is not before the start | The project |
| Define the roles needed | Role needs widget | Role needs: required skills, FTE share | The delivery period is set and there is at least one role need | The project |
| Pick employees for the roles | Employee picker widget | An employee for every role need | Every role need has an employee | The project |
| Prepare the contract and project set-up | Form | Contract signed date*, contract or order reference, a note | The signed date is filled in | The task |
| Hold the kickoff meeting with the customer | Form | Meeting date*, attendees, a note | The meeting date is filled in | The task |
| Hand over to the delivery lead | Form | Delivery lead* (a user), handover note* | A lead is chosen and a note is written | The project (its lead) and the task |

## Out of scope

Attachments and file uploads, a form editor in the application, fields that appear depending on other answers, approvals and sign-off steps, sending the collected data anywhere, and forms on tasks that users add.

## Assumptions to review

1. A task can have a form (a field list) or a widget (a named screen part), and that is part of the template, not something drawn separately by hand for each screen.
2. The answers of a form are saved on the task, and a widget edits the data where it lives (the project, the company) without copying it.
3. The two win message tasks require a message text to be written before they can be completed. Today the note is optional.
4. Registering for invoicing asks for the invoice email, an optional reference number and payment term, and saves them on the company, so later projects for the same customer see them.
5. Prepare the contract asks for the signed date, an optional reference and a note, and saves them on the task. A contract is not a record of its own.
6. Hold the kickoff meeting asks for the meeting date, attendees and a note, saved on the task.
7. Hand over to the delivery lead picks a user as the project's lead, which changes the lead of the project, and asks for a handover note.
8. Tasks that users add stay plain, with only the optional note.
9. Done is blocked until the completion rule is met, and skipping a mandatory task needs only a reason and saves nothing from the form.
10. A task of a later stage can be opened and completed early when its completion rule is met.
