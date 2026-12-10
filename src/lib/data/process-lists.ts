import "server-only";
import { RECENT_DAYS, type HistoryEntry, type MyTaskRow, type OverviewRow } from "../domain/process-views";
import { addDays, PROCESS_TYPES, type ProcessStage, type ProcessStatus, type ProcessType, type TaskStatus } from "../domain/processes";
import type { Answers } from "../domain/task-forms";
import type { ContactRole, TimelineEntryType } from "../domain/types";
import type { WinMessageData } from "../domain/win-messages";
import { supabaseServer } from "../supabase/server";
import { fetchAll } from "./fetch-all";

// Reads for the process screens (spec/08, Views). The writes are in src/lib/process-engine.

type Rows<T> = PromiseLike<{ data: T[] | null; error: { message: string } | null }>;

interface OverviewRecord {
  id: number;
  type: ProcessType;
  opportunity_id: number;
  status: ProcessStatus;
  stage: ProcessStage;
  escalated: boolean;
  started_at: string;
  ended_at: string | null;
  owner_id: number;
  owner: { name: string; initials: string };
  opportunity: { id: number; name: string; company: { id: number; name: string; website: string | null } };
  tasks: { id: number; stage: ProcessStage; title: string; mandatory: boolean; status: TaskStatus; due_date: string }[];
}

const OVERVIEW_SELECT = `id, type, opportunity_id, status, stage, escalated, started_at, ended_at, owner_id,
  owner:app_users!processes_owner_id_fkey(name, initials),
  opportunity:opportunities!inner(id, name, company:companies!inner(id, name, website)),
  tasks:process_tasks(id, stage, title, mandatory, status, due_date)`;

function toOverview(r: OverviewRecord): OverviewRow {
  return {
    id: r.id,
    type: r.type,
    opportunityId: r.opportunity.id,
    opportunityName: r.opportunity.name,
    companyId: r.opportunity.company.id,
    companyName: r.opportunity.company.name,
    companyWebsite: r.opportunity.company.website,
    ownerId: r.owner_id,
    ownerName: r.owner.name,
    ownerInitials: r.owner.initials,
    status: r.status,
    stage: r.stage,
    escalated: r.escalated,
    startedAt: r.started_at,
    endedAt: r.ended_at,
    tasks: r.tasks.map((t) => ({ id: t.id, stage: t.stage, title: t.title, mandatory: t.mandatory, status: t.status, dueDate: t.due_date })),
  };
}

/** Every process with what the overview shows. Archived records stay visible (spec/08 rule 14). */
export async function getOverviewRows(): Promise<OverviewRow[]> {
  const db = supabaseServer();
  const records = await fetchAll<OverviewRecord>(
    (from, to) => db.from("processes").select(OVERVIEW_SELECT).order("id").range(from, to) as unknown as Rows<OverviewRecord>,
  );
  return records.map(toOverview);
}

/** The processes of one opportunity, or of every opportunity of one company, running ones first. */
export async function getProcessesOf(scope: { opportunityId: number } | { companyId: number }): Promise<OverviewRow[]> {
  const db = supabaseServer();
  let query = db.from("processes").select(OVERVIEW_SELECT);
  query = "opportunityId" in scope ? query.eq("opportunity_id", scope.opportunityId) : query.eq("opportunity.company_id", scope.companyId);
  const { data, error } = (await query.order("id", { ascending: false })) as unknown as Awaited<Rows<OverviewRecord>>;
  if (error) throw new Error(error.message);
  return (data ?? []).map(toOverview).sort((a, b) => Number(b.status === "running") - Number(a.status === "running") || b.id - a.id);
}

interface MyTaskRecord {
  id: number;
  title: string;
  stage: ProcessStage;
  mandatory: boolean;
  due_date: string;
  status: TaskStatus;
  closed_at: string | null;
  template_key: string | null;
  process: { id: number; type: ProcessType; opportunity: { id: number; name: string; company: { id: number; name: string; website: string | null } } };
}

/**
 * The tasks of running processes assigned to a user: every open one, and those done in the last
 * 14 days. The groups are made by the domain.
 */
