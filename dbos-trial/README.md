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

## What the trial found (14 Dec 2026)

Everything below was seen working, locally and on a Vercel preview with the Supabase cron.

- DBOS connects through the Supabase session pooler (port 5432) and creates its tables in its own schema `dbos`.
- A killed worker is recovered on restart, the wait keeps its original deadline and no step runs twice.
- Retries and waiting for a message from outside work. The production build compiles and runs with DBOS.
- The worker route runs a 50-second window, shuts DBOS down, and the next call recovers what is still running.
  A run that waits longer than one window is recovered by the next call.
- The Supabase cron (pg_cron and pg_net, once a minute) reaches the route through Vercel's deployment protection
  with the header `x-vercel-protection-bypass`. A run waits at most about a minute for its first step.

## What cost the evening (so it does not again)

1. **No line break in a secret.** `openssl rand -hex 32 | pbcopy` puts a newline on the clipboard. Vercel refuses the
   build (`INVALID_CRON_SECRET`) and a Vault value gets 66 instead of 64 characters. Use
   `openssl rand -hex 32 | tr -d '\n' | pbcopy; pbpaste | wc -c` and check the length.
2. **A Vercel bypass secret is shown once.** It cannot be read back, and a pasted value was not kept as typed. Do not copy
   secrets by hand: open `/labs/dbos/sync-secrets` on the preview, which writes the deployment's own bypass and cron
   secrets into the Vault and shows only lengths and hashes. `/labs/dbos/secret-check` shows the same hashes of the
   deployment, to compare with the Vault (`select name, length(decrypted_secret), left(encode(sha256(convert_to(decrypted_secret, 'UTF8')), 'hex'), 8) from vault.decrypted_secrets;`).
3. **Which bypass secret feeds the deployment.** With several secrets, Vercel injects only one as
   `VERCEL_AUTOMATION_BYPASS_SECRET`, the one marked as the environment variable.
4. **Rebuild after every change** of a variable or a bypass secret. A variable is only read by a new build, so push an
   empty commit.
5. **`DBOS_SYSTEM_DATABASE_URL` is the database connection string** (`postgresql://...@...pooler.supabase.com:5432/postgres`),
   not the project URL `https://<ref>.supabase.co`. The wrong value hangs until a timeout.
6. **Server actions are queued per page.** The trial page polls every 2 seconds, so a click on a button could wait
   behind the polls. Anything that must answer at once is a plain route.
7. **An old page after a rebuild** reports "Server Action ... was not found". Reload it.
8. **Where things are in the dashboards:** Vercel, project, Security, Deployment Protection (bypass secrets); Supabase,
   Integrations (Cron, Vault) and Database, Extensions (pg_net).

## Pausing and resuming the cron

```sql
select cron.alter_job(job_id := (select jobid from cron.job where jobname = 'dbos-trial-worker'), active := false); -- pause
select cron.alter_job(job_id := (select jobid from cron.job where jobname = 'dbos-trial-worker'), active := true);  -- resume
select cron.unschedule('dbos-trial-worker');                                                                        -- remove
```

## If DBOS becomes a real feature

Add `DBOS_SYSTEM_DATABASE_URL` to Production, merge the worker route and the workflow, redeploy, and point the cron at the
production address. The two diagnostic routes and the lab page are for the trial only.
