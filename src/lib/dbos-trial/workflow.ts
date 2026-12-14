// The workflow of the DBOS trial (branch dbos-trial, plan item 18), shared by the local worker
// (dbos-trial/worker.ts) and the worker route (src/app/api/dbos/route.ts). Importing this file registers it.
//
// It waits for the message "answer" for a number of seconds. With an answer it thanks; without one it sends a
// reminder through a step that fails twice before it works, to show retries.
import { DBOS } from "@dbos-inc/dbos-sdk";

export const TRIAL_QUEUE = "trial_queue";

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
