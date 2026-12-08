# Processes: project start, process overviews and my tasks

Status: DRAFT, 2026-12-07. Not part of version 1.0 and not yet agreed. When agreed, the parts below are folded into `00`, `01` and `03`, and this file keeps the rules. Review the assumptions at the end first.
Like the rest of the spec, this describes behaviour only. How the steps and timers are run is a technical choice, recorded in `docs/`.

## Purpose

When an opportunity is won, the work is not over: the project has to be started and the firm has to get into delivery mode. This adds a **process**, called project start, that starts automatically on every win, a place to see **all running and completed processes**, and a **My tasks** list. When the company is a new customer, the process also contains the tasks to onboard it. It is the first process in the application, so the same concepts can carry later processes.

## Idea in one picture

A fixed backbone of four stages that everyone understands and can report on: Kickoff (including the win communication), Scheduling (assigning people to the agreed dates), Setup and Handover. Inside each stage, tasks: some are mandatory from a template, others are added by the seller. A few simple rules decide when a stage can be completed.

```mermaid
stateDiagram-v2
    direction LR
    [*] --> Kickoff: opportunity won
    Kickoff --> Scheduling: stage completed
    Scheduling --> Setup: stage completed
    Setup --> Handover: stage completed
    Handover --> Completed: stage completed
    Kickoff --> Cancelled: cancelled
    Scheduling --> Cancelled: cancelled
    Setup --> Cancelled: cancelled
    Handover --> Cancelled: cancelled
    Completed --> [*]
    Cancelled --> [*]
```

## Terms

| Term | Meaning |
|---|---|
| Process | One running or finished project start of one won opportunity |
| New customer | A company that wins its first opportunity, which is the moment it changes from Prospect to Customer. Its process also contains the customer onboarding tasks |
| Template | The agreed list of stages and mandatory tasks a new process starts with. Versioned |
| Process stage | Kickoff, Scheduling, Setup or Handover. A process is in exactly one of them until it ends |
| Delivery period | The agreed start and end date of the work for the customer, entered on the process |
| Resource | A person who delivers the work, such as a developer or an architect. Not the same as a user: sellers are users, resources are the firm's delivery people |
| Profile | The kind of work a resource does, such as developer, architect, project manager. Chosen from a list |
| Assignment | A resource assigned to a process for a period, with a number of days per week |
| Load | The days per week a resource is assigned, compared with their capacity |
| Task | One thing to do in a process, with an assignee and a due date |
| Mandatory task | A task from the template that must be done, or skipped with a reason, before its stage can be completed |
| Escalated | A process with a mandatory task that is more than 3 days overdue |

## Rules

1. **Start.** Moving an opportunity to Won starts a process, from whichever stage it came, and whether the move is made by drag, by the stage menu or by a dialog. The process starts with the current template version. Its owner is the opportunity's owner, and it starts in Kickoff.
2. **New customers.** The tasks marked "New customer" in the template are added only when the company has no other process that is running or completed. For an existing client they are left out, because it needs no onboarding. A cancelled process does not count, so winning again after a reopen gives the same tasks again.
3. **Tasks from the template.** All tasks of all stages that apply are created at the start, so the plan is visible at once. Due dates are the date of the win plus the number of calendar days in the template.
4. **Assignee.** A task is assigned to the process owner unless the seller picks another user.
5. **Completing a stage** is a deliberate action ("Complete stage") on the current stage. It is allowed when no mandatory task of that stage is open. Stages are completed in order, and a completed stage is not reopened.
6. **Finishing.** Completing Handover completes the process. A completed process is read-only.
7. **Adding tasks.** While the process runs, any user can add a task to the current or a later stage. Added tasks are never mandatory.
8. **Doing tasks.** A task is done by marking it complete, with an optional note of at most 5,000 characters. A completed task cannot be changed. Tasks of later stages can be completed early.
9. **Skipping.** An optional task can be skipped. A mandatory task can be skipped only with a reason of at most 5,000 characters, which is kept as a timeline entry. This keeps exceptions possible and visible.
10. **Overdue** means open with a due date before today in Amsterdam time. Overdue is shown, never blocked.
11. **Escalation.** When a mandatory task is more than 3 days overdue, the process is marked Escalated and one timeline entry is written, once per task. Escalation is shown in the overviews and on the process. Without notifications in the application, it is a visible flag, not a message.
12. **Leaving Won.** Reopening a Won opportunity, or moving it to Lost, cancels its running process with the reason "Opportunity no longer won". Winning it again starts a new process. A completed process is kept, and nothing is cancelled when the process is already completed.
13. **Cancelling.** A user can cancel a running process with a reason of at most 5,000 characters. A cancelled process is read-only.
14. **Archiving** the opportunity or the company does not change a process. A running process stays visible in the overviews until it ends.
15. **Timeline.** Starting, completing a stage, completing, cancelling, escalating, skipping a mandatory task, and adding a task each write an entry on the opportunity timeline. Completing an ordinary task writes an entry too, so the opportunity page tells the whole story.

