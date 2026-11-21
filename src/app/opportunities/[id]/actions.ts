"use server";

import { revalidatePath } from "next/cache";
import { getOpportunityDetail } from "@/lib/data/opportunity-detail";
import { createContactRecord } from "@/lib/data/record-creates";
import { getCompanyRef } from "@/lib/data/record-writes";
import {
  applyOpportunityUpdate,
  deleteContactLink,
  getActivePropositions,
  getContactLinkInfo,
  insertContactLink,
  updateContactLinkRole,
} from "@/lib/data/opportunity-writes";
import { getCurrentUser, getUsers } from "@/lib/data/users";
import { todayInAmsterdam } from "@/lib/domain/dates";
import { sanitizeFieldInputs } from "@/lib/domain/inputs";
import {
  completeNextAction as buildCompletedEntry,
  nextActionChange,
  validateNextAction,
} from "@/lib/domain/next-action";
import { sanitizeNewContact } from "@/lib/domain/record-creation";
import { companyChangeEntry } from "@/lib/domain/record-edits";
import { canLinkContact, isUsableCompany } from "@/lib/domain/relations";
import { planStageChange } from "@/lib/domain/stage-change";
import { gatedFields, isFilled } from "@/lib/domain/stage-gates";
import { trackedFieldChanges } from "@/lib/domain/tracked-changes";
import {
  CONTACT_ROLES,
  NEXT_ACTION_TYPES,
  STAGES,
  type ContactRole,
  type GateField,
  type NextAction,
  type Stage,
} from "@/lib/domain/types";
import { validateName, validateOpportunityValues, type FieldError } from "@/lib/domain/validation";
import { text } from "@/lib/text";

export type ActionResult =
  | { status: "ok" }
  | { status: "error"; message?: string; errors?: FieldError[] }
  | { status: "needs_input"; missing: GateField[] };

const failed = (message: string): ActionResult => ({ status: "error", message });
const fieldErrors = (errors: FieldError[]): ActionResult => ({ status: "error", errors });

function done(): ActionResult {
  revalidatePath("/", "layout");
  return { status: "ok" };
}

async function whoIsActing() {
  const users = await getUsers();
  return { users, current: await getCurrentUser(users) };
}

/** Propositions can be chosen when active, or when the opportunity already uses them. */
async function unusableProposition(ids: number[] | undefined, existing: number[]): Promise<boolean> {
  if (!ids || ids.length === 0) return false;
  const allowed = new Set([...(await getActivePropositions()).map((p) => p.id), ...existing]);
  return ids.some((id) => !allowed.has(id));
}

/** Edits one or more fields in place. Stage and closing reason go through changeStage. */
export async function updateOpportunityField(id: number, raw: unknown): Promise<ActionResult> {
  try {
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
  } catch {
    return failed(text.errors.saveFailed);
  }
}

/**
 * Moves the opportunity to another company. Its linked contacts stay linked, and the
 * change is logged on the opportunity's timeline (spec/02, Links and history).
 */
export async function changeOpportunityCompany(id: number, companyId: unknown): Promise<ActionResult> {
  try {
    if (typeof companyId !== "number" || !Number.isInteger(companyId) || companyId < 1) {
      return fieldErrors([{ field: "company_id", code: "invalid" }]);
    }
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
  } catch {
    return failed(text.errors.saveFailed);
  }
}

/**
 * Moves the opportunity to another stage. When fields are missing it answers
 * needs_input and changes nothing, so the dialog can ask for them (spec/02).
 */
export async function changeStage(id: number, target: string, raw: unknown): Promise<ActionResult> {
  try {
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

    const { propositions, ...fields } = plan.changes;
    await applyOpportunityUpdate({
      opportunityId: id,
      fields,
      propositions,
      timeline: plan.timeline,
      promoteCompany: plan.promoteCompany,
      actorId: current.id,
    });
    return done();
  } catch {
    return failed(text.errors.saveFailed);
  }
}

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
  } catch {
    return failed(text.errors.saveFailed);
  }
}

/** Completes the next action with an optional outcome note. A new one is not required. */
export async function completeNextAction(id: number, outcome: string | null): Promise<ActionResult> {
  try {
    const [{ current }, detail] = await Promise.all([whoIsActing(), getOpportunityDetail(id)]);
    if (!detail) return failed(text.errors.notFound);
    if (!detail.nextAction) return { status: "ok" };

    const entry = buildCompletedEntry(detail.nextAction, typeof outcome === "string" ? outcome : null);
    await applyOpportunityUpdate({ opportunityId: id, nextAction: null, timeline: [entry], actorId: current.id });
    return done();
  } catch {
    return failed(text.errors.saveFailed);
  }
}

function isRole(value: unknown): value is ContactRole {
  return typeof value === "string" && (CONTACT_ROLES as readonly string[]).includes(value);
}

/** Links an existing contact of the opportunity's own company. */
export async function linkContact(opportunityId: number, contactId: number, role: unknown): Promise<ActionResult> {
  try {
    if (!isRole(role) || !Number.isInteger(contactId)) return failed(text.errors.invalid);
    const detail = await getOpportunityDetail(opportunityId);
    if (!detail) return failed(text.errors.notFound);
    const contact = await getContactLinkInfo(contactId);
    if (!contact) return failed(text.errors.notFound);
    if (!canLinkContact(contact.company_id, detail.company.id, contact.archived)) {
      return failed(contact.archived ? text.errors.archivedContact : text.errors.wrongCompany);
    }
    const result = await insertContactLink(opportunityId, contactId, role);
    if (result.ok) return done();
    return failed(result.code === "23505" ? text.errors.alreadyLinked : text.errors.saveFailed);
  } catch {
    return failed(text.errors.saveFailed);
  }
}

/**
 * Creates a contact with only a first and last name and links it, in one step. The new
 * contact joins the opportunity's own company (spec/03, Creating records).
 */
export async function createAndLinkContact(opportunityId: number, raw: unknown, role: unknown): Promise<ActionResult> {
  try {
    if (!isRole(role)) return failed(text.errors.invalid);
    const input = typeof raw === "object" && raw !== null ? (raw as Record<string, unknown>) : {};
    const [{ current }, detail] = await Promise.all([whoIsActing(), getOpportunityDetail(opportunityId)]);
    if (!detail) return failed(text.errors.notFound);
    if (!isUsableCompany(detail.company)) return failed(text.errors.wrongCompany);
    const { values, errors } = sanitizeNewContact(
      { first_name: input.first_name, last_name: input.last_name, company_id: detail.company.id },
      current.id,
    );
    if (errors.length > 0) return fieldErrors(errors);
    await createContactRecord(values, current.id, { opportunityId, role });
    return done();
  } catch {
    return failed(text.errors.saveFailed);
  }
}

export async function changeContactRole(linkId: number, role: unknown): Promise<ActionResult> {
  try {
    if (!isRole(role)) return failed(text.errors.invalid);
    return (await updateContactLinkRole(linkId, role)).ok ? done() : failed(text.errors.saveFailed);
  } catch {
    return failed(text.errors.saveFailed);
  }
}

/** Only a person unlinks a contact. The application never does it on its own. */
export async function unlinkContact(linkId: number): Promise<ActionResult> {
  try {
    return (await deleteContactLink(linkId)).ok ? done() : failed(text.errors.saveFailed);
  } catch {
    return failed(text.errors.saveFailed);
  }
}
