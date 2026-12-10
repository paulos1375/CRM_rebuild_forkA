# Processes: project start, process overviews and my tasks

Status: AGREED, 2026-12-08, with all assumptions reviewed. Tasks are guided by forms and widgets, and the process page is built around the step, see `12-guided-tasks.md` (AGREED, 2026-12-09). Rules 16 to 20 on staffing are replaced by `11-projects.md` (AGREED, 2026-12-09), where role needs belong to a project. Not part of version 1.0 and not yet built. `00`, `01` and `03` point to this file, which keeps the rules.
Like the rest of the spec, this describes behaviour only. How the steps and timers are run is a technical choice, recorded in `docs/`.

Process types and the shared views are described in `10-process-types.md`. This file describes the first type, project start, and the rules every process follows.

## Purpose

When an opportunity is won, the work is not over: the project has to be started and the firm has to get into delivery mode. This adds a **process**, called project start, that starts automatically on every win, a place to see **all running and completed processes**, and a **My tasks** list. When the company is a new customer, the process also contains the tasks to onboard it. It is the first process in the application, so the same concepts can carry later processes.

## Idea in one picture

A fixed backbone of three stages that everyone understands and can report on: Kickoff (the win communication), Scheduling (assigning people to the agreed dates) and Start (contract, kickoff meeting and handover to delivery). Inside each stage, tasks: some are mandatory from a template, others are added by the seller. A few simple rules decide when a stage can be completed.

```mermaid
stateDiagram-v2
    direction LR
    [*] --> Kickoff: opportunity won
    Kickoff --> Scheduling: stage completed
    Scheduling --> Start: stage completed
    Start --> Completed: stage completed
    Kickoff --> Cancelled: cancelled
    Scheduling --> Cancelled: cancelled
    Start --> Cancelled: cancelled
    Completed --> [*]
    Cancelled --> [*]
```

## Terms

| Term | Meaning |
|---|---|
| Process | One running or finished project start of one won opportunity |
| New customer | A company that wins its first opportunity, which is the moment it changes from Prospect to Customer. Its process also contains the customer onboarding tasks |
| Template | The agreed list of stages and mandatory tasks a new process starts with. Versioned |
| Process stage | Kickoff, Scheduling or Start. A process is in exactly one of them until it ends |
| Delivery period | The start and end date of the work. It belongs to the project, which takes the opportunity's estimated project start and end dates at the win, see `11` |
| Employee | A person who delivers the work. Not the same as a user: sellers are users, employees are the firm's delivery people |
| Role need | Something the project needs staffed: one or more required skills (and optionally technologies) with a share of an FTE for the whole delivery period. One employee fills it. Belongs to a project, see `11` |
| FTE | Full-time equivalent. 1.0 is a full working week. Shares go in steps of 0.2 |

## Rules

1. **Start.** Moving an opportunity to Won starts a process, from whichever stage it came, and whether the move is made by drag, by the stage menu or by a dialog. The process starts with the current template version. Its owner is the opportunity's owner, and it starts in Kickoff.
2. **New customers.** The tasks marked "New customer" in the template are added only when the company has no other project start that is running or completed. Processes of other types, such as a proposal review or a lost deal follow-up, do not count, because they do not onboard anyone. For an existing client they are left out, because it needs no onboarding. A cancelled process does not count, so winning again after a reopen gives the same tasks again.
3. **Tasks from the template.** All tasks of all stages that apply are created at the start, so the plan is visible at once. Due dates are the date of the win plus the number of calendar days in the template.
4. **Assignee.** A task is assigned to the process owner unless the seller picks another user. The owner of a running process can be changed by any user, and open tasks keep their assignees.
5. **Completing a stage** happens by itself. When the last open mandatory task of the current stage is done or skipped, the stage completes in the same action and the next stage becomes current. If the mandatory tasks of that next stage are all done already (rule 8), it completes too, and completing the last stage completes the process. Stages are completed in order, and a completed stage is not reopened. The process page offers a "Complete stage" button only in the rare case that a stage is ready but did not advance, for example after a failed save.
6. **Finishing.** Completing the last stage, Start, completes the process. A completed process is read-only.
7. **Adding tasks.** While the process runs, any user can add a task to the current or a later stage. Added tasks are never mandatory.
8. **Doing tasks.** A task is done by marking it complete, with an optional note of at most 5,000 characters. A guided task opens a form or a widget first and completes from inside it, see `12`. A completed task cannot be changed. Tasks of later stages can be completed early.
9. **Skipping.** An optional task can be skipped. A mandatory task can be skipped only with a reason of at most 5,000 characters, which is kept as a timeline entry. This keeps exceptions possible and visible.
10. **Overdue** means open with a due date before today in Amsterdam time. Overdue is shown, never blocked.
11. **Escalation.** When a mandatory task is more than 3 days overdue, the process is marked Escalated and one timeline entry is written, once per task. Escalation is shown in the overviews and on the process. Without notifications in the application, it is a visible flag, not a message.
12. **Leaving Won.** Reopening a Won opportunity, or moving it to Lost, asks for confirmation when a process is running or the project has role needs, and then cancels its running process with the reason "Opportunity no longer won" and suspends its project (`11`). Winning it again starts a new process. A completed process is kept, and nothing is cancelled when the process is already completed.
13. **Cancelling.** A user can cancel a running process with a reason of at most 5,000 characters. A cancelled process is read-only.
14. **Archiving** the opportunity or the company does not change a process. A running process stays visible in the overviews until it ends.
15. **Timeline.** Starting, completing a stage, completing, cancelling, escalating, skipping a mandatory task, adding a task, reassigning a task, changing a due date, and changing the owner of the process each write an entry on the opportunity timeline. Completing an ordinary task writes an entry too, so the opportunity page tells the whole story.

