import "server-only";
import type { ContactRole, Stage } from "../domain/types";
import type { ContactListRow } from "../contact-list";
import { supabaseServer } from "../supabase/server";
import { fetchAll } from "./fetch-all";
import { getLastActivity, getTimeline, type TimelineItem } from "./timeline";

interface ListRecord {
  id: number;
  first_name: string;
  last_name: string;
  email: string | null;
  phone: string | null;
  company_id: number | null;
  company: { name: string; website: string | null } | null;
  owner_id: number;
  owner: { name: string; initials: string };
}

/** Every non-archived contact, with what the list shows. */
export async function getContactListRows(): Promise<ContactListRow[]> {
  const db = supabaseServer();
  const records = await fetchAll<ListRecord>((from, to) =>
    db
      .from("contacts")
      .select(
        `id, first_name, last_name, email, phone, company_id, owner_id,
         company:companies(name, website),
         owner:app_users!contacts_owner_id_fkey(name, initials)`,
      )
      .eq("archived", false)
      .order("id")
      .range(from, to) as unknown as PromiseLike<{ data: ListRecord[] | null; error: { message: string } | null }>,
  );
  const lastActivity = await getLastActivity("contact");

  return records.map((r) => ({
    id: r.id,
    first_name: r.first_name,
    last_name: r.last_name,
    email: r.email,
    phone: r.phone,
    company_id: r.company_id,
    company_name: r.company?.name ?? null,
    company_website: r.company?.website ?? null,
    owner_id: r.owner_id,
    owner_name: r.owner.name,
    owner_initials: r.owner.initials,
    last_activity: lastActivity.get(r.id) ?? null,
  }));
}

export interface ContactDetail {
  id: number;
  first_name: string;
  last_name: string;
  email: string | null;
  phone: string | null;
  job_title: string | null;
  archived: boolean;
  created_at: string;
  created_by_name: string | null;
  company: { id: number; name: string; archived: boolean; website: string | null } | null;
  owner: { id: number; name: string; initials: string };
  /** The opportunities this contact is linked to, with its role on each. */
  opportunities: {
    link_id: number;
    opportunity_id: number;
    name: string;
    stage: Stage;
    role: ContactRole;
    company_id: number;
    company_name: string;
    archived: boolean;
  }[];
  timeline: TimelineItem[];
}

interface DetailRecord {
  id: number;
  first_name: string;
  last_name: string;
  email: string | null;
  phone: string | null;
  job_title: string | null;
  archived: boolean;
  created_at: string;
  company: { id: number; name: string; archived: boolean; website: string | null } | null;
  owner: { id: number; name: string; initials: string };
  creator: { name: string } | null;
  links: {
    id: number;
    role: ContactRole;
    opportunity: {
      id: number;
      name: string;
      stage: Stage;
      archived: boolean;
      company: { id: number; name: string };
    };
  }[];
}

/** One contact with its linked opportunities and timeline, or null when it does not exist. */
export async function getContactDetail(id: number): Promise<ContactDetail | null> {
  const { data, error } = await supabaseServer()
    .from("contacts")
    .select(
      `id, first_name, last_name, email, phone, job_title, archived, created_at,
       company:companies(id, name, archived, website),
       owner:app_users!contacts_owner_id_fkey(id, name, initials),
       creator:app_users!contacts_created_by_fkey(name),
       links:opportunity_contacts(id, role,
         opportunity:opportunities(id, name, stage, archived, company:companies(id, name)))`,
    )
    .eq("id", id)
    .maybeSingle();
  if (error) throw new Error(`Could not load the contact: ${error.message}`);
  if (!data) return null;
  const raw = data as unknown as DetailRecord;
  const timeline = await getTimeline({ kind: "contact", id });

  return {
    id: raw.id,
    first_name: raw.first_name,
    last_name: raw.last_name,
    email: raw.email,
    phone: raw.phone,
    job_title: raw.job_title,
    archived: raw.archived,
    created_at: raw.created_at,
    created_by_name: raw.creator?.name ?? null,
    company: raw.company,
    owner: raw.owner,
    opportunities: raw.links
      .map((l) => ({
        link_id: l.id,
        opportunity_id: l.opportunity.id,
        name: l.opportunity.name,
        stage: l.opportunity.stage,
        role: l.role,
        company_id: l.opportunity.company.id,
        company_name: l.opportunity.company.name,
        archived: l.opportunity.archived,
      }))
      .filter((o) => !o.archived)
      .sort((a, b) => a.name.localeCompare(b.name, "en")),
    timeline,
  };
}
