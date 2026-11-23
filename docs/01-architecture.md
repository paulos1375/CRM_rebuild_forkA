# Architecture

A small CRM (companies, contacts, opportunities) for an IT firm's sales team. One Next.js app, one Postgres database, one external service for logos. This page shows how the pieces fit. The behaviour itself is described in [`spec/`](../spec/00-overview.md).

## Tech stack

| Concern | Choice | Notes |
|---|---|---|
| Framework | Next.js 16 (App Router), React 19, TypeScript | `cacheComponents` is on, see [Rendering](#rendering) |
| UI | Tailwind 4, shadcn/ui on `@base-ui/react` | Generated components live in `src/components/ui` |
| Database | Supabase Postgres | Reached from the server only, through the REST API (PostgREST) |
| Hosting | Vercel | Production builds from `main`, every other branch is a preview |
| Access control | Vercel Deployment Protection | The app has no login of its own, see [security](05-security-and-operations.md) |
| Logos | Logo.dev | Fetched by our server, cached for 30 days |
| Tests | Vitest (unit), Playwright scripts (browser) | See [testing](06-testing-and-how-to.md) |

## System context

```mermaid
flowchart LR
  user([Salesperson<br/>browser]) -->|HTTPS| auth{{Vercel Authentication}}
  auth --> app

  subgraph vercel [Vercel]
    app["Next.js app<br/>pages, server actions,<br/>/logo route"]
  end

  app -->|"REST, secret key<br/>(server only)"| db[("Supabase Postgres<br/>RLS on, no policies")]
  app -->|"logo by domain<br/>(server only)"| logo[Logo.dev]
  gh[GitHub] -->|"push builds"| vercel
  dev([Developer]) -->|"supabase db push"| db
```

Two things to notice:

- The browser never talks to Supabase or Logo.dev. Everything goes through the Next.js server.
- The database denies everyone except the server's secret key, so the app is the only door.

## Layers inside the app

Code is split by what it may know about. Arrows mean "may import".

```mermaid
flowchart TB
  ui["UI<br/>pages in src/app<br/>src/components"]
  act["Server actions<br/>the actions.ts files in src/app"]
  dom["Domain rules (pure)<br/>src/lib/domain<br/>plus the list, board and logo helpers in src/lib"]
  data["Data layer<br/>src/lib/data"]
  db[("Postgres tables +<br/>write functions")]

  ui --> act
  ui --> data
  ui --> dom
  act --> dom
  act --> data
  data --> db
  dom -. "never imports" .-> data
```

| Layer | Knows about | Must not |
|---|---|---|
| **Domain** (`src/lib/domain`) | Types and rules. Plain functions, no I/O | Import the database, React or Next |
| **Data** (`src/lib/data`) | Supabase queries and RPC calls. Marked `server-only` | Decide business rules |
| **Actions** (`"use server"` files) | The order of steps: validate, read, plan, write, refresh | Contain rules that deserve a unit test |
| **UI** | Showing data, forms, calling actions | Talk to the database |

The payoff: every rule (stage gates, archiving, limits, duplicates) is a pure function with a unit test, written test-first. Actions only wire them together.

## Rendering

`cacheComponents` and partial prerendering are enabled. A page is a static shell that streams in the parts that need request data.

- Anything that reads cookies, `params` or `searchParams` sits inside `<Suspense>` (see `src/app/opportunities/[id]/page.tsx`). The user switcher reads a cookie, so only that part streams.
- Pages are server components. Client components (`"use client"`) are the interactive bits: inline editing, dialogs, the board, search.
- After a successful write, an action calls `revalidatePath("/", "layout")` and the page re-renders with fresh data.

## How a read works

```mermaid
sequenceDiagram
  participant B as Browser
  participant P as Page (server component)
  participant D as Data layer
  participant S as Supabase REST
  B->>P: GET /opportunities/42
  P-->>B: static shell and loading text (Suspense)
  P->>D: getOpportunityDetail(42), getUsers(), ...
  D->>S: select with joins (secret key)
  S-->>D: rows
  D-->>P: typed objects
  P-->>B: streamed page
```

## How a write works

Every change is a server action. This is the shape of all of them (here: editing one field of an opportunity).

```mermaid
sequenceDiagram
  participant C as Client component<br/>(InlineField)
  participant A as Server action<br/>updateOpportunityField
  participant R as Domain rules
  participant D as Data layer
  participant F as Postgres function<br/>apply_opportunity_update
  C->>A: id and the new value
  A->>R: isId, sanitizeFieldInputs, validate
  alt invalid
    A-->>C: field errors
  end
  A->>D: read the record before the change
  A->>R: trackedFieldChanges (what to log)
  A->>D: applyOpportunityUpdate(fields, timeline entries)
  D->>F: RPC, one transaction
  Note over F: update row and insert<br/>timeline entries together
  F-->>A: ok
  A->>A: revalidatePath
  A-->>C: ok, page refreshes
```

Why a Postgres function and not several queries: a change and its timeline entries must succeed or fail together. The application decides *what* the entries are; the function stores them atomically. See [data model](03-data-model.md#write-functions).

## Size at a glance (24 Nov 2026)

About 8,600 lines of application code (non-blank), 2,000 of unit tests, 2,300 of browser tests, 1,000 of SQL. Roughly 240 function points, informally counted. See [ASSUMPTIONS](ASSUMPTIONS.md).
