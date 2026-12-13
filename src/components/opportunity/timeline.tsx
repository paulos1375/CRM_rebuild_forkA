import {
  Archive,
  ArchiveRestore,
  ArrowRightLeft,
  Building2,
  CalendarClock,
  CircleCheck,
  CirclePause,
  CirclePlay,
  CircleX,
  Database,
  Euro,
  Flag,
  FolderCheck,
  FolderKanban,
  FolderX,
  Handshake,
  ListChecks,
  ListPlus,
  Plus,
  RotateCcw,
  StickyNote,
  TriangleAlert,
  UserRound,
  Users,
  Workflow,
  type LucideIcon,
} from "lucide-react";
import { NextActionCell } from "@/components/opportunities/next-action-cell";
import { toAmsterdamDate } from "@/lib/domain/dates";
import type { TimelineEntryType } from "@/lib/domain/types";
import type { RecordRef, TimelineItem } from "@/lib/data/timeline";
import type { NextAction, Stage } from "@/lib/domain/types";
import { formatDate } from "@/lib/format";
import { text } from "@/lib/text";
import { AddNoteForm, NoteActions } from "./notes";

const ENTRY_ICON: Record<TimelineEntryType, LucideIcon> = {
  note: StickyNote,
  akta_profile: Database,
  rfp_changed: Flag,
  rfp_dates_changed: CalendarClock,
  next_action_completed: CircleCheck,
  next_action_removed: CircleX,
  created: Plus,
  stage_changed: ArrowRightLeft,
  owner_changed: UserRound,
  deal_value_changed: Euro,
  next_action_changed: CalendarClock,
  reopened: RotateCcw,
  relationship_promoted: Handshake,
  company_changed: Building2,
  archived: Archive,
  restored: ArchiveRestore,
  delivery_dates_set: CalendarClock,
  staffing_changed: Users,
  process_started: Workflow,
  process_stage_completed: Workflow,
  process_completed: CircleCheck,
  process_cancelled: CircleX,
  process_escalated: TriangleAlert,
  task_added: ListPlus,
  task_done: ListChecks,
  task_skipped: CircleX,
  task_reassigned: UserRound,
  task_due_date_changed: CalendarClock,
  process_owner_changed: UserRound,
  project_created: FolderKanban,
  project_completed: FolderCheck,
  project_suspended: CirclePause,
  project_resumed: CirclePlay,
  project_cancelled: FolderX,
  project_dates_changed: CalendarClock,
  project_lead_changed: UserRound,
};

interface TimelineProps {
  record: RecordRef;
  items: TimelineItem[];
  /** Opportunity timelines show the open next action as an upcoming entry. */
  upcoming?: { nextAction: Pick<NextAction, "type" | "due_date" | "note">; stage: Stage };
  today: string;
  currentUserId: number;
}

/** The timeline of any record: a note form, what is upcoming, and what happened, newest first. */
export function Timeline({ record, items, upcoming, today, currentUserId }: TimelineProps) {
  const t = text.opportunity;

  return (
    <div className="space-y-6">
      <AddNoteForm record={record} />
      {items.length === 0 && !upcoming && <p className="text-sm text-muted-foreground">{t.timelineEmpty}</p>}
      {upcoming && (
        <section aria-labelledby="timeline-upcoming" className="space-y-3">
          <h3 id="timeline-upcoming" className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
            {t.timelineUpcoming}
          </h3>
          <div className="flex items-start gap-3 text-sm">
            <CalendarClock aria-hidden className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
            <div>
              <NextActionCell nextAction={upcoming.nextAction} stage={upcoming.stage} today={today} />
              {upcoming.nextAction.note && <p className="mt-1 text-muted-foreground">{upcoming.nextAction.note}</p>}
            </div>
          </div>
        </section>
      )}

      <section aria-labelledby="timeline-past" className="space-y-3">
        <h3 id="timeline-past" className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
          {t.timelinePast}
        </h3>
        <ol className="space-y-4">
          {items.map((entry) => (
            <TimelineRow key={entry.id} entry={entry} currentUserId={currentUserId} />
          ))}
        </ol>
      </section>
    </div>
  );
}

function TimelineRow({ entry, currentUserId }: { entry: TimelineItem; currentUserId: number }) {
  const Icon = ENTRY_ICON[entry.entry_type];
  const body = entry.entry_type === "note" ? (entry.note?.text ?? "") : (entry.detail ?? "");
  const edited = entry.note !== null && entry.note.updated_at !== entry.note.created_at;
  return (
    <li className="flex items-start gap-3 text-sm">
      <Icon aria-hidden className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
      <div className="min-w-0 space-y-0.5">
        <p className="whitespace-pre-wrap break-words">{body}</p>
        <p className="text-xs text-muted-foreground">
          {formatDate(toAmsterdamDate(entry.created_at))}
          {entry.actor_name && ` ${text.opportunity.doneBy(entry.actor_name)}`}
          {edited && ` (${text.opportunity.noteEdited})`}
        </p>
        {entry.note && entry.note.author_id === currentUserId && (
          <NoteActions noteId={entry.note.id} noteText={entry.note.text} />
        )}
      </div>
    </li>
  );
}
