# RFP response: a formal tender process

Status: DECIDED, 2026-12-13, in an interview with the product owner. To review before it is built; not part of version 1.0 and not yet built. It adds a fourth process type to `10-process-types.md` and follows `08-processes.md`, `10` and `12-guided-tasks.md` for everything it does not change.
Like the rest of the spec, this describes behaviour only.

## Purpose

When a customer sends a formal request for proposal (an RFP), the work is set by the customer's dates: a deadline for questions, a deadline for the reply, and often a presentation. The firm first decides together whether to bid at all, then asks its questions, writes and reviews the reply, and presents it. This process keeps those steps and their dates in one place.

An RFP is always an opportunity. The opportunity goes through the buckets as usual (New to Won or Lost, `02`) and the process runs next to it. The process never moves the opportunity, and moving the opportunity never completes a step.

```mermaid
flowchart LR
  F["Opportunity with the RFP flag<br/>(ticked when it is created,<br/>or later on an open opportunity)"] -->|"RFP details: key dates,<br/>reviewers"| P
  subgraph P["RFP response (runs next to the buckets)"]
    Q["Qualify<br/>panel decides bid or no-bid"] --> A["Ask questions<br/>(left out without a question round)"] --> R["Reply"] --> T["Present"]
  end
  Q -->|"No-bid: cancel with a reason"| X["Process cancelled,<br/>offer to close as Lost"]
  L["Opportunity lost"] -->|"cancels it"| X
```

## Terms

| Term | Meaning |
|---|---|
| RFP flag | A yes or no mark on an opportunity: this is a formal RFP. It stays after the process ends |
| RFP response | The process type of this file, type `rfp_response`, stages Qualify, Ask questions, Reply and Present |
| Key dates | The question deadline, the submission deadline and the presentation date of the RFP |
| Submission deadline | The date by which the reply must be with the customer. The only key date that is always required |
| Panel | The people who decide together whether the firm bids: at least two, the user recording the decision among them |
| Assessment | The panel's answers: why the firm takes part, whether it meets the requirements, its chance of winning, and the decision |
| No-bid | The decision not to answer the RFP. It ends the process by cancelling it |

## Rules

### The flag and the start

1. **The flag starts the process.** The New opportunity form has a checkbox **This is a formal RFP**. Ticking it shows the RFP details of rule 3. Creating the opportunity then starts an RFP response in the same action, and the user creating it is the owner of the process. If a rule of the details is not met, nothing is created.
2. **The flag on an existing opportunity.** On an open opportunity (not Won, not Lost, not archived) the flag can be ticked on the opportunity page. It shows the same RFP details, and saving sets the flag and starts the process. On a Won or a Lost opportunity the flag cannot be ticked.
3. **RFP details.** The submission deadline (required), the question deadline (required unless **This RFP has no question round** is ticked, which hides it), the presentation date (optional), **Who reviews the response** and **Who approves the price and terms** (both required, each someone other than the owner, possibly the same person). The submission deadline is **at least 14 days after today**. This is a hard rule, with no way around it; the message says so and suggests a proposal review. The question deadline is today or later and not after the submission deadline. The presentation date is not before the submission deadline. Dates have no time of day: a time belongs in the note of the task.
4. **Locked while it runs.** While an RFP response runs, the flag cannot be unticked; the checkbox says "Cancel the RFP response to remove the flag". Once the process has ended, cancelled or completed, the flag can be unticked without any other effect.
5. **Start process.** For an opportunity with the flag and no running RFP response, **Start process** lists RFP response and opens the same details. Without the flag it is not listed. At most one RFP response runs per opportunity (`10` rule 2), and it can run next to a proposal review.
6. **After a no-bid, or when the customer reissues the tender,** a new RFP response is started as in rule 5. A cancelled process is never reopened.

### Key dates and due dates

7. **Due dates are counted from the key dates.** A task is due a number of days after the start of the process, or before or after a key date, as the table below says. A due date that would be in the past is set to today. Tasks added by a user are as in `08` rule 7.
8. **Without a question round** the stage Ask questions has no tasks. It completes at once and the history shows it as not needed. The question round cannot be added later; the owner adds tasks by hand if the customer allows questions after all.
9. **The presentation tasks exist when a presentation date is set.** The three presentation tasks are added with their dates when the date is entered, at the start or later. A date that is set can be changed, not cleared; when the presentation falls away the three tasks are skipped with a reason.
10. **Changing key dates.** While the process runs, anyone can change the key dates on the process page. The dates are checked as in rule 3, except that the 14 days do not apply again, because a customer can bring a deadline closer. Open template tasks counted from a changed date move with it, and the timeline says so in one entry per task ("Due date of ... changed from ... to ..."). A task whose due date a user changed by hand, and a task a user added, do not move. Done and skipped tasks never move.
11. **Escalation.** A task counted from the submission deadline and due on or before it escalates the process one day after its due date. The other tasks keep the 3 days of `08` rule 11.

