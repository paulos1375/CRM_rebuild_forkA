# Process engine decision

Status: decided 2026-12-08, Postgres engine built 2026-12-09 (slice 12). The behaviour is in [`spec/08-processes.md`](../spec/08-processes.md), [`09`](../spec/09-employee-skills.md) and [`10`](../spec/10-process-types.md). This page records how the code will run processes.

## Decision

Build the first engine ourselves in Postgres and TypeScript, behind a small boundary, so that a Temporal engine can replace it later without touching screens or rules. Temporal was considered: it is open source, and Temporal Cloud would remove the server, but its worker would still need a host outside Vercel, and our tasks, My tasks and history need our own tables either way.

| | Own engine (first) | Temporal (considered, dropped for DBOS, see the update above) |
|---|---|---|
| Runs on | Vercel and the existing database | Temporal Cloud or a server, plus a worker host outside Vercel |
| Waiting and escalation | A scheduled check for overdue tasks | Durable timers |
| Source of truth | One: our database | Two: Temporal and our database, kept in step by an outbox and signals |
| Fits | Human tasks, rules, a small prototype | Automation steps, retries, long unattended runs |

## Update 2026-12-12: DBOS instead of Temporal

The later, optional engine is **DBOS Transact** (TypeScript), not Temporal. It is a library whose durable state lives in Postgres, so it uses the Supabase database we already have and needs no extra service and no second source of truth. The plan:

- A workflow is **started directly** from a server action.
- **Supabase cron** (pg_cron with pg_net) runs **every minute** and calls a route of the application, protected by `CRON_SECRET`. That run resumes workflows that were cut short and runs the timed steps and retries. This keeps everything on the free plans, because Vercel cron on the free plan runs once a day only.
- The **human tasks stay in the Postgres engine** above. DBOS is for automatic steps that wait and retry, such as the parked credit check.

It is not built. A small trial comes first, to check four things: finishing a cut-short workflow from the minute run without duplicate runs (only the minute worker uses a fixed executor id and takes an advisory lock; a workflow started from a server action runs under its own id and recovers nothing, because DBOS recovers the pending workflows of an executor id on launch), DBOS on Supabase through the session pooler or the direct connection, pg_net calling an address behind Vercel Deployment Protection (it needs the `x-vercel-protection-bypass` header with the automation bypass secret of the Vercel project, next to the `CRON_SECRET` bearer token that the route still checks; both secrets belong in the Supabase Vault, not in the cron job text), and steps that take longer than the function's maximum duration. See `plan.md`, slice 18. The sections below describe the engine that exists.

## The boundary

The screens and server actions only call the engine interface. The engine decides what happens to stages and tasks. Tasks, assignees, notes and timeline entries live in our tables whichever engine runs.

```mermaid
flowchart LR
  ui["Screens and<br/>server actions"] --> eng["Process engine interface<br/>applyStageChange (start, cancel),<br/>completeTask, skipTask, addTask,<br/>completeStage, cancel, checkOverdue"]
  eng --> pg["Postgres engine<br/>(first)"]
  eng -.-> tc["DBOS workflows<br/>(later, optional)"]
  pg --> db[("Our tables:<br/>process, task, timeline")]
  tc --> db
  tc -.-> cloud["Supabase cron<br/>every minute"]
```

## As built

- The interface is `src/lib/process-engine/engine.ts`, the Postgres engine `postgres-engine.ts`, and `processEngine` in `index.ts` is the one place that picks the engine.
- A start by a stage change is not a separate call. `applyStageChange` stores the stage change of the opportunity, and entering Won starts a project start, entering Lost a lost deal follow-up (and leaving that stage cancels the running process of that type only, `processesForStageChange` decides) inside the same database function, `apply_opportunity_stage_change`, so the win and the process are stored together or not at all.
- A process of a manual type (proposal review) is started with `startProcess`, which calls `start_manual_process`. Types, stages, templates and triggers are plain data in `src/lib/domain/processes.ts` (`STAGES_OF_TYPE`, `TEMPLATES`, `TRIGGER_STAGE`, `MANUAL_TYPES`); the independent review of `spec/10` rule 6 is checked by `planStart`, `planReassign` and `planOwnerChange` and again by two triggers in the database.
- The Process models area (`/processes/models`) and the process map on the process page are drawn by one component, `ProcessDiagram`, from one shape (`DiagramStage` in `src/lib/domain/process-models.ts`): `modelDiagram(type)` from the template, `runDiagram(type, process, tasks, today)` from a running process. The model is therefore the template itself and cannot differ from what runs.
- The RFP response has details, so it is not started with `startProcess`: `startRfpResponse` (an open opportunity that gets the flag) and `createRfpOpportunity` (the New opportunity form) check the details with `validateRfpDetails` and call `start_rfp_response` or `create_rfp_opportunity`, and `changeKeyDates` plans `planKeyDatesChange` and calls `update_rfp_dates`. Losing an opportunity cancels a running RFP response through the same `p_cancel_processes` as the other types, with its own reason.
- Every other operation reads the state, lets a pure function in `src/lib/domain/processes.ts` plan it (including its timeline entries), and calls one Postgres function that re-checks the state under a row lock. A guard that fails comes back as a code, so two people acting at once cannot both succeed.
- A stage completes by itself (`spec/08` rule 5). The engine wraps the four ways a task is closed (`completeTask`, `completeGuidedTask`, `completeDatesTask`, `skipTask`): once the task is stored, `advanceStages` plans `planCompleteStage` again and calls the same `complete_process_stage` function, for up to three stages, so a next stage whose mandatory tasks are done already follows and the last stage completes the process. The task is stored first, so a failure here leaves the stage ready and the process page then shows Complete stage as a fallback; two people closing the last two tasks together are covered by the guards of the database function.
- The daily overdue check is the route `/api/cron/check-overdue`, scheduled in `vercel.json` at 05:00 UTC (06:00 or 07:00 in Amsterdam). It needs the `CRON_SECRET` variable and escalates a task once.
- The same function also creates the project of the win (or resumes a suspended one) and suspends it when the opportunity leaves Won (`spec/11`). The project texts for the timeline are passed in, like those of the process.
- "New customer" is decided in the application just before the write. Two wins for the same new company at the same moment could both count as new. That is accepted for this prototype.

## Rules for keeping the option open

- Process types are defined in code as data (stages, tasks, offsets, mandatory flags), not scattered in screens.
- Starting a process happens in the same database transaction as the win, so nothing is lost if the engine is later replaced by one that needs an outbox.
- Only ids go to an external engine, never names, notes or customer text.
- Domain rules (gates, escalation after 3 days, who can be picked) stay pure functions in `src/lib/domain`, tested without an engine.
