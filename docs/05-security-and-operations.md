# Security and operations

How the app is protected, how the logo feature works, and how code gets from a laptop to production.

## Security model

The app has **no login of its own**. Access is controlled in layers, and the database is only reachable from the server.

```mermaid
flowchart TB
  v["1. Vercel Authentication<br/>every deployment: production, previews, /logo, robots.txt"]
  s["2. Server-side only<br/>secret key never sent to the browser,<br/>data layer is marked server-only"]
  a["3. Server actions validate<br/>isId, sanitize, domain rules,<br/>friendly errors, details logged on the server"]
  d["4. Database says no by default<br/>RLS on, 0 policies, no grants for anon,<br/>functions executable by service_role only"]
  c["5. Database constraints<br/>lengths, formats, uniqueness, stage rules"]
  v --> s --> a --> d --> c
```

| Question | Answer |
|---|---|
| Who may open the app? | Anyone who passes Vercel Authentication. Checked from outside: every URL redirects to Vercel sign-in. |
| Who am I in the app? | The "acting as" user switcher, a cookie `crm_user_id` (HttpOnly, SameSite Lax, Secure in production). It is **self-asserted by design**: no passwords, as the spec says. Real login and roles are deferred. |
| Can the browser reach the database? | No. The public key can read and write nothing, tested with real requests. |
| Where do secrets live? | `.env.local` (never committed) and Vercel environment variables. Nothing secret is `NEXT_PUBLIC_`. |
| Security headers | Frame protection (`X-Frame-Options`, `frame-ancestors 'none'`), `nosniff`, referrer policy, permissions policy (`src/lib/security-headers.ts`), plus HSTS and `noindex`. No full CSP yet. |
| SQL injection | Not possible by construction: values go through the Supabase client or typed RPC arguments, and no filter string is built from input. |

A security audit was run on 23 Nov 2026 (results and open items are in `plan.md`).

## Environment variables

| Variable | Used by | Notes |
|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | server | Project URL (also exposed to the browser, harmless) |
| `SUPABASE_SECRET_KEY` | server only | Bypasses RLS. The only place it is read is `src/lib/supabase/server.ts` |
| `DATABASE_URL` | developer machine only | Only for applying migrations. Not in Vercel |
| `LOGO_DEV_API_KEY` | server only, optional | Logo.dev publishable key. Without it every company shows a letter |
| `CRON_SECRET` | server only | Vercel sends it as a bearer token to the daily overdue check (`/api/cron/check-overdue`). Without it the route refuses every request. Set it in Vercel; for tests, start the dev server with `CRON_SECRET=e2e-secret` |
| `AKTA_API_KEY` | server only, optional | The akta.pro key (spec/13). Without it the feature is off: no AKTA buttons. Add it in Vercel for Production and Preview; changing it needs no rebuild, it is read on each request |
| `AKTA_MONTHLY_CREDIT_LIMIT` | server only, optional | The most akta.pro credits the app spends in a calendar month (Amsterdam time). 95 when not set |
| `AKTA_BASE_URL` | tests only | Points the app at a fake akta.pro. Only `localhost` addresses are accepted, so the key can never go to another host |
| `LOGO_DEV_BASE_URL` | tests only | Points the logo route at a fake service. Only `localhost` addresses are accepted |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | nothing | Present but unused: the browser never talks to Supabase |

The key is baked into the static shell at build time (a boolean "logos enabled"), so **changing it in Vercel needs a new deployment**.

## AKTA profile

The AKTA profile (spec/13) sends two kinds of things to a third party, akta.pro: the **domain** of a company's website (or its **name**) for the free search, and akta.pro's **own id** of the company for the paid request. Nothing else leaves the application: no contacts, notes, owners or deal values.