16. **Delivery period.** The delivery period belongs to the project that the win creates, and is shown and edited in the Scheduling panel of the process, see `11` rules 2 and 6. The task "Confirm the agreed delivery dates" can be completed only when both dates are set.
17. **Roles needed.** Role needs belong to the project and are added in the Scheduling panel or on the project page, see `11` rule 7. The task "Define the roles needed" can be completed when the delivery period is set and the project has at least one role need.
18. **Picking employees.** For each role need the user picks one active employee from the matching ones, see `11` rule 8 and `09`. The task "Pick employees for the roles" can be completed when every role need has an employee. Role needs and employees can be changed while the project is active, also after Scheduling.
19. **Load and warnings.** The load of an employee and the over-allocation warning are described in `11` rule 9. A warning is shown and never blocks.
20. **Releasing.** When the opportunity leaves Won, the project is cancelled and its role needs stop counting, see `11` rule 3.
21. **Win communication.** The two win communication tasks offer a prefilled message, see "Win communication messages".

## Provisional template, version 1

Days count from the day of the win. "New customer" tasks are added only for a new customer (rule 2). Refine with the people who do the work.

| Stage | Task | Mandatory | Applies to | Due after |
|---|---|---|---|---|
| Kickoff | Announce the win internally | Yes | Every win | 1 day |
| Kickoff | Communicate the win to the customer | Yes | Every win | 2 days |
| Kickoff | Register the customer for invoicing | Yes | New customer | 5 days |
| Scheduling | Confirm the agreed delivery dates | Yes | Every win | 5 days |
| Scheduling | Define the roles needed | Yes | Every win | 6 days |
| Scheduling | Pick employees for the roles | Yes | Every win | 7 days |
| Start | Prepare the contract and project set-up | Yes | Every win | 10 days |
| Start | Hold the kickoff meeting with the customer | Yes | Every win | 14 days |
| Start | Hand over to the delivery lead | Yes | Every win | 15 days |

## Win communication messages

The two tasks in Kickoff that announce the win help the user with a message. The application does not send anything.

- The task offers **Prepare message**. A dialog shows the text for that task, prefilled and editable, with a **Copy** button.
- **Fields filled in:** company, opportunity name, deal value when set, the owner, the linked contacts with their roles, and the expected close date. A field with no value is left out together with its sentence, never shown as a gap.
- **External message:** it also lists the email addresses of the linked decision makers, to copy.
- Completing the task keeps the final text as the task's note, which is limited to 5,000 characters, so there is a record of what was communicated.
- The wording is fixed in this version. A first version of both:

| Message | Subject | Text |
|---|---|---|
| Internal | We won {opportunity} at {company} | Good news: {company} has chosen us for {opportunity}{ with a value of deal value}. {owner} led the deal. Contacts at the customer: {contacts}. Scheduling and kickoff are next. |
| External | Thank you, {company} | Thank you for choosing us for {opportunity}. We are looking forward to working with you. Next, we will agree the dates and the team with you, and plan the kickoff. |

## Data

**Process**

| Key | Label | Type | Required | Default | Allowed values and validation |
|---|---|---|---|---|---|
| opportunity | Opportunity | opportunity | Always | | One running process per opportunity |
| new_customer | New customer | yes or no | System | | Whether the new customer tasks were added, decided at the start |
| status | Status | choice | System | running | running, completed, cancelled |
| stage | Stage | choice | System | kickoff | kickoff, scheduling, start |
| owner | Owner | user | Always | The opportunity's owner | |
| template_version | Template version | number | System | | The version it started with |
| type | Type | choice | Always | | process_type, see `10`. All the stage values of this file apply to project start |
| started_at | Started | date and time | System | | |
| ended_at | Ended | date and time | System | | Set on completed or cancelled |
| cancel_reason | Cancel reason | text | When cancelled | | At most 5,000 characters |

