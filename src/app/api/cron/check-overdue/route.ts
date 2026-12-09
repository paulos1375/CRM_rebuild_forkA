import { timingSafeEqual } from "node:crypto";
import type { NextRequest } from "next/server";
import { todayInAmsterdam } from "@/lib/domain/dates";
import { logActionError } from "@/lib/log-error";
import { processEngine } from "@/lib/process-engine";

/** True when the request carries `Authorization: Bearer <secret>`, compared without leaking timing. */
function authorised(header: string | null, secret: string): boolean {
  const given = Buffer.from(header ?? "");
  const wanted = Buffer.from(`Bearer ${secret}`);
  return given.length === wanted.length && timingSafeEqual(given, wanted);
}

/**
 * The daily overdue check (spec/08 rule 11). Vercel calls it on the schedule in vercel.json and sends
 * the CRON_SECRET environment variable as a bearer token. Without that variable it refuses every
 * request, so nobody can start it by guessing the address.
 */
export async function GET(request: NextRequest) {
  const secret = process.env.CRON_SECRET;
  if (!secret || !authorised(request.headers.get("authorization"), secret)) {
    return new Response(null, { status: 401 });
  }
  try {
    const escalated = await processEngine.checkOverdue(todayInAmsterdam());
    return Response.json({ escalated });
  } catch (error) {
    logActionError("checkOverdue", error);
    return new Response(null, { status: 500 });
  }
}
