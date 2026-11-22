"use server";

import { revalidatePath } from "next/cache";
import type { CreateResult } from "@/lib/create-result";
import { createContactRecord, getContactEmails } from "@/lib/data/record-creates";
import { getCompanyRef } from "@/lib/data/record-writes";
import { getCurrentUser, getUsers } from "@/lib/data/users";
import { findDuplicateContacts, sanitizeNewContact } from "@/lib/domain/record-creation";
import { isUsableCompany } from "@/lib/domain/relations";
import { logActionError } from "@/lib/log-error";
import { text } from "@/lib/text";

/** Existing contacts with the same email, for the warning while typing. It never blocks anything. */
export async function findContactMatches(email: unknown): Promise<{ id: number; name: string }[]> {
  try {
    if (typeof email !== "string" || email.trim() === "") return [];
    return findDuplicateContacts(email, await getContactEmails()).map(({ id, name }) => ({ id, name }));
  } catch (error) {
    logActionError("findContactMatches", error);
    return [];
  }
}

/** Creates a contact. The company, when given, must exist and not be archived. */
export async function createContact(raw: unknown): Promise<CreateResult> {
  try {
    const users = await getUsers();
    const current = await getCurrentUser(users);
    const { values, errors } = sanitizeNewContact(raw, current.id);
    if (errors.length > 0) return { status: "error", errors };
    if (!users.some((u) => u.id === values.owner_id)) {
      return { status: "error", errors: [{ field: "owner_id", code: "invalid" }] };
    }
    if (values.company_id !== undefined && values.company_id !== null) {
      const company = await getCompanyRef(values.company_id);
      if (!isUsableCompany(company)) return { status: "error", errors: [{ field: "company_id", code: "invalid" }] };
    }
    const id = await createContactRecord(values, current.id);
    revalidatePath("/", "layout");
    return { status: "ok", id };
  } catch (error) {
    logActionError("createContact", error);
    return { status: "error", message: text.errors.saveFailed };
  }
}
