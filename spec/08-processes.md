# Processes: customer onboarding, process overviews and my tasks

Status: DRAFT, 2026-12-07. Not part of version 1.0 and not yet agreed. When agreed, the parts below are folded into `00`, `01` and `03`, and this file keeps the rules. Review the assumptions at the end first.
Like the rest of the spec, this describes behaviour only. How the steps and timers are run is a technical choice, recorded in `docs/`.

## Purpose

When a company wins its first opportunity and becomes a Customer, the work is not over: the new customer has to be onboarded. This adds a **process** that starts automatically then, a place to see **all running and completed processes**, and a **My tasks** list. It is also the first process in the application, so the same concepts can carry later processes.

## Idea in one picture

A fixed backbone of stages that everyone understands and can report on. Inside each stage, tasks: some are mandatory from a template, others are added by the seller. A few simple rules decide when a stage can be completed.

```mermaid
stateDiagram-v2
    direction LR
    [*] --> Kickoff: prospect becomes customer
    Kickoff --> Setup: stage completed
    Setup --> Handover: stage completed
    Handover --> Completed: stage completed
    Kickoff --> Cancelled: cancelled
    Setup --> Cancelled: cancelled
    Handover --> Cancelled: cancelled
    Completed --> [*]
    Cancelled --> [*]
```

## Terms

| Term | Meaning |
|---|---|
| Process | One running or finished onboarding of one new customer, started by the opportunity that won the company |
| Template | The agreed list of stages and mandatory tasks a new process starts with. Versioned |
| Process stage | Kickoff, Setup or Handover. A process is in exactly one of them until it ends |
| Task | One thing to do in a process, with an assignee and a due date |
| Mandatory task | A task from the template that must be done, or skipped with a reason, before its stage can be completed |
| Escalated | A process with a mandatory task that is more than 3 days overdue |

## Rules

1. **Start.** A process starts when an opportunity enters Won and its company is a Prospect, which is the moment the company becomes a Customer (see the relationship promotion rule in `02`). It does not matter from which stage it came, or whether the move is made by drag, by the stage menu or by a dialog. When the company is already a Customer, winning an opportunity starts no process: an existing client needs no onboarding. The process starts with the current template version. Its owner is the opportunity's owner, and it starts in Kickoff.
2. **One at a time.** A company has at most one running process. Because the system never turns a Customer back into a Prospect, a company normally gets one process in its life.
3. **Tasks from the template.** All tasks of all three stages are created at the start, so the plan is visible at once. Due dates are the date of the win plus the number of calendar days in the template.
4. **Assignee.** A task is assigned to the process owner unless the seller picks another user.
5. **Completing a stage** is a deliberate action ("Complete stage") on the current stage. It is allowed when no mandatory task of that stage is open. Stages are completed in order, and a completed stage is not reopened.
6. **Finishing.** Completing Handover completes the process. A completed process is read-only.
7. **Adding tasks.** While the process runs, any user can add a task to the current or a later stage. Added tasks are never mandatory.
8. **Doing tasks.** A task is done by marking it complete, with an optional note of at most 5,000 characters. A completed task cannot be changed. Tasks of later stages can be completed early.
9. **Skipping.** An optional task can be skipped. A mandatory task can be skipped only with a reason of at most 5,000 characters, which is kept as a timeline entry. This keeps exceptions possible and visible.
10. **Overdue** means open with a due date before today in Amsterdam time. Overdue is shown, never blocked.
11. **Escalation.** When a mandatory task is more than 3 days overdue, the process is marked Escalated and one timeline entry is written, once per task. Escalation is shown in the overviews and on the process. Without notifications in the application, it is a visible flag, not a message.
12. **Reopening.** Reopening or losing the opportunity that started a process does not change the process: the company stays a Customer. Winning that opportunity, or another one, again starts no new process. A process can still be cancelled by hand (rule 13).
13. **Cancelling.** A user can cancel a running process with a reason of at most 5,000 characters. A cancelled process is read-only.
14. **Archiving** the opportunity or the company does not change a process. A running process of an archived company stays visible in the overviews until it ends.
15. **Timeline.** Starting, completing a stage, completing, cancelling, escalating, skipping a mandatory task, and adding a task each write an entry on the opportunity timeline. Completing an ordinary task writes an entry too, so the opportunity page tells the whole story.

## Provisional template, version 1

Days count from the day of the win. Refine with the people who do onboarding.