16. **Delivery period.** The delivery start and end are entered on the process in Scheduling. The task "Confirm the agreed delivery dates" can be completed only when both are set. Changing them later logs an entry.
17. **Assigning.** The task "Assign resources to the dates" can be completed only when the delivery period is set and at least one resource is assigned. Assignments can be added, changed and removed while the process runs, also after Scheduling.
18. **Load and warnings.** A resource's load in a week is the sum of the days per week of all its assignments that cover that week, in running and completed processes. When the load is above the capacity, the assignment shows an over-allocation warning, and so does the resource in the overview. A warning is shown and never blocks, in line with the core principle. An assignment outside the delivery period also shows a warning.
19. **Releasing.** When a process is cancelled, its assignments are released and stop counting for the load. A completed process keeps its assignments as history.
20. **Resources.** Resources are maintained by every user in a list, like propositions. A resource with assignments can be made inactive and not deleted.
21. **Win communication.** The two win communication tasks offer a prefilled message, see "Win communication messages".

## Provisional template, version 1

Days count from the day of the win. "New customer" tasks are added only for a new customer (rule 2). Refine with the people who do the work.

| Stage | Task | Mandatory | Applies to | Due after |
|---|---|---|---|---|
| Kickoff | Announce the win internally | Yes | Every win | 1 day |
| Kickoff | Communicate the win to the customer | Yes | Every win | 2 days |
| Kickoff | Plan the kickoff meeting | Yes | Every win | 5 days |
| Kickoff | Confirm contacts and their roles | Yes | Every win | 5 days |
| Kickoff | Introduce the account manager and the escalation path | Yes | New customer | 5 days |
| Scheduling | Confirm the agreed delivery dates | Yes | Every win | 5 days |
| Scheduling | Assign resources to the dates | Yes | Every win | 7 days |
| Scheduling | Confirm the schedule with the customer | Yes | Every win | 8 days |
| Setup | Prepare contract and project set-up | Yes | Every win | 10 days |
| Setup | Register the customer for invoicing and master data | Yes | New customer | 10 days |
| Setup | Security and compliance check | No | Every win | 14 days |
| Handover | Hand over to the delivery lead | Yes | Every win | 20 days |
| Handover | Customer satisfaction check | No | Every win | 30 days |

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
| stage | Stage | choice | System | kickoff | kickoff, scheduling, setup, handover |
| owner | Owner | user | Always | The opportunity's owner | |
| template_version | Template version | number | System | | The version it started with |
| delivery_start | Delivery start | date | Before Scheduling is completed | | Not after the delivery end |
| delivery_end | Delivery end | date | Before Scheduling is completed | | Not before the delivery start |
| started_at | Started | date and time | System | | |
| ended_at | Ended | date and time | System | | Set on completed or cancelled |
| cancel_reason | Cancel reason | text | When cancelled | | At most 5,000 characters |

**Task**

| Key | Label | Type | Required | Default | Allowed values and validation |
|---|---|---|---|---|---|
| process | Process | process | Always | | |
| stage | Stage | choice | Always | | kickoff, scheduling, setup, handover |
| title | Title | text | Always | | At most 200 characters |
| description | Description | text | No | | At most 5,000 characters |
| mandatory | Mandatory | yes or no | System | | Yes only for template tasks |
| assignee | Assignee | user | Always | The process owner | |
| due_date | Due date | date | Always | | |
| status | Status | choice | System | open | open, done, skipped |
| closing_note | Note or reason | text | When skipped (mandatory task) | | At most 5,000 characters |
| closed_at, closed_by | Closed at, by | | System | | |

**Resource** (maintained in a list, like propositions)

| Key | Label | Type | Required | Default | Allowed values and validation |
|---|---|---|---|---|---|
| name | Name | text | Always | | At most 200 characters |
| profile | Profile | choice | Always | | resource_profile |
| capacity | Capacity | number | Always | 5 | Days per week, from 0.5 to 5, in steps of 0.5 |
| active | Active | yes or no | System | yes | An inactive resource keeps its history and cannot be assigned |

**Assignment**

| Key | Label | Type | Required | Default | Allowed values and validation |
|---|---|---|---|---|---|
| process | Process | process | Always | | |
| resource | Resource | resource | Always | | An active resource |
| role | Role on this project | text | No | The resource's profile | At most 200 characters |
| start_date, end_date | From, until | date | Always | The delivery period | End not before start |
| days_per_week | Days per week | number | Always | 5 | From 0.5 to 5, in steps of 0.5 |
| note | Note | text | No | | At most 5,000 characters |

### resource_profile (provisional)

developer, architect, project_manager, designer, tester, consultant

New timeline entry types: `delivery_dates_set`, `resource_assigned`, `resource_released`, `process_started`, `process_stage_completed`, `process_completed`, `process_cancelled`, `process_escalated`, `task_added`, `task_done`, `task_skipped`.

