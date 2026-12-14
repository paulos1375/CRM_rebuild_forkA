# DBOS trial

Branch `dbos-trial`, plan item 18 and `docs/07-process-engine.md`. A throwaway trial of DBOS Transact next to our
own process engine. Nothing here is used by the application and it is removed when the trial ends.

## Pieces

| File | What it is |
|---|---|
| `src/lib/dbos-trial/workflow.ts` | One small workflow: it waits for an answer, then thanks or sends a reminder through a step that fails twice first |
| `dbos-trial/worker.ts` | The worker as a plain Node process, for local runs: `set -a; . ./.env.local; set +a; node dbos-trial/worker.ts` |
| `src/app/api/dbos/route.ts` | The same worker as a function. A cron calls it; it runs for 50 seconds and shuts DBOS down. Needs the bearer token `CRON_SECRET` |
| `src/app/labs/dbos/` | The lab screen (`/labs/dbos`, not in the navigation): start a run, send the answer, see the steps. It only queues and reads |
| `dbos-trial/supabase-cron.sql` | The Supabase cron job that calls the route every minute |

DBOS keeps its state in the schema `dbos` of our Supabase database. `drop schema dbos cascade;` removes it.

## Testing on a Vercel preview (what only you can do)

Use one worker at a time: do not run the local worker while the cron is active, or both take work from the same queue.

1. **Push the branch.** Vercel builds a preview. Note its stable branch address in the Vercel dashboard
   (the form `<project>-git-dbos-trial-<team>.vercel.app`) and open `/labs/dbos` on it to check the page loads.
2. **Vercel, project settings.**
   - Environment variables, scope Preview: `DBOS_SYSTEM_DATABASE_URL` with the same value as the session
     pooler address you use for `DATABASE_URL` (the route and the screen read it), and `CRON_SECRET` if it is
     not set for Preview yet.
   - Deployment Protection, "Protection Bypass for Automation": turn it on and copy its secret.
3. **Supabase, Vault** (Dashboard, Database, Vault, or the SQL editor with `vault.create_secret`):
   - `dbos_cron_secret`, the same value as `CRON_SECRET`.
   - `vercel_bypass_secret`, the bypass secret from step 2.
4. **Supabase, extensions:** enable `pg_cron` and `pg_net`.
5. **Supabase, SQL editor:** put the preview host in `supabase-cron.sql` and run it.
6. **Try it:** on the preview, open `/labs/dbos` and start a run. Within a minute the cron calls the route and the
   run goes to "waiting". Send the answer, or wait 60 seconds for the reminder path. Starting two runs and
   waiting shows a run that outlives one call of the route (50 seconds) and is recovered by the next.
7. **If nothing happens:** read the two queries at the bottom of `supabase-cron.sql`. A status code 401 means
   a wrong secret, 401 from Vercel's own page or a redirect means the bypass header is missing or wrong.
8. **Stop it** with `select cron.unschedule('dbos-trial-worker');` when you have seen enough.

## What the trial found so far (14 Dec 2026, local)

- DBOS connects through the Supabase session pooler and creates its tables in its own schema.
- A killed worker is recovered on restart, the wait keeps its original deadline and no step runs twice.
- Retries and waiting for a message from outside work. The production build compiles and runs with DBOS.
- The worker route runs a window, shuts down, and the next call recovers what is still running.
- Not tested yet: the call from Supabase cron through Vercel's deployment protection, on the preview.
