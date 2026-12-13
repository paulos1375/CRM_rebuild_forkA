"use server";

import { revalidatePath } from "next/cache";
import { fieldErrors, failed, whoIsActing, type ActionResult } from "@/app/action-support";
import { clearRfpFlag } from "@/lib/data/record-writes";
import { todayInAmsterdam } from "@/lib/domain/dates";
import { isId } from "@/lib/domain/ids";
import { logActionError } from "@/lib/log-error";
import { processEngine } from "@/lib/process-engine";
import type { RfpResult } from "@/lib/process-engine/engine";
import { text } from "@/lib/text";

// Server actions of the RFP response (spec/processes/process-rfp-response.md). Each one checks its input, lets the
// engine do the work and turns the engine's answer into a message.

function answer(result: RfpResult): ActionResult {
  if (result.ok) {
    revalidatePath("/", "layout");
    return { status: "ok" };
  }
  if (result.code === "invalid_details") return fieldErrors(result.errors);
  return failed(text.process.errors[result.code] ?? text.errors.saveFailed);
}

async function run(name: string, work: (actorId: number) => Promise<RfpResult>): Promise<ActionResult> {
  try {
    const { current } = await whoIsActing();
    return answer(await work(current.id));
  } catch (error) {
    logActionError(name, error);
    return failed(text.errors.saveFailed);
  }
}

/** Starts an RFP response on an open opportunity and sets its RFP flag (rules 2 and 5). The user acting becomes the owner. */
export async function startRfpResponseAction(opportunityId: unknown, details: unknown): Promise<ActionResult> {
  if (!isId(opportunityId)) return failed(text.errors.invalid);
  return run("startRfpResponse", (actor) => processEngine.startRfpResponse({ opportunityId, ownerId: actor, today: todayInAmsterdam(), details }, actor));
}

/** Changes the key dates of a running RFP response (rule 10). */
export async function changeKeyDatesAction(processId: unknown, details: unknown): Promise<ActionResult> {
  if (!isId(processId)) return failed(text.errors.invalid);
  return run("changeKeyDates", (actor) => processEngine.changeKeyDates(processId, details, todayInAmsterdam(), actor));
}

/** Removes the RFP flag, which is refused while an RFP response runs (rule 4). */
export async function clearRfpFlagAction(opportunityId: unknown): Promise<ActionResult> {
  if (!isId(opportunityId)) return failed(text.errors.invalid);
  return run("clearRfpFlag", (actor) => clearRfpFlag(opportunityId, actor));
}
