import "server-only";
import type { ContactRole } from "../domain/types";
import { supabaseServer } from "../supabase/server";

const MAX_ROWS = 1000;

/** Creates a company and its "created" entry in one transaction. Returns the new id. */
export async function createCompanyRecord(fields: Record<string, unknown>, actorId: number): Promise<number> {
  const { data, error } = await supabaseServer().rpc("create_company", { p_fields: fields, p_actor: actorId });
  if (error) throw new Error(error.message);
  return data as number;
}

/** Creates a contact, optionally linking it to an opportunity in the same transaction. */
export async function createContactRecord(
  fields: Record<string, unknown>,
  actorId: number,
  link?: { opportunityId: number; role: ContactRole },
): Promise<number> {
  const { data, error } = await supabaseServer().rpc("create_contact", {
    p_fields: fields,
    p_actor: actorId,
    p_link_opportunity: link?.opportunityId ?? null,
    p_link_role: link?.role ?? null,
  });
  if (error) throw new Error(error.message);
  return data as number;
}

/** Creates an opportunity in stage New, together with a new company when `newCompanyName` is given. */
export async function createOpportunityRecord(input: {
  name: string;
  companyId: number | null;
  newCompanyName: string | null;
  ownerId: number;
  priority: string;
  actorId: number;
}): Promise<number> {
  const { data, error } = await supabaseServer().rpc("create_opportunity", {
    p_name: input.name,
    p_company_id: input.companyId,
    p_new_company_name: input.newCompanyName,
    p_owner: input.ownerId,
    p_priority: input.priority,
    p_actor: input.actorId,
  });
  if (error) throw new Error(error.message);
  return data as number;
}

/** Every company, archived ones too, for the duplicate warning and the suggestions. */
export async function getAllCompanyNames(): Promise<{ id: number; name: string; archived: boolean; website: string | null }[]> {
  const { data, error } = await supabaseServer().from("companies").select("id, name, archived, website").limit(MAX_ROWS);
  if (error) throw new Error(error.message);
  return data;
}

/** Every contact that has an email, for the duplicate warning. */
export async function getContactEmails(): Promise<{ id: number; name: string; email: string | null }[]> {
  const { data, error } = await supabaseServer()
    .from("contacts")
    .select("id, first_name, last_name, email")
    .not("email", "is", null)
    .limit(MAX_ROWS);
  if (error) throw new Error(error.message);
  return data.map((c) => ({ id: c.id, name: `${c.first_name} ${c.last_name}`, email: c.email }));
}
