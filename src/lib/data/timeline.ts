import "server-only";
import type { TimelineEntryType } from "../domain/types";
import { supabaseServer } from "../supabase/server";
import { fetchAll } from "./fetch-all";

/** Every record that has a timeline and can have notes. */
export type RecordKind = "company" | "contact" | "opportunity";
export interface RecordRef {
  kind: RecordKind;
  id: number;
}

const COLUMN: Record<RecordKind, "company_id" | "contact_id" | "opportunity_id"> = {
  company: "company_id",
  contact: "contact_id",
  opportunity: "opportunity_id",
};

export interface TimelineItem {
  id: number;
  entry_type: TimelineEntryType;
  detail: string | null;
  created_at: string;
  actor_name: string | null;
  /** Set for entries of type note. The text is read from the note itself. */
  note: { id: number; text: string; author_id: number; created_at: string; updated_at: string } | null;
}

/** The timeline of one record, newest first. It holds that record's own entries only. */
export async function getTimeline(ref: RecordRef): Promise<TimelineItem[]> {
  const { data, error } = await supabaseServer()
    .from("timeline_entries")
    .select(
      `id, entry_type, detail, created_at,
       actor:app_users(name),
       note:notes(id, text, author_id, created_at, updated_at)`,
    )
    .eq(COLUMN[ref.kind], ref.id)
    .order("created_at", { ascending: false })
    .order("id", { ascending: false });
  if (error) throw new Error(`Could not load the timeline: ${error.message}`);

  return (data ?? []).map((e) => {
    const row = e as unknown as {
      id: number;
      entry_type: TimelineEntryType;
      detail: string | null;
      created_at: string;
      actor: { name: string } | null;
      note: TimelineItem["note"];
    };
    return {
      id: row.id,
      entry_type: row.entry_type,
      detail: row.detail,
      created_at: row.created_at,
      actor_name: row.actor?.name ?? null,
      note: row.note,
    };
  });
}

/** The newest timeline timestamp per record of one kind. Used for "Last activity" in lists. */
export async function getLastActivity(kind: RecordKind): Promise<Map<number, string>> {
  const column = COLUMN[kind];
  const entries = await fetchAll<Record<string, number | string>>((from, to) =>
    supabaseServer()
      .from("timeline_entries")
      .select(`${column}, created_at`)
      .not(column, "is", null)
      .order("id")
      .range(from, to) as unknown as PromiseLike<{
      data: Record<string, number | string>[] | null;
      error: { message: string } | null;
    }>,
  );

  const newest = new Map<number, string>();
  for (const entry of entries) {
    const id = entry[column] as number;
    const created = entry.created_at as string;
    const known = newest.get(id);
    if (!known || Date.parse(created) > Date.parse(known)) newest.set(id, created);
  }
  return newest;
}
