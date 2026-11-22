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

export async function insertProposition(name: string): Promise<void> {
  const { error } = await supabaseServer().from("propositions").insert({ name });
  if (error) throw new Error(error.message);
}

/** Returns false when the proposition does not exist. */
export async function renameProposition(id: number, name: string): Promise<boolean> {
  const { data, error } = await supabaseServer().from("propositions").update({ name }).eq("id", id).select("id");
  if (error) throw new Error(error.message);
  return data.length > 0;
}

/** Returns false when the proposition does not exist. Opportunities that use it keep it. */
export async function deactivateProposition(id: number): Promise<boolean> {
  const { data, error } = await supabaseServer().from("propositions").update({ active: false }).eq("id", id).select("id");
  if (error) throw new Error(error.message);
  return data.length > 0;
}
