# Technical documentation

For developers who need to understand this codebase. It is about the **tech stack, the components, and how they work together**. What the product should do is in [`spec/`](../spec/00-overview.md); this folder explains how the code does it.

## Read in this order

| # | Page | You learn |
|---|---|---|
| 1 | [Architecture](01-architecture.md) | The stack, the system context, the layers, how a read and a write travel through the app |
| 2 | [Code map](02-code-map.md) | Where each kind of code lives, and how a screen is composed from components |
| 3 | [Data model](03-data-model.md) | The thirteen tables, what the database enforces, the write functions |
| 4 | [Domain rules](04-domain-rules.md) | Stages, gates, archiving, next actions, limits, as state and flow diagrams |
| 5 | [Security and operations](05-security-and-operations.md) | Protection layers, environment variables, the logo flow, deployment |
| 6 | [Testing and how-to](06-testing-and-how-to.md) | How it is tested, and recipes for common changes |
| 7 | [Process engine](07-process-engine.md) | How processes will run, and why Temporal is an option and not the start |

[ASSUMPTIONS](ASSUMPTIONS.md) lists what was assumed or left unverified while writing these pages.

## The system in one picture

```mermaid
flowchart LR
  B([Browser]) --> V{{Vercel Authentication}} --> N["Next.js app<br/>server components +<br/>server actions"]
  N -->|"domain rules<br/>(pure functions)"| N
  N -->|"secret key, server only"| P[("Supabase Postgres<br/>RLS, write functions")]
  N -->|"logos"| L[Logo.dev]
```

## Keeping the diagrams honest

Diagrams are written in [Mermaid](https://mermaid.js.org/), which GitHub renders directly. To check that every diagram still parses and renders, run:

```text
node .claude/skills/playwright-skill/run.js scripts/check-docs-diagrams.js
```

When you change the architecture, a table or a rule, update the matching page in the same commit.
