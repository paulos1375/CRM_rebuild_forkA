# RFP response: a formal tender process

Status: DRAFT, 2026-12-13, for review. Not part of version 1.0 and not yet built. It adds a fourth process type to `10-process-types.md` and follows `08-processes.md` and `12-guided-tasks.md` for everything it does not change.
Like the rest of the spec, this describes behaviour only.

## Purpose

When a customer sends a formal request for proposal (an RFP), the work is set by the customer's dates: a deadline for questions, a deadline for the reply, and often a presentation. The firm first decides whether to bid at all, then asks its questions, writes and reviews the reply, and presents it. This process keeps those steps and their dates in one place.

An RFP is always an opportunity. The opportunity goes through the buckets as usual (New to Won or Lost, `02`), and the process runs next to it. The process does not move the opportunity, and moving the opportunity does not complete steps.

```mermaid
flowchart LR
  O["Opportunity<br/>New, Qualified, Proposal,<br/>Negotiation, Won or Lost"] -->|"Start process, key dates"| P
  subgraph P["RFP response (runs next to the buckets)"]
    Q["Qualify<br/>bid or no-bid"] --> A["Ask questions"] --> R["Reply"] --> T["Present<br/>(optional)"]
  end
  Q -.->|"no-bid: cancel with a reason"| X["Process cancelled"]
  O -->|"Lost"| X
```

## Terms

| Term | Meaning |
|---|---|
| RFP response | The process type of this file, type `rfp_response`, stages Qualify, Ask questions, Reply and Present |
| Key dates | The question deadline, the submission deadline and the presentation date of the RFP. They are entered when the process starts and set the due dates of its tasks |
| Submission deadline | The date by which the reply must be with the customer. The only required key date |
| Placeholder date | A key date that is not known yet. The process counts with a date of its own until the real one is entered, see rule 4 |
| No-bid | The decision not to answer the RFP. It ends the process by cancelling it |

## Rules

1. **Type and start.** RFP response is a manual type (`10` rule 4). **Start process** offers it on an open opportunity that has no running RFP response, and the user starting it becomes the owner. At most one RFP response runs per opportunity (`10` rule 2), next to any proposal review. It is started while the opportunity is in any open bucket, usually New or Qualified.
2. **Key dates in the Start process dialog.** The dialog asks for the **submission deadline** (required), the **question deadline** and the **presentation date** (both optional), and for who does the independent reviews (rule 7). The submission deadline is today or later. The question deadline is today or later and not after the submission deadline. The presentation date is not before the submission deadline. Dates are shown as on the rest of the application, for example 20 Nov 2026.
3. **Due dates are counted from the key dates.** A task is due after the start of the process (as in `10`) or a number of days before or after a key date, as the table below says. A due date in the past is set to today. Added tasks are as in `08` rule 7.
4. **A key date that is not known.** Without a question deadline the process counts with a placeholder: 10 days before the submission deadline. Without a presentation date it counts with 14 days after the submission deadline. The process page marks a placeholder as "planned". When the real date is entered (rule 5), the tasks counted from it move to the real date.
5. **Changing key dates.** While the process runs, the owner can change the key dates on the process page under the same checks as rule 2. Open tasks counted from a changed date move with it, and the timeline says so in one entry per task ("Due date of ... changed from ... to ..."). A task whose due date someone changed by hand, and a task a user added, do not move. Done and skipped tasks never move.
6. **No-bid.** The task **Decide bid or no-bid** offers **No-bid: cancel the process**. It opens the cancel dialog of `08` with the reason filled in as "No-bid: " for the user to complete, and cancels the process as `08` rule 13 says. Nothing else changes: the opportunity stays where it is, and the dialog afterwards offers to close it as Lost, which is one click and still needs the closing reason of `02`.
7. **Independent review.** **Decide bid or no-bid** and **Review the response** are independent reviews (`10` rule 6): their assignee is never the owner. The Start process dialog asks for one person for both, and each can be reassigned later, never to the owner.
8. **The opportunity moving on.** When the opportunity is lost, a running RFP response is cancelled with the reason "Opportunity no longer open", because no work is left. When it is won, the process keeps running, so the steps that remain can be finished or skipped, for example the note on the outcome. Moving the opportunity between open buckets does nothing to the process, and finishing a stage does nothing to the opportunity.
9. **The Present stage is optional.** An RFP without a presentation round skips the three tasks of the stage with a reason, as in `08` rule 9. The process completes after its last stage like any other.
10. **Everything else follows `08`, `10` and `12`:** stage completion by itself, mandatory tasks and skipping with a reason, overdue and escalation after 3 days, the timeline entries, the 5,000-character limit, the process page, the map, the models area and My tasks.

