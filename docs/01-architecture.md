# Architecture

A small CRM (companies, contacts, opportunities) for an IT firm's sales team. One Next.js app, one Postgres database, and two external services: logos (Logo.dev) and company profiles (akta.pro). This page shows how the pieces fit. The behaviour itself is described in [`spec/`](../spec/00-overview.md).

## Tech stack

| Concern | Choice | Notes |
|---|---|---|
| Framework | Next.js 16 (App Router), React 19, TypeScript | `cacheComponents` is on, see [Rendering](#rendering) |
| UI | Tailwind 4, shadcn/ui on `@base-ui/react` | Generated components live in `src/components/ui`. Eight light themes, see [Appearance](#appearance) |
| Database | Supabase Postgres | Reached from the server only, through the REST API (PostgREST) |
| Hosting | Vercel | Production builds from `main`, every other branch is a preview |
| Access control | Vercel Deployment Protection | The app has no login of its own, see [security](05-security-and-operations.md) |
| Logos | Logo.dev | Fetched by our server, cached for 30 days |
| Company profiles | akta.pro | Optional. Asked for by a user with a confirmation, because every request costs credits (monthly limit). Server only, off without a key, see [AKTA profile](#akta-profile) |
| Tests | Vitest (unit), Playwright scripts (browser) | See [testing](06-testing-and-how-to.md) |
| Code quality | SonarCloud | Analyses every pull request and reports a quality gate as a check on it, see [operations](05-security-and-operations.md#code-quality-sonarcloud) |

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
  app -->|"profile request, costs credits<br/>(server only, optional)"| akta[akta.pro]
  gh[GitHub] -->|"push builds"| vercel
  gh -->|"pull request analysis"| sonar[SonarCloud]
  dev([Developer]) -->|"supabase db push"| db
```

Two things to notice:

- The browser never talks to Supabase, Logo.dev or akta.pro. Everything goes through the Next.js server.
- akta.pro is the only service that receives something of ours (a company's website or name), and only when a user asks for a profile.
- The database denies everyone except the server's secret key, so the app is the only door.
- SonarCloud only reads the code on GitHub. It never touches the running app or the database.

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

## AKTA profile

A company can get a profile from akta.pro (spec/13): firmographic, business model, assessment, industry, location and technology, asked for with a button and a confirmation because every request costs credits.

- **Flow.** `aktaLookupAction` runs the free search (by the domain of the website, by name when asked) and `aktaFetchAction` the paid request. The fetch first calls `begin_akta_request`, which under one lock checks that the company is not archived, has no profile and no running request, and that the monthly credits plus 9.5 stay within the limit, and logs the request as `running` with the expected credits. Then `src/lib/akta-client.ts` (paths end in a slash: akta.pro redirects the other form, and redirects are refused so the key cannot follow one) asks akta.pro for the six sections by akta.pro's own id, with up to three retries (1, 2 and 4 seconds) on 429 and server errors. `store_akta_profile` stores everything in one transaction: the six records, the new industries, the copy into empty company fields (re-checked under the lock), the request as `done` with the credits akta.pro reported, and the timeline entry. Any failure after the request was logged calls `fail_akta_request`, so nothing is half stored and no credit counts.
- **Storage.** Six tables, one record per company each, with akta.pro's answer for the section as `jsonb` (`data`). Whatever akta.pro returns beyond the fields of the spec is kept, and list items keep their structure. `src/lib/domain/akta-view.ts` turns a stored section into what the card shows.
- **Industry list.** `industries` (code optional, label unique ignoring case). The company's `industry` stays a text column that holds the label; the field suggests the list (`<datalist>`, loaded when the field appears) and a typed industry that is new joins the list when the company is saved (`ensure_industry`).
- **The search is fuzzy.** A domain is answered with many similar companies, so `matchesOfDomain` keeps only those whose website has exactly that domain (the real check on 11 Dec 2026 found this).
- **Rules** are pure and tested in `src/lib/domain/akta.ts`: the domain of a website, headcount range to size, country code to name, what is copied, the monthly window in Amsterdam time.
- **Without a key** the feature is off: no buttons, and the actions refuse. `AKTA_BASE_URL` can point at the fake in `scripts/lib/fake-akta.js`.
- **Real response check.** The field lists of spec/13 follow akta.pro's documented example. The first real fetch (one company, about 9.5 credits) is the only real call and is done by hand.

## Employee pictures

Employees can have a picture and projects show their team as round thumbnails (spec/14).

- **Stored privately.** The file lives in the Supabase Storage bucket `employee-pictures`, which is private, limited to 2 MB and WebP, and has no policies, so browsers can never reach it. Only the server, with the service key, reads and writes it. The employee row keeps the key (`employees.picture_key`), `<employee id>/<random>.webp`. A new upload gets a new key, so an address is never reused and can be cached for a year.
- **Upload.** A server action (`src/app/employees/picture-actions.ts`) receives the file as form data. `serverActions.bodySizeLimit` is raised to 3 MB in `next.config.ts` for it (the default is 1 MB). It checks the size and the first bytes of the file (`src/lib/domain/pictures.ts`), then `sharp` decodes it (a file that only starts like a picture fails here), turns it upright, takes the middle as a 320 pixel square and re-encodes it as WebP. Re-encoding drops everything else in the file, such as the place a phone photo was taken. `sharp` is a direct dependency with an exact version; Next.js already installs it for images.
- **Served by the app.** `src/app/employees/[id]/picture/route.ts` reads the current picture from the bucket and returns it with `Cache-Control: private, max-age=31536000, immutable`; the address carries the key (`?v=`). It is `private` because it is personal data, and the app is behind Vercel Deployment Protection like everything else.
- **Replace and remove** delete the old file after the database is updated, so a failed cleanup only leaves an unused file and is logged, never shown.
- **Fallback.** `EmployeeAvatar` shows the initials circle when there is no key or the picture cannot be loaded (it also checks after hydration, because an image can fail before the page is interactive). The team of a project (`src/lib/domain/team.ts`) is read with the project rows (`getTeams`, `withCounts`) and drawn by `TeamStrip`.

## Remembered lists

A list opens the way it was left (spec/03, "Remembered lists"). The view and the filters of a list are in its address, which stays the source of truth. The application only keeps the last address per user and list, so the header, the logo and the "Back to" links can open it.

- **Stored in a cookie** (`crm_list_state`, JSON, one year), like the appearance: it belongs to the browser and needs no database. It holds only list addresses such as `view=board&owner=all`, with no personal data, kept per user id of the switcher. It is readable by the page on purpose and kept under 3,500 characters.
- **Written by the list page.** Every list page renders `RememberList`, a small client component that saves the address in the cookie after each change. The page number is left out. An address without choices clears the list, so going back to the defaults is remembered too.
- **Read by the links.** `ListLink` (the header, the logo and the Back links) has the plain path as its address, which always means the defaults, so a new tab or a shared link behaves as before. A normal click opens the remembered address with `router.push`. The cookie of the acting user is httpOnly, so the server puts the user id on `<html>` (`data-acting-user`) for the links to use.
- **Nothing is trusted.** `parseListMemory` drops every list, user or value it does not know, and the lists parse their own parameters as before, so a damaged or edited cookie never breaks a page.

## Appearance

The look is a theme plus five options (corners, density, page background, table style, font), chosen in Settings (spec/05, "Appearance").

- **One setting for the whole application**, saved in the database (`app_settings`, key `appearance`, a JSON value with all six options), because there is no login and a cookie belongs to one address: the choice used to be made again at every address and on every device (spec/05).
- **The cookie is a copy** (`crm_appearance`, JSON, one year), so the first paint is right without a database read. It is not a secret and is readable by the page on purpose.
- **Syncing.** The root layout has `AppearanceSync` in a Suspense boundary: a server component that reads the saved look and its version (`updated_at`) and hands them to `ApplyAppearance` in the browser. A browser that has not seen this version takes the shared look and updates its cookie; one that has does nothing. Choosing a look in Settings applies it at once, marks the change as pending in a cookie (`crm_appearance_pending`), saves it with `saveAppearanceAction`, and then stores the new version (`crm_appearance_rev`) and clears the mark. **A change made in this browser never loses to an older shared look:** while it is pending, a page that loads keeps the local look and saves it (`syncAction` in `src/lib/appearance.ts`), so leaving the page before the save finished does not flip it back. A saved value that is not a complete, known look is ignored (`validateAppearance`).
- **Applied as data attributes on `<html>`** (`data-theme`, `data-radius`, `data-density`, `data-bg`, `data-table`, `data-font`). A small script in the `<head>` (`initScript` in `src/lib/appearance.ts`, loaded `beforeInteractive`) copies the cookie to the attributes before the first paint, so there is no flash. It only accepts values from the list of known ones. The root layout never reads the cookie itself; the database read is inside the Suspense boundary, so the page shell stays static.
- **CSS does the rest.** `src/app/themes.css` has one block per theme that sets the colour variables on any element carrying `data-theme` (so the previews in Settings take their own theme's colours). The option rules are at the end of `src/app/globals.css`, outside the layers so they win over utility classes. Mono Contrast also sets the neutral colours inside `.app-header`, which is how its header turns black.
- **Status colours do not change with the theme.** They are fixed classes in `src/lib/status-styles.ts`. A theme only sets neutrals and one accent (`--brand`).
- **Contrast is tested.** `src/lib/themes.test.ts` reads `themes.css` and checks text, buttons, accent and status colours for every theme, on the white page and on the tinted page.
- **Adding a theme:** add its id to `appearanceOptions.theme`, a block to `themes.css`, and its label to `text.settings.appearance.themes`. The tests fail until all three agree and the contrast passes.