**Task**

| Key | Label | Type | Required | Default | Allowed values and validation |
|---|---|---|---|---|---|
| process | Process | process | Always | | |
| stage | Stage | choice | Always | | kickoff, scheduling, start |
| title | Title | text | Always | | At most 200 characters |
| description | Description | text | No | | At most 5,000 characters |
| mandatory | Mandatory | yes or no | System | | Yes only for template tasks |
| assignee | Assignee | user | Always | The process owner | |
| due_date | Due date | date | Always | | |
| status | Status | choice | System | open | open, done, skipped |
| closing_note | Note or reason | text | When skipped (mandatory task) | | At most 5,000 characters |
| closed_at, closed_by | Closed at, by | | System | | |

**Employee** (maintained in a list in Settings, like propositions)

| Key | Label | Type | Required | Default | Allowed values and validation |
|---|---|---|---|---|---|
| name | Name | text | Always | | At most 200 characters |
| active | Active | yes or no | System | yes | An inactive employee keeps their history and cannot be picked |
| picture | Picture | image | No | none | See `14`. A thumbnail shown with the name |

**Role need**

| Key | Label | Type | Required | Default | Allowed values and validation |
|---|---|---|---|---|---|
| project | Project | project | Always | | An active project, see `11` |
| fte | FTE share | number | Always | 1.0 | 0.2, 0.4, 0.6, 0.8 or 1.0 |
| required_items | Required skills and technologies | items with a minimum level | At least one skill | | Each with a minimum level from 1 to 4. All skills and one technology must match, see `09` |
| employee | Employee | employee | Before the pick task is completed | | An active employee who meets the required skills and technologies |

New timeline entry types: `delivery_dates_set`, `staffing_changed`, `process_started`, `process_stage_completed`, `process_completed`, `process_cancelled`, `process_escalated`, `task_added`, `task_done`, `task_skipped`, `task_reassigned`, `task_due_date_changed`, `process_owner_changed`.

## Views

**Navigation.** Two new main areas: **Processes** and **My tasks**. Employees are a main area of their own (see `09`). My tasks shows a count of its overdue tasks when there are any.

**Processes overview.**
- A table with tabs **Running**, **Completed** and **Cancelled**, opened on Running with "My processes" active.
- Columns: Opportunity (with the company logo and name), Current stage with its open tasks (a count and the titles of the first two, for example "Scheduling, 2 open: Define the roles needed, Pick employees"), Progress (mandatory tasks done or skipped, out of all mandatory tasks), Next due date, Owner, Started, and flags Overdue and Escalated. Completed and Cancelled show the end date, and the stage where the process ended, instead of the open tasks and the next due date.
- Filters: owner, process stage, overdue, escalated. Sortable columns, 25 rows per page, as in the other lists.
- Default order on Running: escalated first, then overdue, then by the date of the next due task. Completed and Cancelled: most recently ended first.
- A summary line above the table: running, overdue, escalated, completed this quarter.
- Empty states follow the existing rules, for example "No running processes. A process starts when an opportunity is won."

**Process page.**
- Header: opportunity, company with logo, owner, status, started date.
- The stages of the type with their tasks, the current stage and the progress of each, as the column of `12`. The process map of `10` shows the same stages as a diagram.
- The layout is described in `12`: a column of all steps with their status, and a focus area for the selected task. In short, the tasks, each with assignee, due date, mandatory marker and status. Actions: complete, skip, reassign, change the due date, add a task, complete the stage, cancel the process.
- The process's own timeline, and a link to the opportunity.
- **History.** A section that tells how the process ran, for a running, a completed and a cancelled process alike:
  - **Per stage:** when it started (the start of the process, or the completion of the previous stage), when it was completed, and how long it took. The current stage shows how long it has been running.
  - **Per task:** the planned due date next to the actual date it was done or skipped, shown as on time or late by a number of days, who did it, and its note. A skipped task shows its reason.
  - **Between them, in time order:** reassignments, due date changes, owner changes, added tasks, escalations, and cancellation with its reason.
  - Everything in it comes from the entries on the timeline and the done date and person of each task. Nothing is typed in separately.
- **In Scheduling,** a panel with the delivery period and the role needs of the project (the same data as on the project page, see `11`): required skills and technologies, FTE share, the picked employee, and any warning. **Add role** adds a line. **Pick** on a line lists the matching employees, each with the FTE already booked in the delivery period, so the user sees who has room. A line without an employee shows "Not filled" in the warning colour.
- A completed or cancelled process shows everything read-only.

