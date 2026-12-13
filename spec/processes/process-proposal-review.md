# Process: proposal review

Status: AGREED, 2026-12-08, and built (slice 17). It is a manual process type. What a process type is, the rules that every type follows and the views are in `../10-process-types.md`; the rules that every process follows are in `../08-processes.md`.
Like the rest of the spec, this describes behaviour only.

## Purpose

A proposal that another person checks before it goes to the customer. It is started by hand on an opportunity, usually while it is in Qualified or Proposal.

## Start and end

- **Starts manually.** The opportunity page offers **Start process** with the manual types that have no running process for that opportunity (`10` rule 4). The user starting it becomes the owner. It is offered while the opportunity is open (not Won, not Lost and not archived), and asks who will do the review: someone other than the user starting it, and required.
- **Never stopped by a stage change.** It is cancelled by hand only (`10` rule 3). An opportunity can have a proposal review started any time while it is open, and more than one after another; only one can run at once, and it can run next to any other type.
- **Independent review.** The task Review the proposal is an independent review (`10` rule 6): its assignee is never the owner, and the application and the database refuse it.

## Stages and tasks

| Stage | Task | Mandatory | Due after |
|---|---|---|---|
| Prepare | Write the proposal | Yes | 5 days |
| Prepare | Estimate effort and price | Yes | 5 days |
| Review | Review the proposal (independent review) | Yes | 7 days |
| Send | Send the proposal to the customer | Yes | 10 days |
| Send | Follow up with the customer | Yes | 17 days |

Days count from the day the process starts.

## Out of scope

An approval outcome such as "approved" and "changes needed" with a loop back to Prepare, and editing the template in the application.

## Assumptions to review

1. The tasks and due dates are placeholders. **Agreed 8 Dec 2026.**
2. Proposal review has no outcome. The reviewer completes the task with a note, and can ask for changes by talking to the owner. An outcome with a loop back would make it a more realistic process and a larger one. **Agreed 8 Dec 2026.**
3. The independent review is enforced only on the assignee against the process owner. Another user with the same team is not checked. **Agreed 8 Dec 2026.**
4. An opportunity can have a proposal review started any time while it is open, and more than one after another. Only one can run at once. **Agreed 8 Dec 2026.**
