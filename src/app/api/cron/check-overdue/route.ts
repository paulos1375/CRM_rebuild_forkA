import type { NextRequest } from "next/server";
import { cronAuthorised } from "@/lib/cron-auth";
import { todayInAmsterdam } from "@/lib/domain/dates";
import { logActionError } from "@/lib/log-error";
import { processEngine } from "@/lib/process-engine";

/**
 * The daily overdue check (spec/08 rule 11). Vercel calls it on the schedule in vercel.json and sends
 * the CRON_SECRET environment variable as a bearer token. Without that variable it refuses every
 * request, so nobody can start it by guessing the address.
 */
export async function GET(request: NextRequest) {
  if (!cronAuthorised(request.headers.get("authorization"))) return new Response(null, { status: 401 });
  try {
    const escalated = await processEngine.checkOverdue(todayInAmsterdam());
    return Response.json({ escalated });
  } catch (error) {
    logActionError("checkOverdue", error);
    return new Response(null, { status: 500 });
  }
}
