# Process: lost deal follow-up

Status: AGREED, 2026-12-08, and built (slice 17). It is an automatic process type. What a process type is, the rules that every type follows and the views are in `../10-process-types.md`; the rules that every process follows are in `../08-processes.md`.
Like the rest of the spec, this describes behaviour only.

## Purpose

When an opportunity is lost, the firm should learn from it and stay in touch.

## Start and end

- **Starts automatically** when an opportunity enters Lost, by any route (`10` rule 3). The owner of the process is the owner of the opportunity.
- **Stops automatically** when the opportunity leaves Lost: the process is cancelled with the reason "Opportunity no longer lost". A completed process is never cancelled. A change from Won to Lost cancels the project start and starts the follow-up.

## Stages and tasks

| Stage | Task | Mandatory | Due after |
|---|---|---|---|
| Debrief | Thank the customer and ask for feedback | Yes | 3 days |
| Debrief | Hold an internal debrief | Yes | 7 days |
| Stay in touch | Note the feedback on the opportunity | Yes | 14 days |
| Stay in touch | Set a next action to get back in touch | Yes | 14 days |

Days count from the day of the loss.

## Out of scope

Checking that a next action exists after the last task, and editing the template in the application.

## Assumptions to review

1. The tasks and due dates are placeholders. **Agreed 8 Dec 2026.**
2. The process asks the user to set a next action as a task, and does not check that one exists. **Agreed 8 Dec 2026.**
