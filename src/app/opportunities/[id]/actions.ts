"use server";

import { done, failed, fieldErrors, whoIsActing, type ActionResult } from "@/app/action-support";
import { getOpportunityDetail } from "@/lib/data/opportunity-detail";
import { applyOpportunityUpdate, getActivePropositions } from "@/lib/data/opportunity-writes";
import { getCompanyRef } from "@/lib/data/record-writes";
import { todayInAmsterdam } from "@/lib/domain/dates";
import { sanitizeFieldInputs } from "@/lib/domain/inputs";
import { companyChangeEntry } from "@/lib/domain/record-edits";
import { isUsableCompany } from "@/lib/domain/relations";
import { leavingWonImpact } from "@/lib/domain/projects";
import { planStageChange } from "@/lib/domain/stage-change";
import { getLeavingWonImpact } from "@/lib/data/projects";
import { processEngine } from "@/lib/process-engine";
import { gatedFields, isFilled } from "@/lib/domain/stage-gates";
import { trackedFieldChanges } from "@/lib/domain/tracked-changes";
import { STAGES, type GateField, type Stage } from "@/lib/domain/types";
import { validateName, validateOpportunityValues, type FieldError } from "@/lib/domain/validation";
import { isId } from "@/lib/domain/ids";
import { logActionError } from "@/lib/log-error";
import { text } from "@/lib/text";

/** Propositions can be chosen when active, or when the opportunity already uses them. */
async function unusableProposition(ids: number[] | undefined, existing: number[]): Promise<boolean> {
  if (!ids || ids.length === 0) return false;
  const allowed = new Set([...(await getActivePropositions()).map((p) => p.id), ...existing]);
  return ids.some((id) => !allowed.has(id));
}

/** Edits one or more fields in place. Stage and closing reason go through changeStage. */
export async function updateOpportunityField(id: number, raw: unknown): Promise<ActionResult> {
  try {
    if (!isId(id)) return failed(text.errors.invalid);
    const { values, errors } = sanitizeFieldInputs(raw);
    if (errors.length > 0) return fieldErrors(errors);
    if ("closing_reason" in values) return fieldErrors([{ field: "closing_reason", code: "invalid" }]);

    const [{ users, current }, detail] = await Promise.all([whoIsActing(), getOpportunityDetail(id)]);
    if (!detail) return failed(text.errors.notFound);
    const before = detail.fields;

    const problems: FieldError[] = [];
    if (values.name !== undefined) {
      const name = validateName(values.name);
      if (name.ok) values.name = name.value;
      else problems.push({ field: "name", code: name.code });
    }
    if (values.owner_id !== undefined && !users.some((u) => u.id === values.owner_id)) {
      problems.push({ field: "owner_id", code: "invalid" });
    }
    if (await unusableProposition(values.propositions, before.propositions)) {
      problems.push({ field: "propositions", code: "invalid" });
    }

    const merged = { ...before, ...values };
    // A requirement stays once met: a field the stage asks for cannot be emptied.
    const gated = new Set<string>(gatedFields(before.stage));
    for (const key of Object.keys(values)) {
      if (gated.has(key) && !isFilled(merged, key as GateField)) problems.push({ field: key, code: "required" });
    }
    if (problems.length > 0) return fieldErrors(problems);

    const invalid = validateOpportunityValues(merged, todayInAmsterdam()).errors;
    if (invalid.length > 0) return fieldErrors(invalid);

    const changed: Record<string, unknown> = {};
    for (const [key, value] of Object.entries(values)) {
      if (key === "propositions") continue;
      if (JSON.stringify(before[key as keyof typeof before]) !== JSON.stringify(value)) changed[key] = value;
    }
    const sorted = (ids: number[]) => JSON.stringify([...ids].sort((a, b) => a - b));
    const propositionsChanged = values.propositions !== undefined && sorted(values.propositions) !== sorted(before.propositions);
    if (Object.keys(changed).length === 0 && !propositionsChanged) return { status: "ok" };

    const userName = (userId: number) => users.find((u) => u.id === userId)?.name ?? "Unknown";
    await applyOpportunityUpdate({
      opportunityId: id,
      fields: changed,
      propositions: propositionsChanged ? values.propositions : undefined,
      timeline: trackedFieldChanges(before, merged, userName),
      actorId: current.id,
    });
    return done();
  } catch (error) {
    logActionError("updateOpportunityField", error);
    return failed(text.errors.saveFailed);
  }
}

