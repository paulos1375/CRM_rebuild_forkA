# Process types and how processes are shown

Status: AGREED, 2026-12-08, with all assumptions reviewed. Not part of version 1.0 and not yet built. It builds on `08-processes.md`, which describes the first process, project start, and the rules every process follows. This file says what a process type is, adds two more types, and describes how processes are shown in the application, however many types there are.
Like the rest of the spec, this describes behaviour only.

## Purpose

The application will run more than one kind of process. Each kind should look and behave the same way for the user: the same overview, the same process page, the same tasks. What differs per type is what starts it, its stages, and its tasks. A process should also be transparent from both sides: how it is designed (the model) and how it is running (the cases).

## Types and triggers

```mermaid
flowchart LR
  W["Opportunity enters Won"] -->|automatic| PS["Project start<br/>(08)"]
  L["Opportunity enters Lost"] -->|automatic| LF["Lost deal follow-up"]
  U["User on the opportunity page"] -->|manual| PR["Proposal review"]
```

| Type | Starts | Stops automatically when | Stages |
|---|---|---|---|
| Project start | Automatically when an opportunity enters Won | The opportunity leaves Won | Kickoff, Scheduling, Start (see `08`) |
| Proposal review | Manually, from the opportunity page | Never. Cancelled by hand | Prepare, Review, Send |
| Lost deal follow-up | Automatically when an opportunity enters Lost | The opportunity leaves Lost | Debrief, Stay in touch |

## Rules for every type

1. **A type is a model.** It has a name, a trigger, ordered stages, and a template of tasks with mandatory marks, offsets for due dates, and optional conditions such as "new customer". The template is versioned, and a running process keeps the version it started with.
2. **One running process per type per opportunity.** An opportunity can have several running processes of different types at once.
3. **Automatic start.** A process of a type with a trigger on a stage starts when the opportunity enters that stage, by any route, and is cancelled when it leaves it, with the reason "Opportunity no longer won" or "Opportunity no longer lost". Only the process of the type that stage starts is cancelled; a running process of another type, such as a proposal review, is left alone. A completed process is never cancelled. A change from Won to Lost does both: the project start is cancelled and the follow-up starts.
4. **Manual start.** The opportunity page offers **Start process** with the manual types that have no running process for that opportunity. The user starting it becomes the owner. It is offered while the opportunity is open, which means not Won, not Lost and not archived. A type with an independent review (rule 6) asks the user who will do the review: someone other than the user starting it, and required, because the task has no one to do it otherwise. The person can be changed later like any assignee, but never to the owner.
5. **Everything else follows `08`:** tasks and due dates, mandatory tasks and skipping with a reason, completing stages in order, overdue, escalation after 3 days, cancelling, the timeline entries, the 5,000-character limit on free text.
6. **Review by another person.** A template task can be marked as an independent review. Its assignee cannot be the owner of the process, and the application refuses to assign it to the owner, and refuses to make the assignee of an open review the owner. The database refuses it too.

## Proposal review

Starts manually on an opportunity, usually while it is in Qualified or Proposal. It is meant for a proposal that another person checks before it goes to the customer.

| Stage | Task | Mandatory | Due after |
|---|---|---|---|
| Prepare | Write the proposal | Yes | 5 days |
| Prepare | Estimate effort and price | Yes | 5 days |
| Review | Review the proposal (independent review) | Yes | 7 days |
| Send | Send the proposal to the customer | Yes | 10 days |
| Send | Follow up with the customer | Yes | 17 days |

## Lost deal follow-up

Starts when an opportunity is lost, so that the firm learns from it and stays in touch.

| Stage | Task | Mandatory | Due after |
|---|---|---|---|
| Debrief | Thank the customer and ask for feedback | Yes | 3 days |
| Debrief | Hold an internal debrief | Yes | 7 days |
| Stay in touch | Note the feedback on the opportunity | Yes | 14 days |
| Stay in touch | Set a next action to get back in touch | Yes | 14 days |

## Data

The process of `08` gets one more field, and its stage values depend on the type.

| Key | Label | Type | Required | Default | Allowed values and validation |
|---|---|---|---|---|---|
| type | Type | choice | Always | | process_type. Fixed after the start |
| stage | Stage | choice | System | The first stage of the type | One of the stages of the type |

A task of a template gets a yes or no mark, `independent_review`, from the template.

### process_type

project_start, proposal_review, lost_deal_followup

## How processes are shown

These views replace the process views in `08` where they differ.

**Processes overview**
- The tabs, columns, filters and order of `08`, plus a **Type** column and a **Type** filter.
- The summary line shows running, overdue and escalated for the current filter, and a count of running processes per type.

**Process models**
- A second area next to the overview, reached from a link at the top of both, read-only in this version. One card per type: its name, its trigger, how many processes are running, and its stages with their tasks as a diagram.
- This is the design view. It is drawn from the template itself, so it cannot differ from what runs.

**Process page**
- The header names the type. The column of steps (`12`) shows the stages of that type, each with its tasks and their status.
- Below the column and the step is the **process map**: the same diagram as in the model, with status on every task. Done is shown as done, the current stage is marked, and an overdue task uses the overdue colour. This is the run view. Colour is used for status only, as in the design brief.
- The rest is as in `08`: tasks grouped by stage with their actions, the timeline, the history of how the process ran, and the link to the opportunity. For a completed process, the map and the history show how it actually ran. For project start it also contains the Scheduling panel of `08`.

**Opportunity page**
- A **Processes** card lists every process of the opportunity, running ones first, each with its type, stage, progress, flags and a link. A **Start process** button offers the manual types (rule 4).
- The company page lists the processes of its opportunities, with the type.

**My tasks**
- As in `08`, with tasks from every type. Each line also shows the type.

## Out of scope

Editing or creating types in the application, rules that are specific to one type beyond those named here, an approval outcome such as "approved" and "changes needed", types that start on a date or on another event, and reports per type.

## Assumptions to review

1. A type is fixed in this version: it is defined in the spec, and users cannot create or edit types. **Agreed 8 Dec 2026.**
2. Project start, Proposal review and Lost deal follow-up are examples. The tasks and due dates of the two new types are my own placeholders. **Agreed 8 Dec 2026.**
3. Proposal review has no outcome. The reviewer completes the task with a note, and can ask for changes by talking to the owner. An outcome with a loop back would make it a more realistic process and a larger one. **Agreed 8 Dec 2026.**
4. The independent review is enforced only on the assignee of the process owner. Another user with the same team is not checked. **Agreed 8 Dec 2026.**
5. An opportunity can have a Proposal review started any time while it is open, and more than one after another. Only one can run at once. **Agreed 8 Dec 2026.**
6. Lost deal follow-up asks the user to set a next action as a task, and does not check that one exists. **Agreed 8 Dec 2026.**
7. The process models are shown read-only and drawn from the template, so a design change means a change to the spec and the application. **Agreed 8 Dec 2026.**
8. A process whose opportunity is archived stays visible, as in `08`. **Agreed 8 Dec 2026.**
