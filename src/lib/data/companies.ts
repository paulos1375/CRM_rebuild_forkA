import "server-only";
import { isOpen } from "../domain/derived";
import type { NextAction, Relationship, Stage } from "../domain/types";
import type { CompanyListRow } from "../company-list";
import { supabaseServer } from "../supabase/server";
import { fetchAll } from "./fetch-all";
import { getLastActivity, getTimeline, type TimelineItem } from "./timeline";

export type CompanySize = "1_10" | "11_50" | "51_200" | "201_1000" | "1000_plus";

interface ListRecord {
  id: number;
  name: string;
  website: string | null;
  relationship: Relationship;
  country: string | null;
  owner_id: number;
  owner: { name: string; initials: string };
  opportunities: { stage: Stage; archived: boolean }[];
}

/** Every non-archived company, with what the list shows. */
export async function getCompanyListRows(): Promise<CompanyListRow[]> {
  const db = supabaseServer();
  const records = await fetchAll<ListRecord>((from, to) =>
    db
      .from("companies")
      .select(
        `id, name, website, relationship, country, owner_id,
         owner:app_users!companies_owner_id_fkey(name, initials),
         opportunities(stage, archived)`,
      )
      .eq("archived", false)
      .order("id")
      .range(from, to) as unknown as PromiseLike<{ data: ListRecord[] | null; error: { message: string } | null }>,
  );
  const lastActivity = await getLastActivity("company");

  return records.map((r) => ({
    id: r.id,
    name: r.name,
    website: r.website,
    relationship: r.relationship,
    country: r.country,
    owner_id: r.owner_id,
    owner_name: r.owner.name,
    owner_initials: r.owner.initials,
    open_opportunities: r.opportunities.filter((o) => !o.archived && isOpen(o.stage)).length,
    last_activity: lastActivity.get(r.id) ?? null,
  }));
}

export interface CompanyDetail {
  id: number;
  name: string;
  website: string | null;
  industry: string | null;
  size: CompanySize | null;
  country: string | null;
  city: string | null;
  relationship: Relationship;
  archived: boolean;
  created_at: string;
  created_by_name: string | null;
  owner: { id: number; name: string; initials: string };
  contacts: {
    id: number;
    name: string;
    job_title: string | null;
    email: string | null;
    phone: string | null;
    archived: boolean;
  }[];
  opportunities: {
    id: number;
    name: string;
    stage: Stage;
    deal_value: number | null;
    expected_close_date: string | null;
    closed_date: string | null;
    owner_initials: string;
    owner_name: string;
    next_action: Pick<NextAction, "type" | "due_date" | "note"> | null;
  }[];
  timeline: TimelineItem[];
}

interface DetailRecord {
  id: number;
  name: string;
  website: string | null;
  industry: string | null;
  size: CompanySize | null;
  country: string | null;
  city: string | null;
  relationship: Relationship;
  archived: boolean;
  created_at: string;
  owner: { id: number; name: string; initials: string };
  creator: { name: string } | null;
  contacts: {
    id: number;
    first_name: string;
    last_name: string;
    job_title: string | null;
    email: string | null;
    phone: string | null;
    archived: boolean;
  }[];
  opportunities: {
    id: number;
    name: string;
    stage: Stage;
    deal_value: number | string | null;
    expected_close_date: string | null;
    closed_date: string | null;
    archived: boolean;
    owner: { name: string; initials: string };
    next_action: NextAction | NextAction[] | null;
  }[];
}

/** One company with its contacts, opportunities and timeline, or null when it does not exist. */
export async function getCompanyDetail(id: number): Promise<CompanyDetail | null> {
  const { data, error } = await supabaseServer()
    .from("companies")
    .select(
      `id, name, website, industry, size, country, city, relationship, archived, created_at,
       owner:app_users!companies_owner_id_fkey(id, name, initials),
       creator:app_users!companies_created_by_fkey(name),
       contacts(id, first_name, last_name, job_title, email, phone, archived),
       opportunities(id, name, stage, deal_value, expected_close_date, closed_date, archived,
         owner:app_users!opportunities_owner_id_fkey(name, initials),
         next_action:next_actions(type, due_date, note))`,
    )
    .eq("id", id)
    .maybeSingle();
  if (error) throw new Error(`Could not load the company: ${error.message}`);
  if (!data) return null;
  const raw = data as unknown as DetailRecord;
  const timeline = await getTimeline({ kind: "company", id });

  return {
    id: raw.id,
    name: raw.name,
    website: raw.website,
    industry: raw.industry,
    size: raw.size,
    country: raw.country,
    city: raw.city,
    relationship: raw.relationship,
    archived: raw.archived,
    created_at: raw.created_at,
    created_by_name: raw.creator?.name ?? null,
    owner: raw.owner,
    contacts: raw.contacts
      .map((c) => ({
        id: c.id,
        name: `${c.first_name} ${c.last_name}`,
        job_title: c.job_title,
        email: c.email,
        phone: c.phone,
        archived: c.archived,
      }))
      .sort((a, b) => a.name.localeCompare(b.name, "en")),
    opportunities: raw.opportunities
      .filter((o) => !o.archived)
      .map((o) => {
        const action = Array.isArray(o.next_action) ? (o.next_action[0] ?? null) : o.next_action;
        return {
          id: o.id,
          name: o.name,
          stage: o.stage,
          deal_value: o.deal_value === null ? null : Number(o.deal_value),
          expected_close_date: o.expected_close_date,
          closed_date: o.closed_date,
          owner_initials: o.owner.initials,
          owner_name: o.owner.name,
          next_action: action ? { type: action.type, due_date: action.due_date, note: action.note } : null,
        };
      }),
    timeline,
  };
}
