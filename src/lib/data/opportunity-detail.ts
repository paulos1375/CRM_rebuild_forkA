import "server-only";
import type {
  ContactRole,
  NextAction,
  OpportunityFields,
  Relationship,
  TimelineEntryType,
} from "../domain/types";
import { supabaseServer } from "../supabase/server";

export interface TimelineItem {
  id: number;
  entry_type: TimelineEntryType;
  detail: string | null;
  created_at: string;
  actor_name: string | null;
  /** Set for entries of type note. The text is read from the note itself. */
  note: { id: number; text: string; author_id: number; created_at: string; updated_at: string } | null;
}

export interface LinkedContact {
  link_id: number;
  contact_id: number;
  name: string;
  role: ContactRole;
  archived: boolean;
  company_id: number | null;
  company_name: string | null;
}

export interface OpportunityDetail {
  id: number;
  archived: boolean;
  created_at: string;
  created_by_name: string | null;
  fields: OpportunityFields;
  company: { id: number; name: string; relationship: Relationship; archived: boolean };
  owner: { id: number; name: string; initials: string };
  propositions: { id: number; name: string; active: boolean }[];
  nextAction: NextAction | null;
  contacts: LinkedContact[];
  timeline: TimelineItem[];
}

interface Raw {
  id: number;
  name: string;
  company_id: number;
  owner_id: number;
  stage: OpportunityFields["stage"];
  priority: OpportunityFields["priority"];
  deal_value: number | string | null;
  expected_close_date: string | null;
  project_start_date: string | null;
  project_end_date: string | null;
  win_percentage: number | null;
  closing_reason: OpportunityFields["closing_reason"];
  closing_note: string | null;
  closed_date: string | null;
  archived: boolean;
  created_at: string;
  company: { id: number; name: string; relationship: Relationship; archived: boolean };
  owner: { id: number; name: string; initials: string };
  creator: { name: string } | null;
  links: {
    proposition: { id: number; name: string; active: boolean };
  }[];
  next_action: NextAction | NextAction[] | null;
  contact_links: {
    id: number;
    role: ContactRole;
    contact: {
      id: number;
      first_name: string;
      last_name: string;
      archived: boolean;
      company_id: number | null;
      company: { name: string } | null;
    };
  }[];
}

/** One opportunity with everything its page shows, or null when it does not exist. */
export async function getOpportunityDetail(id: number): Promise<OpportunityDetail | null> {
  const db = supabaseServer();

  const { data, error } = await db
    .from("opportunities")
    .select(
      `id, name, company_id, owner_id, stage, priority, deal_value, expected_close_date,
       project_start_date, project_end_date, win_percentage, closing_reason, closing_note,
       closed_date, archived, created_at,
       company:companies(id, name, relationship, archived),
       owner:app_users!opportunities_owner_id_fkey(id, name, initials),
       creator:app_users!opportunities_created_by_fkey(name),
       links:opportunity_propositions(proposition:propositions(id, name, active)),
       next_action:next_actions(type, due_date, note),
       contact_links:opportunity_contacts(id, role, contact:contacts(id, first_name, last_name, archived, company_id, company:companies(name)))`,
    )
    .eq("id", id)
    .maybeSingle();
  if (error) throw new Error(`Could not load the opportunity: ${error.message}`);
  if (!data) return null;
  const raw = data as unknown as Raw;

  const { data: entries, error: timelineError } = await db
    .from("timeline_entries")
    .select(
      `id, entry_type, detail, created_at,
       actor:app_users(name),
       note:notes(id, text, author_id, created_at, updated_at)`,
    )
    .eq("opportunity_id", id)
    .order("created_at", { ascending: false })
    .order("id", { ascending: false });
  if (timelineError) throw new Error(`Could not load the timeline: ${timelineError.message}`);

  const action = Array.isArray(raw.next_action) ? (raw.next_action[0] ?? null) : raw.next_action;
  const propositions = raw.links.map((l) => l.proposition).sort((a, b) => a.name.localeCompare(b.name, "en"));

  return {
    id: raw.id,
    archived: raw.archived,
    created_at: raw.created_at,
    created_by_name: raw.creator?.name ?? null,
    fields: {
      name: raw.name,
      company_id: raw.company_id,
      owner_id: raw.owner_id,
      stage: raw.stage,
      priority: raw.priority,
      deal_value: raw.deal_value === null ? null : Number(raw.deal_value),
      expected_close_date: raw.expected_close_date,
      project_start_date: raw.project_start_date,
      project_end_date: raw.project_end_date,
      win_percentage: raw.win_percentage,
      propositions: propositions.map((p) => p.id),
      closing_reason: raw.closing_reason,
      closing_note: raw.closing_note,
      closed_date: raw.closed_date,
    },
    company: raw.company,
    owner: raw.owner,
    propositions,
    nextAction: action ? { type: action.type, due_date: action.due_date, note: action.note } : null,
    contacts: raw.contact_links
      .map((l) => ({
        link_id: l.id,
        contact_id: l.contact.id,
        name: `${l.contact.first_name} ${l.contact.last_name}`,
        role: l.role,
        archived: l.contact.archived,
        company_id: l.contact.company_id,
        company_name: l.contact.company?.name ?? null,
      }))
      .sort((a, b) => a.name.localeCompare(b.name, "en")),
    timeline: (entries ?? []).map((e) => {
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
    }),
  };
}
