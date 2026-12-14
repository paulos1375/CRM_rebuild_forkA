import { DBOS } from "@dbos-inc/dbos-sdk";
import { after, type NextRequest } from "next/server";
import { cronAuthorised } from "@/lib/cron-auth";
import { TRIAL_QUEUE } from "@/lib/dbos-trial/workflow";
import { logActionError } from "@/lib/log-error";

// The DBOS worker as a function (branch dbos-trial, plan item 18). A cron (Supabase cron every minute, see
// dbos-trial/README.md) calls this route; it launches DBOS, runs what is queued or was cut short, and shuts DBOS
// down again after a window shorter than the function's limit. What is still running at that point recovers from
// its last completed step in the next call. It is the pattern of the DBOS guide for Vercel.

export const maxDuration = 60;

/** How long one call keeps the worker alive. It stays under maxDuration so DBOS can shut down in time. */
const WORK_WINDOW_MS = 50_000;

let launched: Promise<void> | null = null;
/** The calls in this instance that are using DBOS now, so the last one out shuts it down. */
let active = 0;

function launch(): Promise<void> {
  launched ??= (async () => {
    DBOS.setConfig({
      name: "crm-dbos-trial",
      applicationVersion: "0.1.0",
      systemDatabaseUrl: process.env.DBOS_SYSTEM_DATABASE_URL ?? process.env.DATABASE_URL,
    });
    await DBOS.launch();
    await DBOS.registerQueue(TRIAL_QUEUE);
  })();
  return launched;
}

async function workFor(windowMs: number): Promise<void> {
  const deadline = Date.now() + windowMs;
  while (Date.now() < deadline) {
    // Enqueued, delayed or still running: anything that is not finished keeps the worker alive.
    const open = await DBOS.listQueuedWorkflows({ queueName: TRIAL_QUEUE });
    if (open.length === 0) return;
    await new Promise((resolve) => setTimeout(resolve, 1000));
  }
}

export async function GET(request: NextRequest) {
  if (!cronAuthorised(request.headers.get("authorization"))) return new Response(null, { status: 401 });
  after(async () => {
    active++;
    try {
      await launch();
      await workFor(WORK_WINDOW_MS);
    } catch (error) {
      logActionError("dbosWorker", error);
      launched = null;
    } finally {
      active--;
      if (active === 0) {
        await DBOS.shutdown().catch((error) => logActionError("dbosShutdown", error));
        launched = null;
      }
    }
  });
  return Response.json({ started: true, windowMs: WORK_WINDOW_MS });
}
