"use server";

import { done, failed, fieldErrors, whoIsActing, type ActionResult } from "@/app/action-support";
import { getOpportunityDetail } from "@/lib/data/opportunity-detail";
import { applyOpportunityUpdate } from "@/lib/data/opportunity-writes";
import { completeNextAction as buildCompletedEntry, nextActionChange, validateNextAction, validateOutcomeNote } from "@/lib/domain/next-action";
import { NEXT_ACTION_TYPES, type NextAction } from "@/lib/domain/types";
import { isId } from "@/lib/domain/ids";
import { logActionError } from "@/lib/log-error";
import { text } from "@/lib/text";

function parseNextAction(raw: unknown): NextAction | "invalid" {
  if (typeof raw !== "object" || raw === null) return "invalid";
  const { type, due_date, note } = raw as Record<string, unknown>;
  if (typeof type !== "string" || !(NEXT_ACTION_TYPES as readonly string[]).includes(type)) return "invalid";
  if (typeof due_date !== "string") return "invalid";
  if (note !== null && note !== undefined && typeof note !== "string") return "invalid";
  const trimmed = typeof note === "string" ? note.trim() : "";
  return { type: type as NextAction["type"], due_date, note: trimmed === "" ? null : trimmed };
}

/** Adds, changes or (with null) removes the next action. */
export async function saveNextAction(id: number, raw: unknown): Promise<ActionResult> {
  try {
    if (!isId(id)) return failed(text.errors.invalid);
    let after: NextAction | null = null;
    if (raw !== null) {
      const parsed = parseNextAction(raw);
      if (parsed === "invalid") return fieldErrors([{ field: "type", code: "invalid" }]);
      const errors = validateNextAction(parsed);
      if (errors.length > 0) return fieldErrors(errors);
      after = parsed;
    }

    const [{ current }, detail] = await Promise.all([whoIsActing(), getOpportunityDetail(id)]);
    if (!detail) return failed(text.errors.notFound);
    const entry = nextActionChange(detail.nextAction, after);
    if (!entry) return { status: "ok" };

    await applyOpportunityUpdate({ opportunityId: id, nextAction: after, timeline: [entry], actorId: current.id });
    return done();
  } catch (error) {
    logActionError("saveNextAction", error);
    return failed(text.errors.saveFailed);
  }
}

/** Completes the next action with an optional outcome note. A new one is not required. */
export async function completeNextAction(id: number, outcome: string | null): Promise<ActionResult> {
  try {
    if (!isId(id)) return failed(text.errors.invalid);
    const outcomeErrors = validateOutcomeNote(typeof outcome === "string" ? outcome : null);
    if (outcomeErrors.length > 0) return fieldErrors(outcomeErrors);
    const [{ current }, detail] = await Promise.all([whoIsActing(), getOpportunityDetail(id)]);
    if (!detail) return failed(text.errors.notFound);
    if (!detail.nextAction) return { status: "ok" };

    const entry = buildCompletedEntry(detail.nextAction, typeof outcome === "string" ? outcome : null);
    await applyOpportunityUpdate({ opportunityId: id, nextAction: null, timeline: [entry], actorId: current.id });
    return done();
  } catch (error) {
    logActionError("completeNextAction", error);
    return failed(text.errors.saveFailed);
  }
}
