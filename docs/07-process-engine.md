# Process engine decision

Status: decided 2026-12-08, Postgres engine built 2026-12-09 (slice 12). The behaviour is in [`spec/08-processes.md`](../spec/08-processes.md), [`09`](../spec/09-employee-skills.md) and [`10`](../spec/10-process-types.md). This page records how the code runs processes, and how DBOS would join it.

## Decision

Build the first engine ourselves in Postgres and TypeScript, behind a small boundary. A second engine, **DBOS Transact**, can later run the automatic steps (waiting, retrying, timed steps) without touching screens or rules. DBOS is a TypeScript library whose durable state lives in Postgres, so it uses the Supabase database we already have, needs no extra service and has no second source of truth. Our own tables (tasks, My tasks, History, timeline) stay either way.

| | Own engine (first, built) | DBOS on Postgres (later, optional) |
|---|---|---|
| Runs on | Vercel and the existing database | Vercel and the same Supabase database, plus a minute cron |
| Waiting and escalation | A scheduled check for overdue tasks | Durable steps, timers and retries |
| Source of truth | One: our database | One: the same database, with DBOS's own tables next to ours |
| Fits | Human tasks, rules, a small prototype | Automation steps, retries, long unattended runs, such as the parked credit check |

## How DBOS would run

Decided 2026-12-12, tried on a throwaway branch on 2026-12-14 (see "The trial" below). It is not part of the application.

- A server action only **enqueues** a workflow with the DBOS client. A separate **worker** dequeues and runs it. DBOS's own guide for Next.js says running DBOS inside the Next.js process is difficult, and describes this two-process pattern, with the worker as a Vercel function on Vercel.
- **Supabase cron** (pg_cron with pg_net) runs **every minute** and calls the worker route, protected by `CRON_SECRET` and Vercel's protection bypass. A call keeps the worker alive for a window shorter than the function's limit, then shuts DBOS down; the next call recovers what was still running. A run therefore waits at most about a minute for its first step. This keeps everything on the free plans, because Vercel cron on the free plan runs once a day only.
- The **human tasks stay in the Postgres engine** above. DBOS is for automatic steps that wait and retry.

## The trial (14 Dec 2026)

A small process with a waiting step, a reminder step that fails twice before it works, and a lab screen that reads everything from DBOS, built on the branch `dbos-trial` (not merged; its README holds the setup and the lessons). The four risks:

| Risk | Result |
|---|---|
| DBOS on Supabase through the session pooler | Works, locally and from Vercel. DBOS creates its own schema `dbos`. |
| Finishing a cut-short workflow without duplicate runs | Works. A killed worker was recovered on restart, the wait kept its original deadline, no step ran twice. A run that outlived one worker call was recovered by the next. |
| pg_net calling an address behind Vercel Deployment Protection | Works with the header `x-vercel-protection-bypass`. The bypass secret and the cron token must be identical in Vercel and in the Supabase Vault. |
| Steps longer than a function's time limit | Handled by design: the worker window ends before the limit and the next call recovers the run |

Also found: the production build compiles and runs with DBOS (it needs `@dbos-inc/otel` next to the SDK for Turbopack); DBOS lists its own operations (`DBOS.recv`, `DBOS.sleep`, `DBOS.setEvent`) next to the steps, so a screen would hide them; overlapping workers are safe because DBOS tracks which execution owns a workflow (steps are at-least-once, outcomes are recorded once); Conductor, the hosted monitoring tool, shows only DBOS workflows, so processes in our engine never appear in it.

What it cost: most of the effort went into secrets, not DBOS. A secret generated with `| pbcopy` carries a line break that Vercel refuses at build time; a Vercel bypass secret is shown once and cannot be read back; a variable or secret change needs a new build; the database address must be the connection string and not the project URL. The branch README lists these and a route that writes the deployment's own secrets into the Vault, so no secret is copied by hand again.

Not tried: porting a human-only process to DBOS (experiment B), a real automatic step such as the credit check, and DBOS in production. The decision stays as above: DBOS next to the Postgres engine, for automatic steps only, chosen per process type.

## The boundary

The screens and server actions only call the engine interface. The engine decides what happens to stages and tasks. Tasks, assignees, notes and timeline entries live in our tables whichever engine runs.

```mermaid
flowchart LR
  ui["Screens and<br/>server actions"] --> eng["Process engine interface<br/>applyStageChange (start, cancel),<br/>completeTask, skipTask, addTask,<br/>completeStage, cancel, checkOverdue"]
  eng --> pg["Postgres engine<br/>(first)"]
  eng -.-> tc["DBOS engine<br/>(later, optional)"]
  pg --> db[("Our tables:<br/>process, task, timeline")]
  tc --> db
  tc -.-> cron["Supabase cron<br/>every minute"]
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
