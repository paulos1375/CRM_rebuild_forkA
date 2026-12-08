# Process engine decision

Status: decided 2026-12-08, not built yet. The behaviour is in [`spec/08-processes.md`](../spec/08-processes.md), [`09`](../spec/09-employee-skills.md) and [`10`](../spec/10-process-types.md). This page records how the code will run processes.

## Decision

Build the first engine ourselves in Postgres and TypeScript, behind a small boundary, so that a Temporal engine can replace it later without touching screens or rules. Temporal was considered: it is open source, and Temporal Cloud would remove the server, but its worker would still need a host outside Vercel, and our tasks, My tasks and history need our own tables either way.

| | Own engine (first) | Temporal (later, optional) |
|---|---|---|
| Runs on | Vercel and the existing database | Temporal Cloud or a server, plus a worker host outside Vercel |
| Waiting and escalation | A scheduled check for overdue tasks | Durable timers |
| Source of truth | One: our database | Two: Temporal and our database, kept in step by an outbox and signals |
| Fits | Human tasks, rules, a small prototype | Automation steps, retries, long unattended runs |

## The boundary

The screens and server actions only call the engine interface. The engine decides what happens to stages and tasks. Tasks, assignees, notes and timeline entries live in our tables whichever engine runs.

```mermaid
flowchart LR
  ui["Screens and<br/>server actions"] --> eng["Process engine interface<br/>start, completeTask, skipTask,<br/>addTask, cancel, checkOverdue"]
  eng --> pg["Postgres engine<br/>(first)"]
  eng -.-> tc["Temporal engine<br/>(later, optional)"]
  pg --> db[("Our tables:<br/>process, task, timeline")]
  tc --> db
  tc -.-> cloud["Temporal Cloud<br/>+ worker host"]
```

## Rules for keeping the option open

- Process types are defined in code as data (stages, tasks, offsets, mandatory flags), not scattered in screens.
- Starting a process happens in the same database transaction as the win, so nothing is lost if the engine is later replaced by one that needs an outbox.
- Only ids go to an external engine, never names, notes or customer text.
- Domain rules (gates, escalation after 3 days, who can be picked) stay pure functions in `src/lib/domain`, tested without an engine.
