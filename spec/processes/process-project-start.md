# Process: project start (the onboarding after a win)

Status: AGREED, 2026-12-08, and built (slices 12 to 16). It is the first process type. The rules that every process follows are in `../08-processes.md`; what a process type is, and the views that show every type, are in `../10-process-types.md`; the forms and widgets inside its tasks are in `../12-guided-tasks.md`; the project that a win creates is in `../11-projects.md`.
Like the rest of the spec, this describes behaviour only. The rule numbers below are the ones of `08`, which keeps a short pointer for each of them, so a reference such as "`08` rule 12" still finds its rule.

## Purpose

When an opportunity is won, the work is not over: the project has to be started and the firm has to get into delivery mode. This process, project start, starts automatically on every win. When the company is a new customer, the process also contains the tasks to onboard it.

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

## Rules of this type

1. **Start.** Moving an opportunity to Won starts a process, from whichever stage it came, and whether the move is made by drag, by the stage menu or by a dialog. The process starts with the current template version. Its owner is the opportunity's owner, and it starts in Kickoff.
2. **New customers.** The tasks marked "New customer" in the template are added only when the company has no other project start that is running or completed. Processes of other types, such as a proposal review or a lost deal follow-up, do not count, because they do not onboard anyone. For an existing client they are left out, because it needs no onboarding. A cancelled process does not count, so winning again after a reopen gives the same tasks again.
12. **Leaving Won.** Reopening a Won opportunity, or moving it to Lost, asks for confirmation when a process is running or the project has role needs, and then cancels its running process with the reason "Opportunity no longer won" and suspends its project (`11`). Winning it again starts a new process. A completed process is kept, and nothing is cancelled when the process is already completed.
16. **Delivery period.** The delivery period belongs to the project that the win creates, and is shown and edited in the Scheduling panel of the process, see `11` rules 2 and 6. The task "Confirm the agreed delivery dates" can be completed only when both dates are set.
17. **Roles needed.** Role needs belong to the project and are added in the Scheduling panel or on the project page, see `11` rule 7. The task "Define the roles needed" can be completed when the delivery period is set and the project has at least one role need.
18. **Picking employees.** For each role need the user picks one active employee from the matching ones, see `11` rule 8 and `09`. The task "Pick employees for the roles" can be completed when every role need has an employee. Role needs and employees can be changed while the project is active, also after Scheduling.
19. **Load and warnings.** The load of an employee and the over-allocation warning are described in `11` rule 9. A warning is shown and never blocks.
20. **Releasing.** When the opportunity leaves Won, the project is cancelled and its role needs stop counting, see `11` rule 3.
21. **Win communication.** The two win communication tasks offer a prefilled message, see "Win communication messages".

The other rules (3 to 11 and 13 to 15) are the shared rules of `08`: tasks from the template, assignee, completing a stage, finishing, adding tasks, doing and skipping tasks, overdue, escalation, cancelling, archiving and the timeline.

## Template, version 1 (provisional)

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

The process of `08` has the field `new_customer` (yes or no, decided at the start, whether the new customer tasks were added). Its stage values are kickoff, scheduling and start. The forms and widgets of the tasks are in `12`.

## Views

- **Process page, Scheduling.** A panel with the delivery period and the role needs of the project (the same data as on the project page, see `11`): required skills and technologies, FTE share, the picked employee, and any warning. **Add role** adds a line. **Pick** on a line lists the matching employees, each with the FTE already booked in the delivery period, so the user sees who has room.
- **Opportunity page.** For a Won opportunity the Processes card shows the project start: stage, progress, flags and a link to the process page, next to the Project card of `11`.

## Out of scope

Editing the template or the message wording in the application, notifications and sending emails, and reports on process duration.

## Assumptions to review

1. Every win starts a process, including an existing client's. Only the new customer tasks differ. **Agreed 8 Dec 2026.**
2. A company counts as new when it has no other running or completed project start, rather than when it is still a Prospect. Otherwise winning again after a reopen would lose the new customer tasks. The catch: companies that are Customers today have no process yet, so their next win would add the new customer tasks too, unless they are marked beforehand. **Agreed 8 Dec 2026.**
3. Leaving Won cancels the running process, and winning again starts a new one. **Agreed 8 Dec 2026.**
4. The two win communication tasks are mandatory and apply to every win, with 1 and 2 days. The internal one is meant for the delivery and management teams, the external one for the customer's decision maker. **Agreed 8 Dec 2026.**
5. The template is fixed in this version and has no editor. **Agreed 8 Dec 2026.**
