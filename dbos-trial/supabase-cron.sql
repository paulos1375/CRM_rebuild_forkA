-- DBOS trial (branch dbos-trial, plan item 18): the cron that calls the worker route every minute.
-- It is for the trial, not a migration: it holds the address of one deployment and reads its two secrets from
-- the Supabase Vault, so no secret is in this file. Read dbos-trial/README.md first.
--
-- Before running it:
--   1. Enable the extensions pg_cron and pg_net (Dashboard, Database, Extensions).
--   2. Create the two Vault secrets (README step 3).
--   3. Replace cmrrebuildforka-git-dbos-trial-paulos1375s-projects.vercel.app below with the host of the branch preview, without https://.

select cron.schedule(
  'dbos-trial-worker',
  '* * * * *',
  $$
  select net.http_get(
    url := 'https://cmrrebuildforka-git-dbos-trial-paulos1375s-projects.vercel.app/api/dbos',
    headers := jsonb_build_object(
      'Authorization', 'Bearer ' || (select decrypted_secret from vault.decrypted_secrets where name = 'dbos_cron_secret'),
      'x-vercel-protection-bypass', (select decrypted_secret from vault.decrypted_secrets where name = 'vercel_bypass_secret')
    ),
    timeout_milliseconds := 5000
  );
  $$
);

-- To look at what happened:
--   select * from cron.job_run_details order by start_time desc limit 10;      -- did the job run
--   select id, status_code, content, created from net._http_response order by created desc limit 10;  -- what the route answered
--
-- To stop it (do this when the trial is over):
--   select cron.unschedule('dbos-trial-worker');