- **The key** is read on the server only (`src/lib/akta-client.ts`) and goes in the `x-api-key` header. It is never in an address, a log line, a message, the timeline or a page. The browser test checks that it is not in the page.
- **Where requests can go.** The address is `https://api.akta.pro/api`, or an address on this machine for tests. Any other `AKTA_BASE_URL` is ignored, so a configuration mistake cannot send the key to another host.
- **Money.** Every request costs credits, so there are three guards: a profile is fetched only after a person confirms the match, a company gets one profile (a second request for it is refused until the profile is removed), and the monthly limit is checked and logged under a database lock before a request is sent, so several requests at once cannot pass it. A request that was logged and then died (the server stopped) stops counting after ten minutes.
- **What is shown.** The card shows text that akta.pro collected from the web. Only `http` and `https` addresses become links, they open in a new tab with `rel="noopener noreferrer"`, and every value is rendered as text, never as markup.

## Employee pictures

A picture is personal data of a real person, so it is never public. The bucket `employee-pictures` is private with no policies, the browser never talks to storage, and the picture is passed on by the app (`/employees/[id]/picture`, `Cache-Control: private`). Uploads are checked by content, not name, then re-encoded, which also removes metadata such as the location of a photo. An SVG is refused because it can carry scripts. Removing or replacing a picture deletes the file. Pictures are not sent to any other service.

## Company logos

```mermaid
sequenceDiagram
  participant B as Browser
  participant R as /logo/[domain]
  participant DB as Database
  participant L as Logo.dev
  B->>R: GET /logo/acme.com?size=48
  R->>R: valid domain? size 48 or 80?
  R->>DB: is acme.com the website of a company?
  alt not a company domain
    R-->>B: 404 (short cache)
  else known
    R->>R: use cache, 30 days
    R->>L: GET logo (key, server side)
    L-->>R: PNG or 404
    R-->>B: PNG, cached a month (404: cached a day)
  end
```

- The logo is found from the **domain of the company's website** (`logoDomain` in `src/lib/logo.ts`). No website, no lookup.
- `CompanyLogo` shows the logo, or a grey letter when there is no domain, no key, no logo or the request fails. It also detects images that failed before React attached its handler.
- A failure from the service is never cached. Only small PNGs are accepted.
- Only domains that belong to a company are served, so the quota cannot be used up with random domains.

## Environments and deployment

```mermaid
flowchart LR
  dev["Local<br/>npm run dev<br/>.env.local"] -->|git push branch| gh[GitHub]
  gh -->|any branch| prev["Vercel Preview<br/>(protected)"]
  gh -->|main| prod["Vercel Production<br/>(protected)"]
  gh -->|pull request| sonar["SonarCloud<br/>quality gate"]
  dev -->|"supabase db push<br/>(new migration)"| db[("Supabase<br/>one database")]
  prev --> db
  prod --> db
  dev -->|"paste seed.sql<br/>in SQL Editor"| db
```

- There is **one database** shared by local, previews and production. A migration or a seed reload affects all of them at once, so schema changes must stay compatible with the code that is already deployed.
- Production builds from `main`. Every other branch gets a preview URL.
- Apply a migration with `npx supabase db push --remote="$DATABASE_URL"` (run `--dry-run` first). Reloading the seed empties every table.

## Code quality (SonarCloud)

SonarCloud (project `paulos1375_CRM_rebuild_forkA`) analyses the code of every pull request and shows its quality gate as the check "SonarCloud Code Analysis" next to the Vercel check. It runs on GitHub, so nothing is installed locally and there is no configuration file in the repository.

- The gate that has failed us is **duplication on new code** (limit 3%) and the **security and reliability ratings**. Typical findings: an unhandled promise, a regular expression that can backtrack badly, plain `http://` in a test, a redirect built from user input.
- A failed gate is fixed in the same pull request, in the code or by sharing code, for example the helpers in `scripts/lib/e2e-helpers.js` that exist to keep the browser tests under the duplication limit. It is not a reason to loosen the gate.
- Before asking for a merge, both checks (SonarCloud and Vercel) must pass. The details are on the SonarCloud page linked from the check.

## Commands

| Command | Does |
|---|---|
| `npm run dev` | Dev server on http://localhost:3000 |
| `npm run typecheck`, `npm run lint`, `npm test`, `npm run build` | The checks run before every commit |
| `node .claude/skills/playwright-skill/run.js scripts/e2e-<name>.js` | A browser test (needs the dev server and `.env.local`) |
