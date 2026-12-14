import { createHash } from "node:crypto";
import type { NextRequest } from "next/server";

// DBOS trial diagnostic (branch dbos-trial, removed with the trial). It reports the length and the first 8
// characters of the SHA-256 hash of two secrets of this deployment, never the secrets, so they can be compared with
// the Supabase Vault and the clipboard. Reading the host header makes the route dynamic.

function describe(value: string | undefined) {
  return value
    ? { present: true, length: value.length, hash8: createHash("sha256").update(value).digest("hex").slice(0, 8) }
    : { present: false, length: 0, hash8: null };
}

export function GET(request: NextRequest) {
  return Response.json({
    host: request.headers.get("host"),
    bypassSecretOfThisDeployment: describe(process.env.VERCEL_AUTOMATION_BYPASS_SECRET),
    cronSecretOfThisDeployment: describe(process.env.CRON_SECRET),
  });
}