## Stages and tasks

All tasks are mandatory except those of Present, which are skipped together when there is no presentation (rule 9). "After start" counts from the day the process starts.

| Stage | Task | Due | Form or mark |
|---|---|---|---|
| Qualify | Register the RFP | 1 day after start | Form: reference, where the documents are, note |
| Qualify | Check the requirements against our offer | 3 days after start | Note |
| Qualify | Decide bid or no-bid | 2 days before the question deadline | Independent review. Note. Offers No-bid (rule 6) |
| Ask questions | Collect the open questions | 4 days before the question deadline | Note |
| Ask questions | Send the questions to the customer | 1 day before the question deadline | Note |
| Ask questions | Process the answers | 5 days after the question deadline | Note |
| Reply | Plan the response and who writes what | 12 days before the submission deadline | Note |
| Reply | Write the technical and delivery part | 7 days before the submission deadline | Note |
| Reply | Estimate effort and price | 6 days before the submission deadline | Note |
| Reply | Review the response | 3 days before the submission deadline | Independent review |
| Reply | Approve the price and terms | 2 days before the submission deadline | Note |
| Reply | Submit the response | 1 day before the submission deadline | Note: how and when it was sent |
| Present | Prepare the presentation | 5 days before the presentation date | Note |
| Present | Hold the presentation | On the presentation date | Note |
| Present | Note the outcome and next steps | 3 days after the presentation date | Note |

## Data

The process of `08` and `10` gets three more fields. They are empty for the other types.

| Key | Label | Type | Required | Default | Allowed values and validation |
|---|---|---|---|---|---|
| question_deadline | Question deadline | date | No | | Rule 2. Shown as "planned" while empty (rule 4) |
| submission_deadline | Submission deadline | date | For this type | | Rule 2 |
| presentation_date | Presentation date | date | No | | Rule 2. Shown as "planned" while empty (rule 4) |

A task of a template gets a yes or no mark `moved_by_hand`, set when a user changes its due date (rule 5). **process_type** in `01-data-dictionary.md` gets the value `rfp_response`, and **process_stage** the values qualify, questions, reply and present.

## Views

- **Start process (opportunity page).** For this type the dialog also shows the three date fields and the reviewer choice (rules 1, 2 and 7).
- **Process page.** The key dates in the header, a placeholder marked "planned", and **Change dates** (rule 5). On the task **Decide bid or no-bid**, the button **No-bid: cancel the process** (rule 6).
- **Process models.** A card for this type, with its stages and tasks and their due dates as "2 days before the question deadline", drawn from the template as for the other types.
- **Processes overview and My tasks.** As in `10`, with the type shown.
- **Opportunity board and list.** A small label **RFP** on the card or row while a process of this type runs, with the next key date that has not passed, for example "RFP, due 12 Jan". It is a read-only hint to see tenders at a glance (assumption 6).

## Out of scope

Storing the RFP documents, a list of questions and answers with their own status, a scoring or compliance matrix, a library of earlier answers, several submission rounds, notifications and reminders by email, editing the template in the application, and steps that start or finish by themselves when the opportunity or a record changes.

## Assumptions to review

1. The stages are Qualify, Ask questions, Reply and Present, as you named them. The tasks and their day counts are my own placeholders, like those of the other types. **To agree.**
2. The key dates are entered in the Start process dialog, with the submission deadline required. **Agreed 13 Dec 2026.**
3. A no-bid cancels the process with a reason, and nothing happens to the opportunity. The offer to close it as Lost afterwards is mine. **Cancel with a reason agreed 13 Dec 2026; the offer to close as Lost to agree.**
4. A placeholder is 10 days before the submission deadline for the questions and 14 days after it for the presentation. **To agree.**
5. A lost opportunity cancels the running process, a won one does not. Proposal review is never cancelled by a stage change (`10` rule 3), so this is a difference on purpose: an RFP has dates that mean nothing once the deal is closed. **To agree.**
6. The RFP label on the board and the list is an addition of mine and can be dropped. **To agree.**
7. One person does both independent reviews, and is asked once in the Start dialog. **To agree.**
8. The process and the buckets are independent. Moving the opportunity never completes a step and finishing a stage never moves the opportunity. The earlier idea of mapping each bucket to a stage was left out, because the two can move back and forth differently. **Agreed 13 Dec 2026, from your remark that an RFP is always an opportunity that goes through the buckets.**