/**
 * Moves the opportunity to another company. Its linked contacts stay linked, and the
 * change is logged on the opportunity's timeline (spec/02, Links and history).
 */
export async function changeOpportunityCompany(id: number, companyId: unknown): Promise<ActionResult> {
  try {
    if (!isId(id)) return failed(text.errors.invalid);
    if (!isId(companyId)) return fieldErrors([{ field: "company_id", code: "invalid" }]);
    const [{ current }, detail, target] = await Promise.all([whoIsActing(), getOpportunityDetail(id), getCompanyRef(companyId)]);
    if (!detail) return failed(text.errors.notFound);
    if (!target || !isUsableCompany(target)) return fieldErrors([{ field: "company_id", code: "invalid" }]);
    const entry = companyChangeEntry("opportunity", detail.company, { id: target.id, name: target.name });
    if (!entry) return { status: "ok" };

    await applyOpportunityUpdate({
      opportunityId: id,
      fields: { company_id: companyId },
      timeline: [entry],
      actorId: current.id,
    });
    return done();
  } catch (error) {
    logActionError("changeOpportunityCompany", error);
    return failed(text.errors.saveFailed);
  }
}

/**
 * Moves the opportunity to another stage. When fields are missing it answers
 * needs_input and changes nothing, so the dialog can ask for them (spec/02).
 */
export async function changeStage(id: number, target: string, raw: unknown, confirmed?: unknown): Promise<ActionResult> {
  try {
    if (!isId(id)) return failed(text.errors.invalid);
    if (!(STAGES as readonly string[]).includes(target)) return failed(text.errors.invalid);
    const { values, errors } = sanitizeFieldInputs(raw);
    if (errors.length > 0) return fieldErrors(errors);
    // The dialog only collects gate fields. Owner, name and priority change through updateOpportunityField, which logs them.
    delete values.owner_id;
    delete values.name;
    delete values.priority;

    const [{ current }, detail] = await Promise.all([whoIsActing(), getOpportunityDetail(id)]);
    if (!detail) return failed(text.errors.notFound);
    if (await unusableProposition(values.propositions, detail.fields.propositions)) {
      return fieldErrors([{ field: "propositions", code: "invalid" }]);
    }

    const plan = planStageChange(detail.fields, target as Stage, todayInAmsterdam(), values, {
      company_relationship: detail.company.relationship,
    });
    if (plan.status === "unchanged") return { status: "ok" };
    if (plan.status === "needs_input") return { status: "needs_input", missing: plan.missing };
    if (plan.status === "invalid") return fieldErrors(plan.errors);

    // Leaving Won suspends the project and cancels the running process, so it asks first, unless
    // there is nothing to lose (spec/11 rule 5).
    if (detail.fields.stage === "won" && target !== "won" && confirmed !== true) {
      const message = leavingWonImpact(await getLeavingWonImpact(id));
      if (message) return { status: "needs_confirmation", message };
    }

    // The process engine stores the change. Winning starts a project start process and leaving Won
    // cancels it, in the same transaction (spec/08 rules 1 and 12).
    const { propositions, ...fields } = plan.changes;
    const today = todayInAmsterdam();
    await processEngine.applyStageChange({
      opportunityId: id,
      opportunityName: plan.next.name,
      companyId: detail.fields.company_id,
      from: detail.fields.stage,
      to: target as Stage,
      fields,
      propositions,
      timeline: plan.timeline,
      promoteCompany: plan.promoteCompany,
      ownerId: plan.next.owner_id,
      today,
      actorId: current.id,
    });
    return done();
  } catch (error) {
    logActionError("changeStage", error);
    return failed(text.errors.saveFailed);
  }
}
