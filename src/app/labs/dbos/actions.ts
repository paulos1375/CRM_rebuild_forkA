"use server";

import { DBOSClient } from "@dbos-inc/dbos-sdk";

// DBOS trial (branch dbos-trial, plan item 18). The app only enqueues and reads: the worker in dbos-trial/worker.ts
// runs the workflow. Everything on this screen comes from DBOS itself, not from our process tables.

export interface TrialRun {
  id: string;
  status: string;
  createdAt: number;
  completedAt: number | null;
  label: string;
  stage: string | null;
}

export interface TrialStep {
  order: number;
  name: string;
  output: string | null;
  error: string | null;
  startedAt: number | null;
  completedAt: number | null;
}

const KEY = /^[A-Za-z0-9-]{8,64}$/;

async function withClient<T>(work: (client: DBOSClient) => Promise<T>): Promise<T> {
  const systemDatabaseUrl = process.env.DBOS_SYSTEM_DATABASE_URL ?? process.env.DATABASE_URL;
  if (!systemDatabaseUrl) throw new Error("No database URL for DBOS");
  const client = await DBOSClient.create({ systemDatabaseUrl, applicationName: "crm-dbos-trial" });
  try {
    return await work(client);
  } finally {
    await client.destroy();
  }
}

/** Starts a run that waits `waitSeconds` for an answer. */
export async function startRun(label: unknown, waitSeconds: unknown): Promise<{ id: string }> {
  const text = typeof label === "string" && label.trim() !== "" ? label.trim().slice(0, 60) : "Trial run";
  const wait = typeof waitSeconds === "number" && Number.isFinite(waitSeconds) ? Math.min(Math.max(Math.round(waitSeconds), 5), 600) : 60;
  return withClient(async (client) => {
    const handle = await client.enqueue({ workflowName: "trialWorkflow", queueName: "trial_queue" }, text, wait);
    return { id: handle.workflowID };
  });
}

export async function listRuns(): Promise<TrialRun[]> {
  return withClient(async (client) => {
    const rows = await client.listWorkflows({ workflowName: "trialWorkflow", sortDesc: true, limit: 15, loadInput: true });
    return Promise.all(
      rows.map(async (row) => {
        let stage: string | null = null;
        try {
          stage = await client.getEvent<string>(row.workflowID, "stage", 0);
        } catch {
          stage = null;
        }
        return {
          id: row.workflowID,
          status: row.status,
          createdAt: row.createdAt,
          completedAt: row.completedAt ?? null,
          label: typeof row.input?.[0] === "string" ? row.input[0] : "",
          stage,
        };
      }),
    );
  });
}

export async function runSteps(key: unknown): Promise<TrialStep[]> {
  if (typeof key !== "string" || !KEY.test(key)) return [];
  return withClient(async (client) => {
    const steps = (await client.listWorkflowSteps(key)) ?? [];
    return steps.map((s) => ({
      order: s.functionID,
      name: s.name,
      output: s.output === undefined || s.output === null ? null : JSON.stringify(s.output),
      error: s.error ? s.error.message : null,
      startedAt: s.startedAtEpochMs ?? null,
      completedAt: s.completedAtEpochMs ?? null,
    }));
  });
}

/** Sends the message the workflow is waiting for. The idempotency key makes a double click count once. */
export async function sendAnswer(key: unknown): Promise<void> {
  if (typeof key !== "string" || !KEY.test(key)) return;
  await withClient((client) => client.send(key, "yes", "answer", `answer-${key}`));
}

export async function cancelRun(key: unknown): Promise<void> {
  if (typeof key !== "string" || !KEY.test(key)) return;
  await withClient((client) => client.cancelWorkflow(key));
}
