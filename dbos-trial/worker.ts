// DBOS trial worker (branch dbos-trial, plan item 18). A standalone process that registers one small workflow and
// runs whatever is queued on `trial_queue`. The Next.js app only enqueues (src/app/labs/dbos/actions.ts); this is
// the official two-process architecture of the DBOS guide for Next.js.
//
//   set -a; . ./.env.local; set +a
//   node dbos-trial/worker.ts
//
// The workflow itself is in src/lib/dbos-trial/workflow.ts, shared with the worker route.
import { DBOS } from "@dbos-inc/dbos-sdk";
import { TRIAL_QUEUE } from "../src/lib/dbos-trial/workflow.ts";

async function main() {
  DBOS.setConfig({
    name: "crm-dbos-trial",
    applicationVersion: "0.1.0",
    systemDatabaseUrl: process.env.DBOS_SYSTEM_DATABASE_URL ?? process.env.DATABASE_URL,
  });
  await DBOS.launch();
  await DBOS.registerQueue(TRIAL_QUEUE);
  console.log("DBOS trial worker listening on trial_queue...");
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