## Views

**Navigation.** Three new main areas: **Processes**, **My tasks** and **Resources**. My tasks shows a count of its overdue tasks when there are any.

**Processes overview.**
- A table with tabs **Running**, **Completed** and **Cancelled**, opened on Running with "My processes" active.
- Columns: Opportunity (with the company logo and name), Process stage, Progress (mandatory tasks done of total), Next due task and its date, Owner, Started, and flags Overdue and Escalated. Completed and Cancelled show the end date instead of the next due task.
- Filters: owner, process stage, overdue, escalated. Sortable columns, 25 rows per page, as in the other lists.
- Default order on Running: escalated first, then overdue, then by the date of the next due task. Completed and Cancelled: most recently ended first.
- A summary line above the table: running, overdue, escalated, completed this quarter.
- Empty states follow the existing rules, for example "No running processes. A process starts when an opportunity is won."

**Process page.**
- Header: opportunity, company with logo, owner, status, started date.
- The four stages as a stepper, showing the current stage and the progress of each.
- Tasks grouped by stage, each with assignee, due date, mandatory marker and status. Actions: complete, skip, reassign, change the due date, add a task, complete the stage, cancel the process.
- The process's own timeline, and a link to the opportunity.
- **In Scheduling,** a panel with the delivery period and the assignments: resource, profile, role, from, until, days per week, and any warning. **Add assignment** opens a dialog with the active resources for the chosen dates, each with its free days per week in that period, sorted with the matching profile first.
- A completed or cancelled process shows everything read-only.

**Resources overview.**
- A list of active resources with name, profile, capacity, and the load for each of the next 12 weeks as a coloured strip: free, partly booked, full, over-allocated. Over-allocated uses the warning colour, in line with the design brief.
- A resource page lists its assignments, each with the company, opportunity, dates and days per week, and links to the process.
- Filters: profile, and "free for at least N days per week between two dates". Resources are added, edited and made inactive here.

**Opportunity page.** A Won opportunity shows a process card: stage, progress, flags and a link to the process page. The company page lists the processes of its opportunities.

**My tasks.**
- Open tasks of running processes assigned to the current user, grouped as Overdue, Due today, This week, Later, with the opportunity and company (with logo) on each line.
- A task can be completed or skipped from the list. A filter switches to another user. A completed-recently section shows the last 14 days.
- Next actions on opportunities stay where they are; they are not part of My tasks.

## Out of scope for this feature

Editing the template or the message wording in the application, more than one kind of process, notifications and sending emails, approval steps, data capture inside a task beyond what is described, roles and permissions, reports on process duration, and attachments. For resources: skills matching beyond the profile, rates and costs, timesheets, absence and public holidays, requests and approvals for resources, and forecasting demand.

## Assumptions to review

1. The process is generic in its naming, but only project start exists.
2. Every win starts a process, including an existing client's. Only the new customer tasks differ.
3. A company counts as new when it has no other running or completed process, rather than when it is still a Prospect. Otherwise winning again after a reopen would lose the new customer tasks. The catch: companies that are Customers today have no process yet, so their next win would add the new customer tasks too, unless they are marked beforehand.
4. Calendar days, not working days.
5. Escalation after 3 days overdue, as a flag only, because there are no notifications and no manager role.
6. A mandatory task can be skipped with a reason, instead of never.
7. Leaving Won cancels the running process, and winning again starts a new one.
8. A completed stage is not reopened, and a completed process is not reopened.
9. The template is fixed in this version and has no editor.
10. My tasks contains process tasks only, not next actions.
11. The two win communication tasks are mandatory and apply to every win, with 1 and 2 days. The internal one is meant for the delivery and management teams, the external one for the customer's decision maker.
12. The communication itself happens outside the application, because emails and notifications are out of scope. The task is the reminder and the record that it was done, with the note as the place for what was said and to whom.
13. Scheduling is a stage of its own, between Kickoff and Setup, and the delivery team task in Setup was folded into it.
14. The delivery dates are agreed during Scheduling and kept on the process, not on the opportunity, because the opportunity only has an expected close date.
15. Resources are a separate list from users, because the people who deliver are not necessarily CRM users. A resource is not linked to a user in this version.
16. Capacity is one number in days per week, the same all year. Absence and holidays are not modelled, so a resource on leave shows as available.
17. Load counts days per week against capacity per calendar week. Weeks are Monday to Sunday.
18. Over-allocation is a warning only. Two sellers can book the same person for the same week, and the overview then shows it.
19. Resources are only assigned to a process that exists. Planning before the win is not covered, which means demand and forecast for resources are not available yet.
20. The message wording is mine, the two texts are examples to replace.
21. Only a prefilled text and a copy button are offered, no mailto link or sending, because notifications are out of scope.
22. The rest of the task list above is still a placeholder for the real steps.
