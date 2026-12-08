import "server-only";
import { supabaseServer } from "../supabase/server";

export interface PropositionRow {
  id: number;
  name: string;
  active: boolean;
  /** How many opportunities use it. */
  used_by: number;
}

/** Every proposition, active ones first, then by name, with the number of opportunities using it. */
export async function getPropositionRows(): Promise<PropositionRow[]> {
  const { data, error } = await supabaseServer()
    .from("propositions")
    .select("id, name, active, usage:opportunity_propositions(count)")
    .limit(1000);
  if (error) throw new Error(error.message);
  return data
    .map((r) => ({
      id: r.id as number,
      name: r.name as string,
      active: r.active as boolean,
      used_by: Number((r.usage as { count: number }[] | null)?.[0]?.count ?? 0),
    }))
    .sort((a, b) => Number(b.active) - Number(a.active) || a.name.localeCompare(b.name, "en", { sensitivity: "base" }));
}

/** The unique index on the lowercased name is the backstop for two people adding the same name at once. */
const UNIQUE_VIOLATION = "23505";

/** Returns "duplicate" when a proposition with this name already exists. */
export async function insertProposition(name: string): Promise<"ok" | "duplicate"> {
  const { error } = await supabaseServer().from("propositions").insert({ name });
  if (error?.code === UNIQUE_VIOLATION) return "duplicate";
  if (error) throw new Error(error.message);
  return "ok";
}

/** Every proposition's id and name, active or not, for the duplicate check. */
export async function getPropositionNames(): Promise<{ id: number; name: string }[]> {
  const { data, error } = await supabaseServer().from("propositions").select("id, name").limit(1000);
  if (error) throw new Error(error.message);
  return data;
}

/** Returns "missing" when the proposition does not exist and "duplicate" when another one has this name. */
export async function renameProposition(id: number, name: string): Promise<"ok" | "missing" | "duplicate"> {
  const { data, error } = await supabaseServer().from("propositions").update({ name }).eq("id", id).select("id");
  if (error?.code === UNIQUE_VIOLATION) return "duplicate";
  if (error) throw new Error(error.message);
  return data.length > 0 ? "ok" : "missing";
}

/** Returns false when the proposition does not exist. Opportunities that use it keep it. */
export async function deactivateProposition(id: number): Promise<boolean> {
  const { data, error } = await supabaseServer().from("propositions").update({ active: false }).eq("id", id).select("id");
  if (error) throw new Error(error.message);
  return data.length > 0;
}
