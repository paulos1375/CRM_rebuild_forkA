# Domain rules

The business rules, as they are implemented in `src/lib/domain`. The authoritative statement of each rule is in [`spec/02-stages-and-rules.md`](../spec/02-stages-and-rules.md); this page shows how the code applies them. Each rule is a pure function with unit tests.

## Opportunity stages

```mermaid
stateDiagram-v2
  [*] --> New
  New --> Qualified: gate is expected close date and propositions
  Qualified --> Proposal: gate is deal value and project start and end
  Proposal --> Negotiation: gate is win percentage
  Negotiation --> Won: closing reason
  Negotiation --> Lost: closing reason
  New --> Lost: closing reason
  Qualified --> Lost: closing reason
  Proposal --> Lost: closing reason
  Won --> Qualified: reopen to an open stage and gates apply
  Lost --> Qualified: reopen to an open stage and gates apply
  Negotiation --> Proposal: back with no checks
  Proposal --> Qualified: back with no checks
  Qualified --> New: back with no checks
```

Reading the diagram:

- **Forward** needs the gate fields of every open stage up to the target. A skipped stage's gate still applies (New to Proposal asks for Qualified's fields too).
- **Won** asks for all four open gates plus a closing reason. **Lost** is allowed from anywhere and only asks for New's gate and a closing reason.
- **Back** between open stages needs nothing and removes no data.
- **Reopening** (Won or Lost to an open stage) clears the closing reason, note and closed date, and applies the gates again, because a lost deal may never have reached that stage.
- Won turns a Prospect company into a Customer.

## What a stage change does

`planStageChange` decides everything without touching data. The action then stores the plan.

```mermaid
flowchart TD
  start(["planStageChange(opportunity, target, inputs)"]) --> same{"same stage?"}
  same -- yes --> unchanged([unchanged])
  same -- no --> back{"moving back between<br/>open stages?"}
  back -- yes --> build
  back -- no --> gates{"all gate fields filled?<br/>(missingFields)"}
  gates -- no --> need(["needs_input<br/>the dialog asks for the missing fields"])
  gates -- yes --> valid{"validateOpportunityValues<br/>ok?"}
  valid -- no --> invalid([invalid, with field errors])
  valid -- yes --> build["build the new values<br/>(closed date set or cleared)"]
  build --> log["timeline entries:<br/>stage_changed,<br/>reopened (if leaving a closed stage),<br/>deal_value_changed,<br/>relationship_promoted on the company<br/>when Won"]
  log --> ok([ok: values, entries, promoteCompany])
```

The same function serves the stage dropdown, the board drag-and-drop and the missing-fields dialog, so the rules cannot drift apart.

## Archiving

There is no delete. `set_record_archived` (database) re-checks the rules under a lock; `canArchiveCompany` and `canRestoreOpportunity` give the friendly message first.

```mermaid
flowchart TD
  a(["Archive"]) --> kind{"what?"}
  kind -- company --> open{"open, non-archived<br/>opportunities?"}
  open -- yes --> refuse1(["refused:<br/>close or archive them first"])
  open -- no --> done1([archived, entry 'archived'])
  kind -- "contact or opportunity" --> done2([archived, entry 'archived'])

  r(["Restore"]) --> k2{"what?"}
  k2 -- opportunity --> chk{"open, and its<br/>company archived?"}
  chk -- yes --> refuse2(["refused:<br/>restore the company first"])
  chk -- no --> done3([restored, entry 'restored'])
  k2 -- "company or contact" --> done4([restored, entry 'restored'])
```

Consequences kept by design: an archived contact stays visible, marked, on the opportunities where it has a role. Archiving a company leaves its contacts and closed opportunities active. An archived contact cannot be linked to an opportunity.

## Next actions

An open opportunity has at most one next action (type, due date, optional note). The note is required when the type is Other.

- `needsAttention` = the next action is overdue, **or** the opportunity is open and has none.
- Completing a next action asks for an optional outcome note and logs `next_action_completed`. It does not require a new one.
- Closed opportunities may keep a next action; they are only flagged when it is overdue.

## Contacts and companies

- A contact can only be linked to an opportunity of **its own company at the time of linking**. Links are history: if the contact later moves company, the link stays and shows "now at ...".
- A contact moving company logs `company_changed`, as does an opportunity moving to another company (its linked contacts stay linked).
- **Duplicate warnings never block.** A company with the same name (ignoring case and spaces) or a contact with the same email shows a warning with a link. Similar company names are suggested while typing.
- A record can only be created in or moved to a company that exists and is not archived (`isUsableCompany`).

## Limits and validation

