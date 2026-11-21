import "server-only";
import type { Relationship, Stage, TimelineDraft } from "../domain/types";
import { text } from "../text";
import { supabaseServer } from "../supabase/server";

export type ArchivableRecord = "company" | "contact" | "opportunity";

/** What the archive rules need to know about a record. */
export interface ArchiveState {
  archived: boolean;
  /** Companies: their opportunities. */
  opportunities: { id: number; stage: Stage; archived: boolean }[];
  /** Opportunities: stage and whether the company is archived. */
  stage: Stage | null;
  companyArchived: boolean;
}

export async function getArchiveState(record: ArchivableRecord, id: number): Promise<ArchiveState | null> {
  const db = supabaseServer();
  const empty = { opportunities: [], stage: null, companyArchived: false };
  if (record === "company") {
    const { data, error } = await db
      .from("companies")
      .select("archived, opportunities(id, stage, archived)")
      .eq("id", id)
      .maybeSingle();
    if (error) throw new Error(error.message);
    return data ? { ...empty, archived: data.archived, opportunities: data.opportunities as ArchiveState["opportunities"] } : null;
  }
  if (record === "contact") {
    const { data, error } = await db.from("contacts").select("archived").eq("id", id).maybeSingle();
    if (error) throw new Error(error.message);
    return data ? { ...empty, archived: data.archived } : null;
  }
  const { data, error } = await db
    .from("opportunities")
    .select("archived, stage, company:companies(archived)")
    .eq("id", id)
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (!data) return null;
  const company = Array.isArray(data.company) ? data.company[0] : data.company;
  return { ...empty, archived: data.archived, stage: data.stage as Stage, companyArchived: company?.archived ?? false };
}

export type ArchiveOutcome = "ok" | "company_has_open_opportunities" | "company_archived";

/** Archives or restores a record and stores its timeline entry, see the archive_functions migration. */
export async function setRecordArchived(
  record: ArchivableRecord,
  id: number,
  archived: boolean,
  timeline: TimelineDraft[],
  actorId: number,
): Promise<ArchiveOutcome> {
  const { error } = await supabaseServer().rpc("set_record_archived", {
    p_record: record,
    p_id: id,
    p_archived: archived,
    p_timeline: timeline,
    p_actor: actorId,
  });
  if (!error) return "ok";
  if (error.message === "company_has_open_opportunities" || error.message === "company_archived") return error.message;
  throw new Error(error.message);
}

export interface ArchivedRow {
  id: number;
  title: string;
  /** The remaining columns, already formatted. */
  cells: string[];
}

interface Named {
  name: string;
}

/** Every archived record of one kind, by name, for the Archived views (spec/04). */
export async function getArchivedRows(record: ArchivableRecord): Promise<ArchivedRow[]> {
  const db = supabaseServer();
  const dash = "—";
  const one = <T>(value: T | T[] | null): T | null => (Array.isArray(value) ? (value[0] ?? null) : value);

  if (record === "company") {
    const { data, error } = await db
      .from("companies")
      .select("id, name, relationship, country, owner:app_users!companies_owner_id_fkey(name)")
      .eq("archived", true)
      .limit(1000);
    if (error) throw new Error(error.message);
    return data
      .map((r) => ({
        id: r.id as number,
        title: r.name as string,
        cells: [text.relationship[r.relationship as Relationship], (r.country as string | null) ?? dash, one(r.owner as Named | Named[] | null)?.name ?? dash],
      }))
      .sort(byTitle);
  }
  if (record === "contact") {
    const { data, error } = await db
      .from("contacts")
      .select("id, first_name, last_name, email, company:companies(name), owner:app_users!contacts_owner_id_fkey(name)")
      .eq("archived", true)
      .limit(1000);
    if (error) throw new Error(error.message);
    return data
      .map((r) => ({
        id: r.id as number,
        title: `${r.first_name} ${r.last_name}`,
        cells: [
          (r.email as string | null) ?? dash,
          one(r.company as Named | Named[] | null)?.name ?? dash,
          one(r.owner as Named | Named[] | null)?.name ?? dash,
        ],
      }))
      .sort(byTitle);
  }
  const { data, error } = await db
    .from("opportunities")
    .select("id, name, stage, company:companies(name), owner:app_users!opportunities_owner_id_fkey(name)")
    .eq("archived", true)
    .limit(1000);
  if (error) throw new Error(error.message);
  return data
    .map((r) => ({
      id: r.id as number,
      title: r.name as string,
      cells: [
        one(r.company as Named | Named[] | null)?.name ?? dash,
        text.stage[r.stage as Stage],
        one(r.owner as Named | Named[] | null)?.name ?? dash,
      ],
    }))
    .sort(byTitle);
}

function byTitle(a: ArchivedRow, b: ArchivedRow): number {
  return a.title.localeCompare(b.title, "en", { sensitivity: "base" }) || a.id - b.id;
}
