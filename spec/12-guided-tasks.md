# Guided tasks: forms and widgets inside the steps of a process

Status: AGREED, 2026-12-09, with all assumptions reviewed. Not part of version 1.0 and not yet built. It extends `08-processes.md`: a task is no longer only a line to tick off, it can guide the user through a form or a widget before it is completed.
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
| Collected so far | An overview of the process page that shows what the process has gathered, grouped by step |

## Rules

1. **A template task can have a form or a widget.** The template says which one, which fields it has and which are required, and the completion rule. A task without either keeps the optional note of `08`.
2. **Doing a task opens its form or widget.** The task is completed from inside it. The **Done** button stays disabled, with the reason shown next to it, until the completion rule is met. The answers are saved in the same step as the completion, so a task is never done without its data.
3. **Fields.** A form field is text (at most 200 characters), long text (at most 5,000), a date, an email address, a number, a choice, a user, or yes or no. Each is required or optional, with the checks of `04-data-handling.md`. A form has at most ten fields.
4. **Widgets edit the real data.** A widget does not keep a copy. Confirming the delivery dates edits the dates of the project, defining roles edits its role needs, and picking employees fills them. The same data can also be edited on the project page (`11`). The task only checks the completion rule and completes.
5. **Where answers live.** Data that has a life beyond the process, which another screen would want later, belongs on a record: the dates, role needs and lead on the project, the invoicing details on the company. Data that only proves that a step happened stays on the task. The template says, for every field, which of the two it is. The answers saved on a task are shown on it once it is done, read-only (`08` rule 8). The data a widget wrote is not repeated on the task.
6. **Completion by data, not by order.** A completion rule looks at the data only. A task of a later stage can be done early if its rule is met, as in `08` rule 8. A rule that needs earlier work says so, for example "pick employees" needs at least one role need.
7. **Skipping.** A mandatory task is skipped with a reason, as in `08` rule 9, and nothing from its form is saved. An optional task is skipped without one.
8. **Added tasks.** A task a user adds has no form, only the optional note, and is never mandatory.
9. **Versions.** The forms belong to the versioned template. A running process keeps the forms of the version it started with.
10. **History.** The History of `08` shows, next to each done task, what it collected: the answers of its form, or a short line for a widget such as "Delivery dates set: 3 Jan 2027 to 30 Jun 2027".
11. **Process models.** The process models of `10` show, for every task, whether it has a form or a widget and what it collects.
12. **The process page is built around the step.** It has a column listing all stages and their tasks with their status (done, current, overdue, skipped, still to come), and a focus area that shows the form or widget of the selected task with its due date, assignee and what the step is for. It opens on the next open task. A task of a later stage can be selected and done early (`08` rule 8). The selected task is in the address, so a link opens that step. On a small screen the column becomes a list to choose from.
13. **Collected so far.** One entry of the column shows what the process has gathered, read-only and grouped by step: the data on the records (dates, roles and employees, invoicing details, lead) and the answers saved on tasks. A step that is not done yet shows what is still missing. The fields of the current step are marked.
14. **Timeline.** Completing a guided task writes the entry of `08`. A widget writes its own entries too, for example `delivery_dates_set` and `staffing_changed`.

## Forms and widgets of project start

The tasks of `08`. "Task" means the template task; fields marked with * are required.

| Task | Form or widget | Collects | Completion rule | Saved on |
|---|---|---|---|---|
| Announce the win internally | Win message widget | The prefilled draft with Copy buttons, and the text of the email that was sent* (pasted) | The sent text is filled in | The task note |
| Communicate the win to the customer | Win message widget | The prefilled draft with Copy buttons, the text of the email that was sent* (pasted), the addresses it was sent to | The sent text is filled in | The task note |
| Register the customer for invoicing | Form | Invoice email*, customer or reference number, payment term in days | The invoice email is filled in | The company (`invoice_email`, `customer_reference`, `payment_term_days`) |
| Confirm the agreed delivery dates | Delivery dates widget | Start date*, end date* | Both dates are set and the end is not before the start | The project |
| Define the roles needed | Role needs widget | Role needs: required skills, FTE share | The delivery period is set and there is at least one role need | The project |
| Pick employees for the roles | Employee picker widget | An employee for every role need | Every role need has an employee | The project |
| Prepare the contract and project set-up | Form | Contract signed date*, contract or order reference, a note | The signed date is filled in | The task |
| Hold the kickoff meeting with the customer | Form | Meeting date*, attendees, a note | The meeting date is filled in | The task |
| Hand over to the delivery lead | Form | Delivery lead* (a user), handover note* | A lead is chosen and a note is written | The project (its lead) and the task |

**The win message widget.** It shows the prefilled draft of `08` with its Copy buttons, so the user can use it in their own email program. Below it is an empty box for the text of the email that was actually sent, with a grey hint such as "Paste the text of the email you sent…" that disappears when the user types. What is pasted there is saved as the note of the task, so the record shows what was really sent and not only the draft.

## Out of scope

Attachments and file uploads, a form editor in the application, fields that appear depending on other answers, approvals and sign-off steps, sending the collected data anywhere, and forms on tasks that users add.

## Assumptions to review

1. A task can have a form (a field list) or a widget (a named screen part), defined in the process template. Each task shows only its own form or widget, in a focus area beside a column listing all steps with their status, and Collected so far is one of the steps. **Agreed 9 Dec 2026, after comparing a single data container per process, one form per step and tabs.**
2. Data that has a life beyond the process is saved on a record, and data that only proves that a step happened is saved on the task. The template says which is which for each field. **Agreed 9 Dec 2026.**
3. The two win message tasks require the text of the email that was sent before they can be completed, pasted into an empty box with a grey hint. The draft with Copy buttons stays above it. **Agreed 9 Dec 2026, changed from a required message in the draft.**
4. Registering for invoicing asks for the invoice email, an optional reference and payment term, and saves them on the company. There is one invoice email per company. **Agreed 9 Dec 2026.**
5. Prepare the contract asks for the signed date, an optional reference and a note, saved on the task. There is no file or link for the contract in this version. **Agreed 9 Dec 2026.**
6. Hold the kickoff meeting asks for the meeting date, attendees as free text and a note, saved on the task. **Agreed 9 Dec 2026.**
7. Hand over to the delivery lead picks a user as the project's lead, which changes the lead of the project, and asks for a handover note. **Agreed 9 Dec 2026.**
8. Tasks that users add stay plain, with only the optional note. **Agreed 9 Dec 2026.**
9. Done is blocked until the completion rule is met. Skipping a mandatory task needs only a reason, saves nothing from the form, and leaves data that a widget already saved on its record. **Agreed 9 Dec 2026.**
10. A task of a later stage can be opened and completed early when its completion rule is met. **Agreed 9 Dec 2026.**
