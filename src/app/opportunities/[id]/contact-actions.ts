"use server";

import { done, failed, fieldErrors, whoIsActing, type ActionResult } from "@/app/action-support";
import { getOpportunityDetail } from "@/lib/data/opportunity-detail";
import {
  deleteContactLink,
  getContactLinkInfo,
  insertContactLink,
  updateContactLinkRole,
} from "@/lib/data/opportunity-writes";
import { createContactRecord } from "@/lib/data/record-creates";
import { sanitizeNewContact } from "@/lib/domain/record-creation";
import { canLinkContact, isUsableCompany } from "@/lib/domain/relations";
import { CONTACT_ROLES, type ContactRole } from "@/lib/domain/types";
import { isId } from "@/lib/domain/ids";
import { logActionError } from "@/lib/log-error";
import { text } from "@/lib/text";

function isRole(value: unknown): value is ContactRole {
  return typeof value === "string" && (CONTACT_ROLES as readonly string[]).includes(value);
}

/** Links an existing contact of the opportunity's own company. */
export async function linkContact(opportunityId: number, contactId: number, role: unknown): Promise<ActionResult> {
  try {
    if (!isRole(role) || !isId(opportunityId) || !isId(contactId)) return failed(text.errors.invalid);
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
  } catch (error) {
    logActionError("linkContact", error);
    return failed(text.errors.saveFailed);
  }
}

/**
 * Creates a contact with only a first and last name and links it, in one step. The new
 * contact joins the opportunity's own company (spec/03, Creating records).
 */
export async function createAndLinkContact(opportunityId: number, raw: unknown, role: unknown): Promise<ActionResult> {
  try {
    if (!isId(opportunityId)) return failed(text.errors.invalid);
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
  } catch (error) {
    logActionError("createAndLinkContact", error);
    return failed(text.errors.saveFailed);
  }
}

export async function changeContactRole(linkId: number, role: unknown): Promise<ActionResult> {
  try {
    if (!isId(linkId)) return failed(text.errors.invalid);
    if (!isRole(role)) return failed(text.errors.invalid);
    return (await updateContactLinkRole(linkId, role)).ok ? done() : failed(text.errors.saveFailed);
  } catch (error) {
    logActionError("changeContactRole", error);
    return failed(text.errors.saveFailed);
  }
}

/** Only a person unlinks a contact. The application never does it on its own. */
export async function unlinkContact(linkId: number): Promise<ActionResult> {
  try {
    if (!isId(linkId)) return failed(text.errors.invalid);
    return (await deleteContactLink(linkId)).ok ? done() : failed(text.errors.saveFailed);
  } catch (error) {
    logActionError("unlinkContact", error);
    return failed(text.errors.saveFailed);
  }
}
