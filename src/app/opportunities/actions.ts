"use server";

import { revalidatePath } from "next/cache";
import type { CreateResult } from "@/lib/create-result";
import { createOpportunityRecord } from "@/lib/data/record-creates";
import { todayInAmsterdam } from "@/lib/domain/dates";
import { processEngine } from "@/lib/process-engine";
import { getCompanyRef } from "@/lib/data/record-writes";
import { getCurrentUser, getUsers } from "@/lib/data/users";
import { sanitizeNewOpportunity } from "@/lib/domain/record-creation";
import { isUsableCompany } from "@/lib/domain/relations";
import { logActionError } from "@/lib/log-error";
import { text } from "@/lib/text";

/**
 * Creates an opportunity in stage New. The company is an existing one that is not
 * archived, or a new one given by name only, created in the same step (spec/03).
 */
export async function createOpportunity(raw: unknown): Promise<CreateResult> {
  try {
    const users = await getUsers();
    const current = await getCurrentUser(users);
    const { values, errors } = sanitizeNewOpportunity(raw, current.id);
    if (errors.length > 0 || !values.name || !values.company) return { status: "error", errors };
    if (!users.some((u) => u.id === values.owner_id)) {
      return { status: "error", errors: [{ field: "owner_id", code: "invalid" }] };
    }
    if ("id" in values.company) {
      const company = await getCompanyRef(values.company.id);
      if (!isUsableCompany(company)) return { status: "error", errors: [{ field: "company_id", code: "invalid" }] };
    }
    const wantsRfp = typeof raw === "object" && raw !== null && (raw as Record<string, unknown>).rfp === true;
    if (wantsRfp) {
      // A formal RFP starts its RFP response in the same action. When a rule of the details is not met, nothing is created.
      const created = await processEngine.createRfpOpportunity({
        name: values.name,
        companyId: "id" in values.company ? values.company.id : null,
        newCompanyName: "newName" in values.company ? values.company.newName : null,
        ownerId: values.owner_id!,
        priority: values.priority!,
        actorId: current.id,
        today: todayInAmsterdam(),
        details: (raw as Record<string, unknown>).rfp_details,
      });
      if (created.ok && "id" in created) {
        revalidatePath("/", "layout");
        return { status: "ok", id: created.id };
      }
      if (!created.ok && created.code === "invalid_details") return { status: "error", errors: created.errors };
      return { status: "error", message: text.errors.saveFailed };
    }
    const id = await createOpportunityRecord({
      name: values.name,
      companyId: "id" in values.company ? values.company.id : null,
      newCompanyName: "newName" in values.company ? values.company.newName : null,
      ownerId: values.owner_id!,
      priority: values.priority!,
      actorId: current.id,
    });
    revalidatePath("/", "layout");
    return { status: "ok", id };
  } catch (error) {
    logActionError("createOpportunity", error);
    return { status: "error", message: text.errors.saveFailed };
  }
}
