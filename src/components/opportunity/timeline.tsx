import {
  Archive,
  ArchiveRestore,
  ArrowRightLeft,
  Building2,
  CalendarClock,
  CircleCheck,
  CircleX,
  Euro,
  Handshake,
  Plus,
  RotateCcw,
  StickyNote,
  UserRound,
  type LucideIcon,
} from "lucide-react";
import { NextActionCell } from "@/components/opportunities/next-action-cell";
import { toAmsterdamDate } from "@/lib/domain/dates";
import type { TimelineEntryType } from "@/lib/domain/types";
import type { OpportunityDetail, TimelineItem } from "@/lib/data/opportunity-detail";
import { formatDate } from "@/lib/format";
import { text } from "@/lib/text";

const ENTRY_ICON: Record<TimelineEntryType, LucideIcon> = {
  note: StickyNote,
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
};

export function Timeline({ detail, today }: { detail: OpportunityDetail; today: string }) {
  const t = text.opportunity;
  const upcoming = detail.nextAction;

  if (detail.timeline.length === 0 && !upcoming) {
    return <p className="text-sm text-muted-foreground">{t.timelineEmpty}</p>;
  }

  return (
    <div className="space-y-6">
      {upcoming && (
        <section aria-labelledby="timeline-upcoming" className="space-y-3">
          <h3 id="timeline-upcoming" className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
            {t.timelineUpcoming}
          </h3>
          <div className="flex items-start gap-3 text-sm">
            <CalendarClock aria-hidden className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
            <div>
              <NextActionCell nextAction={upcoming} stage={detail.fields.stage} today={today} />
              {upcoming.note && <p className="mt-1 text-muted-foreground">{upcoming.note}</p>}
            </div>
          </div>
        </section>
      )}

      <section aria-labelledby="timeline-past" className="space-y-3">
        <h3 id="timeline-past" className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
          {t.timelinePast}
        </h3>
        <ol className="space-y-4">
          {detail.timeline.map((entry) => (
            <TimelineRow key={entry.id} entry={entry} />
          ))}
        </ol>
      </section>
    </div>
  );
}

function TimelineRow({ entry }: { entry: TimelineItem }) {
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
      </div>
    </li>
  );
}