### The panel decision

12. **Decide bid or no-bid** is a task of the owner with a form, the assessment. The owner records one joint assessment for the panel. The panel is chosen from the users and the active employees, has at least two people, and always includes the user recording it. The assessment holds:
    - **Who took part in this decision.**
    - **Strategic fit.** "Why do we want to take part in this tender?" Rating: Strong, Partial or Weak. Reason, required: "Explain the strategic reasons: the customer, the market and the reference value."
    - **Requirements.** "Do we meet the requirements of the tender?" Rating: Fully met, Met with gaps or Not met. Reason, required: "Name the gaps and how we would close them."
    - **Chance of winning.** "How do we rate our chance of winning?" Rating: High, Medium or Low. Reason, required: "Explain our position against the competition, our relationship with the customer and what sets our offer apart."
    - **Our decision.** Bid or No-bid, with the required note "Summarise the reasons for the decision."
13. **A weak Bid.** When the decision is Bid while the requirements are rated Not met or the chance of winning is rated Low, a message names what is weak ("Requirements are rated Not met", "Chance of winning is rated Low") and asks "Explain why the panel decides to bid anyway". The extra reason is required. The decision is never blocked.
14. **No-bid.** Done with No-bid asks for confirmation: "This cancels the process". On confirming, the assessment is saved on the task and the process is cancelled with the reason "No-bid: " followed by the summary, as `08` rule 13 says. Afterwards the opportunity is still open, and a message offers **Close as Lost**, which opens the normal Lost dialog with its closing reason and note. Declining changes nothing.
15. **The assessment is a record.** It shows under Collected so far on the process page: the panel, the three ratings with their reasons, the decision and the note. A done task cannot be edited, as in `12`.

### Reviews, price and the registration

16. **Independent reviews.** **Review the response** and **Approve the price and terms** are independent reviews (`10` rule 6): their assignee is never the owner, and the people named in the RFP details are their assignees.
17. **Register the RFP** has a form: reference (text), where the documents are (text), estimated contract value (amount in euros, optional), the customer's decision date (optional) and a note. A filled-in estimated value is saved as the deal value of the opportunity and a filled-in decision date as its expected close date, each logged on the opportunity as any change of those fields is. A value that is not filled in changes nothing.
18. **The questions and the answers** are not recorded in the application. The tasks of the stage Ask questions are plain tasks with a note, which says where they are kept.

### The opportunity next to the process

19. **Lost cancels, Won does not.** When the opportunity is lost, a running RFP response is cancelled with the reason "Opportunity no longer open", because no work is left and its dates mean nothing. When it is won, the process keeps running, so the owner finishes or skips what remains, for example the note on the outcome. Moving the opportunity between open buckets does nothing to the process, and finishing a stage does nothing to the opportunity.
20. **The label and the filter.** An opportunity with the flag shows a small label **RFP** on its board card and its list row, followed by the next key date that has not passed while the process runs, for example "RFP, due 12 Jan". The board and the list get a filter **All, RFP only, No RFP**, remembered like the other filters (`03`).
21. **A second round** (a best and final offer) is rare: the owner adds a task with Add task.
22. **Everything else follows `08`, `10` and `12`:** stage completion by itself, mandatory tasks and skipping with a reason, overdue, the timeline entries, the 5,000-character limit, the process page, the map, the models area and My tasks.

## Stages and tasks

All tasks are mandatory and start with the owner as assignee, except the two independent reviews. "After start" counts from the day the process starts.

| Stage | Task | Due | Form or mark |
|---|---|---|---|
| Qualify | Register the RFP | 1 day after start | Form of rule 17 |
| Qualify | Check the requirements against our offer | 3 days after start | Note |
| Qualify | Decide bid or no-bid | The earlier of 5 days after start and 2 days before the question deadline | Form of rule 12 |
| Ask questions | Collect the open questions | 4 days before the question deadline | Note |
| Ask questions | Send the questions to the customer | 1 day before the question deadline | Note |
| Ask questions | Process the answers | 5 days after the question deadline | Note |
| Reply | Plan the response and who writes what | 12 days before the submission deadline | Note |
| Reply | Write the technical and delivery approach | 8 days before the submission deadline | Note |
| Reply | Write the team, CVs and references | 8 days before the submission deadline | Note |
| Reply | Write the price and commercial terms | 7 days before the submission deadline | Note |
| Reply | Write the legal, security and compliance answers | 6 days before the submission deadline | Note |
| Reply | Write the management summary | 5 days before the submission deadline | Note |
| Reply | Review the response | 3 days before the submission deadline | Independent review |
| Reply | Approve the price and terms | 2 days before the submission deadline | Independent review |
| Reply | Submit the response | 1 day before the submission deadline | Note: how and when it was sent, with the time |
| Present | Follow up with the customer on the evaluation | 10 days after the submission deadline | Note |
| Present | Prepare the presentation (added when a presentation date is set) | 5 days before the presentation date | Note |
| Present | Hold the presentation (added with it) | On the presentation date | Note |
| Present | Note the outcome and next steps (added with it) | 3 days after the presentation date | Note |

