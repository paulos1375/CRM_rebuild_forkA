// DBOS trial worker (branch dbos-trial, plan item 18). A standalone process that registers one small workflow and
// runs whatever is queued on `trial_queue`. The Next.js app only enqueues (src/app/labs/dbos/actions.ts); this is
// the official two-process architecture of the DBOS guide for Next.js.
//
//   set -a; . ./.env.local; set +a
//   node dbos-trial/worker.ts
//
// The workflow has a waiting step: it waits for the message "answer" for a number of seconds. With an answer it
// thanks; without one it sends a reminder through a step that fails twice before it works, to show retries.
import { DBOS } from "@dbos-inc/dbos-sdk";

const attempts = new Map<string, number>();

async function register(label: string): Promise<string> {
  DBOS.logger.info(`Trial run registered: ${label}`);
  return label;
}

async function thank(): Promise<string> {
  return "thanked";
}

/** A reminder service that is busy for the first two attempts of a run. */
async function sendReminder(): Promise<string> {
  const id = DBOS.workflowID ?? "unknown";
  const attempt = (attempts.get(id) ?? 0) + 1;
  attempts.set(id, attempt);
  if (attempt < 3) throw new Error(`Reminder service busy (attempt ${attempt})`);
  return `reminder sent after ${attempt} attempts`;
}

async function trialWorkflowFn(label: string, waitSeconds: number): Promise<string> {
  await DBOS.runStep(() => register(label), { name: "register" });
  await DBOS.setEvent("stage", "waiting");
  const answer = await DBOS.recv<string>("answer", waitSeconds);
  let outcome: string;
  if (answer !== null) {
    outcome = await DBOS.runStep(() => thank(), { name: "thank" });
  } else {
    outcome = await DBOS.runStep(() => sendReminder(), { name: "remind", retriesAllowed: true, maxAttempts: 5, intervalSeconds: 1, backoffRate: 2 });
  }
  await DBOS.setEvent("stage", "done");
  return outcome;
}

DBOS.registerWorkflow(trialWorkflowFn, { name: "trialWorkflow" });

async function main() {
  DBOS.setConfig({
    name: "crm-dbos-trial",
    applicationVersion: "0.1.0",
    systemDatabaseUrl: process.env.DBOS_SYSTEM_DATABASE_URL ?? process.env.DATABASE_URL,
  });
  await DBOS.launch();
  await DBOS.registerQueue("trial_queue");
  console.log("DBOS trial worker listening on trial_queue...");
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