export async function getMyTaskRows(userId: number, today: string): Promise<MyTaskRow[]> {
  const db = supabaseServer();
  const since = `${addDays(today, -RECENT_DAYS)}T00:00:00Z`;
  const { data, error } = (await db
    .from("process_tasks")
    .select(
      `id, title, stage, template_key, mandatory, due_date, status, closed_at,
       process:processes!inner(id, type, status, opportunity:opportunities!inner(id, name, company:companies!inner(id, name, website)))`,
    )
    .eq("assignee_id", userId)
    .eq("process.status", "running")
    .or(`status.eq.open,and(status.eq.done,closed_at.gte.${since})`)
    .order("due_date")
    .limit(1000)) as unknown as Awaited<Rows<MyTaskRecord>>;
  if (error) throw new Error(error.message);
  return (data ?? []).map((t) => ({
    id: t.id,
    title: t.title,
    stage: t.stage,
    templateKey: t.template_key,
    mandatory: t.mandatory,
    dueDate: t.due_date,
    status: t.status,
    closedAt: t.closed_at,
    processId: t.process.id,
    processType: t.process.type,
    opportunityId: t.process.opportunity.id,
    opportunityName: t.process.opportunity.name,
    companyId: t.process.opportunity.company.id,
    companyName: t.process.opportunity.company.name,
    companyWebsite: t.process.opportunity.company.website,
  }));
}

/** How many open tasks of running processes a user has that are past their due date. */
export async function getOverdueTaskCount(userId: number, today: string): Promise<number> {
  const { count, error } = await supabaseServer()
    .from("process_tasks")
    .select("id, process:processes!inner(status)", { count: "exact", head: true })
    .eq("assignee_id", userId)
    .eq("status", "open")
    .eq("process.status", "running")
    .lt("due_date", today);
  if (error) throw new Error(error.message);
  return count ?? 0;
}

export interface ProcessDetailTask {
  id: number;
  stage: ProcessStage;
  templateKey: string | null;
  title: string;
  description: string | null;
  mandatory: boolean;
  status: TaskStatus;
  dueDate: string;
  assigneeId: number;
  assigneeName: string;
  closedAt: string | null;
  closedByName: string | null;
  closingNote: string | null;
  /** The answers of its form that are saved on the task (spec/12 rule 5), or null. */
  answers: Answers | null;
  escalatedAt: string | null;
  /** A review by someone other than the process owner (spec/10 rule 6). */
  independentReview: boolean;
}

export interface ProcessDetail {
  id: number;
  type: ProcessType;
  status: ProcessStatus;
  stage: ProcessStage;
  newCustomer: boolean;
  escalated: boolean;
  startedAt: string;
  endedAt: string | null;
  cancelReason: string | null;
  ownerId: number;
  ownerName: string;
  opportunity: { id: number; name: string; archived: boolean };
  company: { id: number; name: string; website: string | null };
  tasks: ProcessDetailTask[];
  entries: (HistoryEntry & { id: number })[];
}

interface DetailRecord {
  id: number;
  type: ProcessType;
  status: ProcessStatus;
  stage: ProcessStage;
  new_customer: boolean;
  escalated: boolean;
  started_at: string;
  ended_at: string | null;
  cancel_reason: string | null;
  owner_id: number;
  owner: { name: string };
  opportunity: { id: number; name: string; archived: boolean; company: { id: number; name: string; website: string | null } };
  tasks: {
    id: number;
    stage: ProcessStage;
    template_key: string | null;
    title: string;
    description: string | null;
    mandatory: boolean;
    status: TaskStatus;
    due_date: string;
    assignee_id: number;
    assignee: { name: string };
    closed_at: string | null;
    closed_by_user: { name: string } | null;
    closing_note: string | null;
    answers: Answers | null;
    escalated_at: string | null;
    independent_review: boolean;
  }[];
}

