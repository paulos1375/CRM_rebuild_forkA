import "server-only";
import type { ContactRole, NextAction, TimelineDraft } from "../domain/types";
import { supabaseServer } from "../supabase/server";
import type { RecordRef } from "./timeline";

export interface ApplyUpdate {
  opportunityId: number;
  /** Only the keys present are updated. A null value clears the column. */
  fields?: Record<string, unknown>;
  /** The full new proposition list, or undefined to leave it alone. */
  propositions?: number[];
  /** `undefined` leaves the next action alone, `null` removes it. */
  nextAction?: NextAction | null;
  timeline?: TimelineDraft[];
  promoteCompany?: boolean;
  actorId: number;
}

/** Applies a finished plan in one transaction, see the add_write_functions migration. */
export async function applyOpportunityUpdate(update: ApplyUpdate): Promise<void> {
  const { error } = await supabaseServer().rpc("apply_opportunity_update", {
    p_opportunity_id: update.opportunityId,
    p_fields: update.fields ?? {},
    p_propositions: update.propositions ?? null,
    p_set_next_action: update.nextAction !== undefined,
    p_next_action: update.nextAction ?? null,
    p_timeline: update.timeline ?? [],
    p_promote_company: update.promoteCompany ?? false,
    p_actor: update.actorId,
  });
  if (error) throw new Error(error.message);
}

export async function getActivePropositions(): Promise<{ id: number; name: string }[]> {
  const { data, error } = await supabaseServer()
    .from("propositions")
    .select("id, name")
    .eq("active", true)
    .order("name");
  if (error) throw new Error(error.message);
  return data;
}

export async function getEligibleContacts(
  companyId: number,
  opportunityId: number,
): Promise<{ id: number; name: string }[]> {
  const db = supabaseServer();
  const [{ data: contacts, error }, { data: links, error: linkError }] = await Promise.all([
    db.from("contacts").select("id, first_name, last_name").eq("company_id", companyId).eq("archived", false),
    db.from("opportunity_contacts").select("contact_id").eq("opportunity_id", opportunityId),
  ]);
  if (error || linkError) throw new Error((error ?? linkError)!.message);
  const linked = new Set(links.map((l) => l.contact_id));
  return contacts
    .filter((c) => !linked.has(c.id))
    .map((c) => ({ id: c.id, name: `${c.first_name} ${c.last_name}` }))
    .sort((a, b) => a.name.localeCompare(b.name, "en"));
}

export type WriteOutcome = { ok: true } | { ok: false; code: string };

/** Postgres error codes for the cases people can cause: duplicates and failed checks. */
function outcome(error: { code?: string; message: string } | null): WriteOutcome {
  return error ? { ok: false, code: error.code ?? "unknown" } : { ok: true };
}

export async function insertNote(record: RecordRef, noteText: string, authorId: number): Promise<WriteOutcome> {
  const { error } = await supabaseServer().rpc("add_note", {
    p_company_id: record.kind === "company" ? record.id : null,
    p_contact_id: record.kind === "contact" ? record.id : null,
    p_opportunity_id: record.kind === "opportunity" ? record.id : null,
    p_text: noteText,
    p_author: authorId,
  });
  return outcome(error);
}

/** Changes the text of a note, but only for its author. Returns false when nothing matched. */
export async function updateNoteText(noteId: number, noteText: string, authorId: number): Promise<boolean> {
  const { data, error } = await supabaseServer()
    .from("notes")
    .update({ text: noteText })
    .eq("id", noteId)
    .eq("author_id", authorId)
    .select("id");
  if (error) throw new Error(error.message);
  return data.length > 0;
}

/** Deletes a note and, through the foreign key, its timeline entry. Only for the author. */
export async function deleteNoteById(noteId: number, authorId: number): Promise<boolean> {
  const { data, error } = await supabaseServer()
    .from("notes")
    .delete()
    .eq("id", noteId)
    .eq("author_id", authorId)
    .select("id");
  if (error) throw new Error(error.message);
  return data.length > 0;
}

export async function insertContactLink(
  opportunityId: number,
  contactId: number,
  role: ContactRole,
): Promise<WriteOutcome> {
  const { error } = await supabaseServer()
    .from("opportunity_contacts")
    .insert({ opportunity_id: opportunityId, contact_id: contactId, role });
  return outcome(error);
}

export async function updateContactLinkRole(linkId: number, role: ContactRole): Promise<WriteOutcome> {
  const { error } = await supabaseServer().from("opportunity_contacts").update({ role }).eq("id", linkId);
  return outcome(error);
}

export async function deleteContactLink(linkId: number): Promise<WriteOutcome> {
  const { error } = await supabaseServer().from("opportunity_contacts").delete().eq("id", linkId);
  return outcome(error);
}

/** The company of a contact and whether it is archived. Null when the contact does not exist. */
export async function getContactLinkInfo(contactId: number): Promise<{ company_id: number | null; archived: boolean } | null> {
  const { data, error } = await supabaseServer().from("contacts").select("company_id, archived").eq("id", contactId).maybeSingle();
  if (error) throw new Error(error.message);
  return data;
}
