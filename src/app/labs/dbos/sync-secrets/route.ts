import type { NextRequest } from "next/server";
import { syncSecretsToVault } from "../sync-secrets";

// DBOS trial (branch dbos-trial, removed with the trial). Opening this address on a preview copies the bypass and
// cron secrets of the deployment into the Supabase Vault, and shows a report without any secret value. It is a plain
// route and not a server action, because the actions of the trial page are queued behind its polling.
// Reading the host header makes the route dynamic.

export const maxDuration = 60;

export async function GET(request: NextRequest) {
  const report = await syncSecretsToVault();
  return Response.json({ host: request.headers.get("host"), report });
}