/** One process with its tasks and its timeline entries, or null when it does not exist. */
export async function getProcessDetail(id: number): Promise<ProcessDetail | null> {
  const db = supabaseServer();
  const [{ data, error }, entries] = await Promise.all([
    db
      .from("processes")
      .select(
        `id, type, status, stage, new_customer, escalated, started_at, ended_at, cancel_reason, owner_id,
         owner:app_users!processes_owner_id_fkey(name),
         opportunity:opportunities!inner(id, name, archived, company:companies!inner(id, name, website)),
         tasks:process_tasks(id, stage, template_key, title, description, mandatory, status, due_date, assignee_id, closed_at, closing_note, answers, escalated_at, independent_review,
           assignee:app_users!process_tasks_assignee_id_fkey(name),
           closed_by_user:app_users!process_tasks_closed_by_fkey(name))`,
      )
      .eq("id", id)
      .maybeSingle(),
    db
      .from("timeline_entries")
      .select("id, entry_type, detail, created_at, actor:app_users(name)")
      .eq("process_id", id)
      .order("created_at", { ascending: false })
      .order("id", { ascending: false }),
  ]);
  if (error) throw new Error(error.message);
  if (entries.error) throw new Error(entries.error.message);
  if (!data) return null;
  const r = data as unknown as DetailRecord;
  return {
    id: r.id,
    type: r.type,
    status: r.status,
    stage: r.stage,
    newCustomer: r.new_customer,
    escalated: r.escalated,
    startedAt: r.started_at,
    endedAt: r.ended_at,
    cancelReason: r.cancel_reason,
    ownerId: r.owner_id,
    ownerName: r.owner.name,
    opportunity: { id: r.opportunity.id, name: r.opportunity.name, archived: r.opportunity.archived },
    company: r.opportunity.company,
    tasks: r.tasks
      .map((t) => ({
        id: t.id,
        stage: t.stage,
        templateKey: t.template_key,
        title: t.title,
        description: t.description,
        mandatory: t.mandatory,
        status: t.status,
        dueDate: t.due_date,
        assigneeId: t.assignee_id,
        assigneeName: t.assignee.name,
        closedAt: t.closed_at,
        closedByName: t.closed_by_user?.name ?? null,
        closingNote: t.closing_note,
        answers: t.answers,
        escalatedAt: t.escalated_at,
        independentReview: t.independent_review,
      }))
      .sort((a, b) => a.id - b.id),
    entries: (entries.data ?? []).map((e) => {
      const row = e as unknown as { id: number; entry_type: TimelineEntryType; detail: string | null; created_at: string; actor: { name: string } | null };
      return { id: row.id, entry_type: row.entry_type, detail: row.detail, created_at: row.created_at, actor_name: row.actor?.name ?? null };
    }),
  };
}

interface MessageRecord {
  name: string;
  deal_value: number | string | null;
  expected_close_date: string | null;
  owner: { name: string };
  company: { name: string };
  links: { role: ContactRole; contact: { first_name: string; last_name: string; email: string | null } }[];
}

/** What the win communication messages are filled with (spec/08). */
export async function getWinMessageData(opportunityId: number): Promise<WinMessageData | null> {
  const { data, error } = await supabaseServer()
    .from("opportunities")
    .select(
      `name, deal_value, expected_close_date,
       owner:app_users!opportunities_owner_id_fkey(name),
       company:companies!inner(name),
       links:opportunity_contacts(role, contact:contacts!inner(first_name, last_name, email))`,
    )
    .eq("id", opportunityId)
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (!data) return null;
  const r = data as unknown as MessageRecord;
  return {
    company: r.company.name,
    opportunity: r.name,
    dealValue: r.deal_value === null ? null : Number(r.deal_value),
    owner: r.owner.name,
    contacts: r.links.map((l) => ({ name: `${l.contact.first_name} ${l.contact.last_name}`, role: l.role, email: l.contact.email })),
    expectedCloseDate: r.expected_close_date,
  };
}

/** How many processes of each type are running, for the cards of the process models. */
export async function getRunningCountsByType(): Promise<Record<ProcessType, number>> {
  const db = supabaseServer();
  const rows = await fetchAll<{ type: ProcessType }>(
    (from, to) => db.from("processes").select("type").eq("status", "running").order("id").range(from, to) as unknown as Rows<{ type: ProcessType }>,
  );
  const counts = Object.fromEntries(PROCESS_TYPES.map((t) => [t, 0])) as Record<ProcessType, number>;
  for (const r of rows) counts[r.type] += 1;
  return counts;
}