## Data

The opportunity gets one field and the process gets four.

| Key | Label | Type | Required | Default | Allowed values and validation |
|---|---|---|---|---|---|
| rfp | RFP | yes or no | No | no | Rules 1 to 4. On the opportunity |
| question_round | Question round | yes or no | For this type | yes | Rule 3. No means the stage Ask questions has no tasks. On the process |
| question_deadline | Question deadline | date | When there is a question round | | Rule 3. On the process |
| submission_deadline | Submission deadline | date | For this type | | Rule 3. On the process |
| presentation_date | Presentation date | date | No | | Rules 3 and 9. On the process |

A task gets a yes or no mark **moved_by_hand**, set when a user changes its due date (rule 10). A task of a template can name a number of days after which it escalates (rule 11). The assessment, the panel, and the registration answers are the answers of their tasks (`12`). **process_type** in `01-data-dictionary.md` gets the value `rfp_response`, and **process_stage** the values qualify, questions, reply and present.

## Views

- **New opportunity form.** The checkbox and, when it is ticked, the RFP details (rules 1 and 3).
- **Opportunity page.** The checkbox with its details dialog (rules 2 and 4), the Processes card, and **Start process** (rule 5).
- **Opportunity board and list.** The RFP label and the filter (rule 20).
- **Process page.** The key dates in the header, **Change dates** (rule 10), the assessment form on its task and the assessment under Collected so far (rules 12 to 15).
- **Process models.** A card for this type, drawn from the template as for the other types, with the due dates as "2 days before the question deadline".
- **Processes overview and My tasks.** As in `10`, with the type shown.

## Decisions and options rejected

| Decision | Chosen | Rejected, and why |
|---|---|---|
| Who runs it | The seller who owns the opportunity | A separate bid manager: not how the firm works, and the owner can be changed as in `08` |
| Who decides bid or no-bid | A panel of at least two, one joint assessment recorded by the owner | The seller alone, no second view. Individual answers per panel member: they need a login the application does not have |
| Who can be on the panel | Users and employees | Employees only: other sellers are users, not employees |
| Answers | A three-level rating with a required reason | A score from 1 to 5: false precision. Free text only: nothing to count or filter |
| A weak Bid | A warning with a required extra reason | Blocking: a firm can have good reasons to bid on a long shot. No message: the ratings would be decoration |
| Start | The RFP flag, ticking it starts the process | Manual Start process only, or a flag with no process: two steps that can disagree |
| Flag and process | Locked while the process runs | Unticking cancelling the process: an accidental click would end a tender |
| Deadline too close | Refused under 14 days, with no override | Warning only, or a second person agreeing: the product owner wants the rule hard |
| Missing dates | No question round leaves the stage out. The presentation tasks appear with the date | Placeholder dates: a process that looks overdue for something nobody scheduled |
| Time of day | Dates only, the time in the note | A time for the submission deadline: the first time field in the application for a small gain |
| After the submission | A follow-up task, then the presentation tasks | Ending at the submission: the presentation would fall outside the process |
| Questions and answers | Plain tasks with a note | A list of questions with a status: a feature of its own |
| Price approval | Someone other than the owner | The owner alone: one person commits the firm to a price |
| Escalation | After 1 day for the tasks counted from the submission deadline | 3 days for everything: too slow for a fixed deadline |
| No-bid | One action: confirm, save the assessment, cancel, offer to close as Lost | Two steps: the assessment could be saved without the process being cancelled. Closing as Lost automatically: an accidental no-bid would close the deal |
| Reconsidered no-bid | A new process | Reopening a cancelled process: breaks the rule that cancelling is final |
| Lost and Won | Lost cancels, Won leaves it running | Skipping open tasks when won: hides work nobody did. Cancelling on Won: a cancelled process after a win looks like a failure |
| Both processes | An RFP response and a proposal review can run together | Hiding proposal review: one more rule for a rare overlap |
| Buckets as stages | The process and the buckets are independent | Making the opportunity itself a process: the buckets move back and forth, the stages of a process do not |

## Out of scope

Storing the RFP documents, a list of questions and answers with their own status, a scoring or compliance matrix, a library of earlier answers, several submission rounds as stages, notifications and reminders by email, editing the template in the application, reports such as the win rate of tenders, and steps that start or finish by themselves when the opportunity or a record changes.

## Deferred

- Individual answers of each panel member instead of one joint assessment. This needs the others to be users who act in the application.
- A time of day for the submission deadline, and a deadline given in another time zone.
- A list of the questions to the customer and the answers, with a status.
- Reports on tenders: how many were bid on, won and lost, and why.
- A second round (best and final offer) as a template task or a stage, when it turns out to be common.
- Steps that finish by themselves when the underlying work is done elsewhere, with the durable workflow engine of `docs/07-process-engine.md`.
