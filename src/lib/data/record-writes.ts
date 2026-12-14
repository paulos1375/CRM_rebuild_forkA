import "server-only";
import type { TimelineDraft } from "../domain/types";
import { rpcOutcome, type RpcOutcome } from "./processes";
import { supabaseServer } from "../supabase/server";

interface RecordUpdate {
  /** Only the keys present are updated. A null value clears the column. */
  fields: Record<string, unknown>;
  timeline: TimelineDraft[];
  actorId: number;
}

/** Applies a finished company edit in one transaction, see the edit_functions migration. */
export async function applyCompanyUpdate(companyId: number, update: RecordUpdate): Promise<void> {
  const { error } = await supabaseServer().rpc("apply_company_update", {
    p_company_id: companyId,
    p_fields: update.fields,
    p_timeline: update.timeline,
    p_actor: update.actorId,
  });
  if (error) throw new Error(error.message);
}

/** Applies a finished contact edit in one transaction, see the edit_functions migration. */
export async function applyContactUpdate(contactId: number, update: RecordUpdate): Promise<void> {
  const { error } = await supabaseServer().rpc("apply_contact_update", {
    p_contact_id: contactId,
    p_fields: update.fields,
    p_timeline: update.timeline,
    p_actor: update.actorId,
  });
  if (error) throw new Error(error.message);
}

export interface CompanyRef {
  id: number;
  name: string;
  archived: boolean;
}

export async function getCompanyRef(id: number): Promise<CompanyRef | null> {
  const { data, error } = await supabaseServer()
    .from("companies")
    .select("id, name, archived")
    .eq("id", id)
    .maybeSingle();
  if (error) throw new Error(error.message);
  return data;
}

/** The companies a record can be moved to: every company that is not archived, by name. */
export async function getCompanyChoices(): Promise<{ id: number; name: string; website: string | null }[]> {
  const { data, error } = await supabaseServer()
    .from("companies")
    .select("id, name, website")
    .eq("archived", false)
    .order("name")
    .limit(1000);
  if (error) throw new Error(error.message);
  return data;
}

/** The current values of a company that edits compare against, or null when it does not exist. */
export async function getCompanyForEdit(id: number) {
  const { data, error } = await supabaseServer()
    .from("companies")
    .select("id, name, relationship, owner_id")
    .eq("id", id)
    .maybeSingle();
  if (error) throw new Error(error.message);
  return data;
}

/** The current values of a contact that edits compare against, with its company, or null. */
export async function getContactForEdit(id: number) {
  const { data, error } = await supabaseServer()
    .from("contacts")
    .select("id, owner_id, company_id, company:companies(id, name)")
    .eq("id", id)
    .maybeSingle();
  if (error) throw new Error(error.message);
  return data as { id: number; owner_id: number; company_id: number | null; company: { id: number; name: string } | null } | null;
}

/** Removes the RFP flag of an opportunity. Refused while an RFP response runs, which the database guards. */
export async function clearRfpFlag(opportunityId: number, actorId: number): Promise<RpcOutcome> {
  const { error } = await supabaseServer().rpc("clear_rfp_flag", { p_opportunity_id: opportunityId, p_actor: actorId });
  return rpcOutcome(error);
}