| Stage | Task | Mandatory | Due after |
|---|---|---|---|
| Kickoff | Plan the kickoff meeting | Yes | 5 days |
| Kickoff | Confirm contacts and their roles | Yes | 5 days |
| Setup | Prepare contract and project set-up | Yes | 10 days |
| Setup | Set up the delivery team | Yes | 10 days |
| Setup | Security and compliance check | No | 14 days |
| Handover | Hand over to the delivery lead | Yes | 20 days |
| Handover | Customer satisfaction check | No | 30 days |

## Data

**Process**

| Key | Label | Type | Required | Default | Allowed values and validation |
|---|---|---|---|---|---|
| opportunity | Opportunity | opportunity | Always | | The opportunity whose win started the process |
| company | Company | company | Always | | The new customer. At most one running process per company |
| status | Status | choice | System | running | running, completed, cancelled |
| stage | Stage | choice | System | kickoff | kickoff, setup, handover |
| owner | Owner | user | Always | The opportunity's owner | |
| template_version | Template version | number | System | | The version it started with |
| started_at | Started | date and time | System | | |
| ended_at | Ended | date and time | System | | Set on completed or cancelled |
| cancel_reason | Cancel reason | text | When cancelled | | At most 5,000 characters |

**Task**

| Key | Label | Type | Required | Default | Allowed values and validation |
|---|---|---|---|---|---|
| process | Process | process | Always | | |
| stage | Stage | choice | Always | | kickoff, setup, handover |
| title | Title | text | Always | | At most 200 characters |
| description | Description | text | No | | At most 5,000 characters |
| mandatory | Mandatory | yes or no | System | | Yes only for template tasks |
| assignee | Assignee | user | Always | The process owner | |
| due_date | Due date | date | Always | | |
| status | Status | choice | System | open | open, done, skipped |
| closing_note | Note or reason | text | When skipped (mandatory task) | | At most 5,000 characters |
| closed_at, closed_by | Closed at, by | | System | | |

New timeline entry types: `process_started`, `process_stage_completed`, `process_completed`, `process_cancelled`, `process_escalated`, `task_added`, `task_done`, `task_skipped`.

## Views

**Navigation.** Two new main areas: **Processes** and **My tasks**. My tasks shows a count of its overdue tasks when there are any.

**Processes overview.**
- A table with tabs **Running**, **Completed** and **Cancelled**, opened on Running with "My processes" active.
- Columns: Company (with logo), the opportunity that won it, Process stage, Progress (mandatory tasks done of total), Next due task and its date, Owner, Started, and flags Overdue and Escalated. Completed and Cancelled show the end date instead of the next due task.
- Filters: owner, process stage, overdue, escalated. Sortable columns, 25 rows per page, as in the other lists.
- Default order on Running: escalated first, then overdue, then by the date of the next due task. Completed and Cancelled: most recently ended first.
- A summary line above the table: running, overdue, escalated, completed this quarter.
- Empty states follow the existing rules, for example "No running processes. A process starts when an opportunity is won."

**Process page.**
- Header: company with logo, the opportunity that won it, owner, status, started date.
- The three stages as a stepper, showing the current stage and the progress of each.
- Tasks grouped by stage, each with assignee, due date, mandatory marker and status. Actions: complete, skip, reassign, change the due date, add a task, complete the stage, cancel the process.
- The process's own timeline, and a link to the opportunity.
- A completed or cancelled process shows everything read-only.

**Opportunity and company pages.** The opportunity that started a process, and its company, show a process card: stage, progress, flags and a link to the process page.

**My tasks.**
- Open tasks of running processes assigned to the current user, grouped as Overdue, Due today, This week, Later, with the company (with logo) and the opportunity on each line.
- A task can be completed or skipped from the list. A filter switches to another user. A completed-recently section shows the last 14 days.
- Next actions on opportunities stay where they are; they are not part of My tasks.

## Out of scope for this feature

Editing the template in the application, more than one kind of process, notifications and emails, approval steps, forms and data capture inside a task, roles and permissions, reports on process duration, and attachments.

## Assumptions to review


1. The process is generic in its naming, but only customer onboarding exists.
2. Calendar days, not working days.
3. Escalation after 3 days overdue, as a flag only, because there are no notifications and no manager role.
4. A mandatory task can be skipped with a reason, instead of never.
5. Reopening or losing the opportunity does not affect the process, because the company stays a Customer.
6. A new project for an existing client gets no process in this version. Another process for that case could be added later.
7. A completed stage is not reopened, and a completed process is not reopened.
8. The template is fixed in this version and has no editor.
9. My tasks contains process tasks only, not next actions.
10. The task list above is a placeholder for the real onboarding steps.
