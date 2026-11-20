import "server-only";
import type { OpportunityListRow } from "../opportunity-list";
import type { NextAction, Priority, Relationship, Stage } from "../domain/types";
import { supabaseServer } from "../supabase/server";

// The API returns at most 1000 rows per request, so bigger tables are read in pages.
const PAGE = 1000;

async function fetchAll<T>(
  fetchRange: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: { message: string } | null }>,
): Promise<T[]> {
  const all: T[] = [];
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await fetchRange(from, from + PAGE - 1);
    if (error) throw new Error(error.message);
    all.push(...(data ?? []));
    if (!data || data.length < PAGE) return all;
  }
}

interface OpportunityRecord {
  id: number;
  name: string;
  company_id: number;
  stage: Stage;
  priority: Priority;
  deal_value: number | string | null;
  expected_close_date: string | null;
  closed_date: string | null;
  owner_id: number;
  company: { name: string; relationship: Relationship };
  owner: { name: string; initials: string };
  next_action: NextAction | NextAction[] | null;
}

/** Every non-archived opportunity, with what the list needs to show. */
export async function getOpportunityListRows(): Promise<OpportunityListRow[]> {
  const db = supabaseServer();

  const records = await fetchAll<OpportunityRecord>((from, to) =>
    db
      .from("opportunities")
      .select(
        `id, name, company_id, stage, priority, deal_value, expected_close_date, closed_date, owner_id,
         company:companies(name, relationship),
         owner:app_users!opportunities_owner_id_fkey(name, initials),
         next_action:next_actions(type, due_date, note)`,
      )
      .eq("archived", false)
      .order("id")
      .range(from, to) as unknown as PromiseLike<{ data: OpportunityRecord[] | null; error: { message: string } | null }>,
  );

  const activity = await fetchAll<{ opportunity_id: number; created_at: string }>((from, to) =>
    db
      .from("timeline_entries")
      .select("opportunity_id, created_at")
      .not("opportunity_id", "is", null)
      .order("id")
      .range(from, to) as unknown as PromiseLike<{
      data: { opportunity_id: number; created_at: string }[] | null;
      error: { message: string } | null;
    }>,
  );

  const lastActivity = new Map<number, string>();
  for (const { opportunity_id, created_at } of activity) {
    const known = lastActivity.get(opportunity_id);
    if (!known || Date.parse(created_at) > Date.parse(known)) lastActivity.set(opportunity_id, created_at);
  }

  return records.map((r) => {
    const action = Array.isArray(r.next_action) ? (r.next_action[0] ?? null) : r.next_action;
    return {
      id: r.id,
      name: r.name,
      company_id: r.company_id,
      company_name: r.company.name,
      company_relationship: r.company.relationship,
      stage: r.stage,
      priority: r.priority,
      deal_value: r.deal_value === null ? null : Number(r.deal_value),
      expected_close_date: r.expected_close_date,
      closed_date: r.closed_date,
      owner_id: r.owner_id,
      owner_name: r.owner.name,
      owner_initials: r.owner.initials,
      next_action: action ? { type: action.type, due_date: action.due_date, note: action.note } : null,
      last_activity: lastActivity.get(r.id) ?? null,
    };
  });
}