| What | Rule | Where |
|---|---|---|
| Names | trimmed, 1 to 200 characters | `validateName` |
| Free text (note, closing note, next-action note, outcome note) | at most 5,000 characters, refused, never cut off | `validateFreeText`, `cleanNoteText` |
| Proposition name | unique, ignoring case and spaces | `isDuplicatePropositionName` |
| Record ids from the browser | whole number of 1 or more | `isId` |
| Email, deal value, win percentage, dates | see the spec | `validateOpportunityValues` and the `sanitize...` functions |

Rules are checked in the action for a friendly message and again by the database as a backstop.

## Staffing

`staffing.ts` holds the rules of role needs (`spec/11` rules 6 to 9). Adding, changing, removing and picking are planned first (`planAddRoleNeed`, `planUpdateRoleNeed`, `planRemoveRoleNeed`, `planPick`) and return the timeline entry, so the database function only stores the plan.

- A role need has at least one skill, an FTE share of 0.2 to 1.0 and at most one employee. Role needs only change while the project is active.
- A pick must be an active employee who meets every required skill and at least one required technology (`qualifies` in `skills.ts`). A change of requirements can leave a picked employee who no longer qualifies; that is a warning, never a block.
- The load of an employee is the highest sum of FTE at any one day over the active projects they are on, counted in tenths so there are no rounding errors. Above 1.0 is over-allocated. Suspended, completed and cancelled projects do not count.
- The tasks "Confirm the agreed delivery dates", "Define the roles needed" and "Pick employees for the roles" can only be completed when the project is ready (`checkCompletionRule`); skipping a mandatory task with a reason still works.

## Guided tasks

`task-forms.ts` and `processes.ts` hold the rules of forms on tasks (`spec/12`). A template task can carry a form: fields with a kind, a required flag and where the answer is saved. `planCompleteGuidedTask` checks the answers (every wrong field is reported), sorts them by where they are saved and plans the entries; the database function `complete_guided_task` stores them with the completion in one transaction.

- Answers that outlive the process go on the record: the invoicing details on the company, the delivery lead on the project (with a "Project lead changed" entry when it differs). Answers that only prove a step happened stay on the task. An empty optional answer is left out, so it never wipes what the record has.
- The two win message tasks are completed with the pasted text of the email that was sent, which is kept as the task's note.
- Skipping a task saves nothing from its form. A task that users add has no form.
- Three tasks open a **widget** instead of a form (`widget` in the template): the delivery dates, the role needs and the employee picker. A widget edits the real data of the project and the task only checks its completion rule. Confirming the dates saves them on the project, when they differ, in the same transaction that completes the task (`planCompleteDatesTask`); the roles and picker screens reuse the Roles needed card, and their Done waits for `checkCompletionRule`, which the database checks again.
- A task with a form or the dates widget cannot be completed in the plain way, so it is never done without its data.

## RFP response

`rfp.ts` and `processes.ts` hold the rules of the RFP response (`spec/processes/process-rfp-response.md`). A pure function plans each action and the database re-checks it.

- `validateRfpDetails` checks what the user fills in when it starts: the submission deadline is at least 14 days after today (the one hard rule), the question deadline is today or later and not after the submission deadline unless there is no question round, the presentation date is optional and not before the submission deadline, and the reviewer and the approver are users other than the owner.
- A template task is due a number of days after the start (`dueAfterDays`) or before or after a key date (`dueFrom`), and a due date in the past becomes today (`dueDateOf`). The decision task takes the earlier of the two (`earlierOfStart`). Tasks marked `requires` exist only with a question round or a presentation date (`taskApplies`).
- `planKeyDatesChange` checks changed dates as at the start except the 14 days, moves the open template tasks that are counted from a changed date (not those with `moved_by_hand`), and adds the three presentation tasks when a presentation date is set for the first time. A set presentation date cannot be cleared.
- A task can escalate after its own number of days (`escalateAfterDays`), the usual 3 days otherwise; the daily check narrows its query with the shortest of them (`SHORTEST_ESCALATION_DAYS`).
- The RFP flag is locked while the process runs. Losing the opportunity cancels a running RFP response ("Opportunity no longer open", `processesForStageChange`); winning does not.

## Derived values

Never stored, always computed (`derived.ts`): `isOpen`, `isOverdue`, `needsAttention`, a record's `lastActivity` (newest timeline entry), and a company's open-opportunity count.

## The board and the lists

Lists load all non-archived rows and then filter, sort and page in memory with pure functions (`opportunity-list.ts` and friends), driven by URL parameters. The board (`board.ts`) groups the same rows by stage and shows Won and Lost only for the current quarter in Amsterdam time. This is simple and fast at the intended scale (about 1,000 records); it would move into SQL for much bigger data, see [ASSUMPTIONS](ASSUMPTIONS.md).