**Employees.** A main area with a list of employees, their skills and the FTE booked today. A user adds, edits and deactivates employees. An employee page lists the projects they work on, see `11`.

**Opportunity page.** A Processes card lists its processes, see `10`. For a Won opportunity it shows the project start: stage, progress, flags and a link to the process page. The company page lists the processes of its opportunities.

**My tasks.**
- Open tasks of running processes assigned to the current user, grouped as Overdue, Due today, This week, Later, with the opportunity and company (with logo) on each line.
- A task can be completed or skipped from the list. A filter switches to another user. A completed-recently section shows the last 14 days.
- Next actions on opportunities stay where they are; they are not part of My tasks.

## Out of scope for this feature

Editing the template or the message wording in the application, more than one kind of process, notifications and sending emails, approval steps, data capture inside a task beyond the forms and widgets of `12-guided-tasks.md`, roles and permissions, reports on process duration, and attachments. For staffing: per-role dates (every role need uses the whole delivery period), splitting one role need over several employees, skills beyond those in `09-employee-skills.md`, rates and costs, timesheets, absence and public holidays, a planning calendar across projects, requests and approvals, and forecasting demand by probability.

## Assumptions to review

1. The process is generic in its naming, but only project start exists. **Agreed 8 Dec 2026.**
2. Every win starts a process, including an existing client's. Only the new customer tasks differ. **Agreed 8 Dec 2026.**
3. A company counts as new when it has no other running or completed project start, rather than when it is still a Prospect. Otherwise winning again after a reopen would lose the new customer tasks. The catch: companies that are Customers today have no process yet, so their next win would add the new customer tasks too, unless they are marked beforehand. **Agreed 8 Dec 2026.**
4. Calendar days, not working days. **Agreed 8 Dec 2026.**
5. Escalation after 3 days overdue, as a flag only, because there are no notifications and no manager role. **Agreed 8 Dec 2026.**
6. A mandatory task can be skipped with a reason, instead of never. **Agreed 8 Dec 2026.**
7. Leaving Won cancels the running process, and winning again starts a new one. **Agreed 8 Dec 2026.**
8. A completed stage is not reopened, and a completed process is not reopened. **Agreed 8 Dec 2026.**
9. The template is fixed in this version and has no editor. **Agreed 8 Dec 2026.**
10. My tasks contains process tasks only, not next actions. **Agreed 8 Dec 2026.**
11. The two win communication tasks are mandatory and apply to every win, with 1 and 2 days. The internal one is meant for the delivery and management teams, the external one for the customer's decision maker. **Agreed 8 Dec 2026.**
12. The communication itself happens outside the application, because emails and notifications are out of scope. The task is the reminder and the record that it was done, with the note as the place for what was said and to whom. **Agreed 8 Dec 2026.**
13. Scheduling is a stage of its own, between Kickoff and Start. Setup and Handover were merged into Start to keep the example simple. Planning the kickoff meeting, confirming contacts, introducing the account manager, the security check and the satisfaction check were dropped, and confirming the schedule with the customer is part of the kickoff meeting. **Agreed 8 Dec 2026.**
14. The delivery period and the role needs belong to the project, see `11`. **Replaced 9 Dec 2026.**
15. Employees are a separate list from users, because the people who deliver are not necessarily CRM users. An employee is not linked to a user in this version. **Agreed 8 Dec 2026.**
16. A role need always covers the whole delivery period and is filled by one employee. Needing someone for part of the period, or sharing a role between two people, is not possible yet. **Agreed 8 Dec 2026.**
17. Capacity is 1.0 FTE for everyone, all year. Absence and holidays are not modelled, so an employee on leave shows as free. **Agreed 8 Dec 2026.**
18. Over-allocation is a warning only. Two sellers can book the same person for the same period, and the warning then shows on both. **Agreed 8 Dec 2026.**
19. Booked FTE in the pick list counts overlapping role needs of other processes in full, even when the overlap is only a day. It is a simple, cautious figure. **Agreed 8 Dec 2026.**
20. Staffing may start from Proposal onward, before the win. **Agreed 8 Dec 2026, replaced 9 Dec 2026:** staffing starts with the project, after the win, see `11`.
21. The message wording is mine, the two texts are examples to replace. **Agreed 8 Dec 2026.**
22. Only a prefilled text and a copy button are offered, no mailto link or sending, because notifications are out of scope. **Agreed 8 Dec 2026.**
23. The rest of the task list above is still a placeholder for the real steps. **Agreed 8 Dec 2026.**
24. Everybody sees and may change every process, task, assignment and employee, as everywhere else in the application. Restricting changes to the owner, or to certain roles, belongs with real login and permissions, which are deferred in `07`.
