import { toAmsterdamDate } from "@/lib/domain/dates";
import type { HistoryEntry } from "@/lib/domain/process-views";
import { formatDate } from "@/lib/format";
import { text } from "@/lib/text";

/** The timeline entries of one process, newest first. */
export function ProcessTimeline({ entries }: { entries: (HistoryEntry & { id: number })[] }) {
  if (entries.length === 0) return <p className="text-sm text-muted-foreground">{text.process.page.timelineEmpty}</p>;
  return (
    <ol className="space-y-2 text-sm">
      {entries.map((e) => (
        <li key={e.id} className="flex flex-wrap gap-x-3">
          <span className="w-28 shrink-0 text-muted-foreground">{formatDate(toAmsterdamDate(e.created_at))}</span>
          <span className="min-w-0 flex-1">
            {e.detail}
            {e.actor_name && <span className="text-muted-foreground"> ({e.actor_name})</span>}
          </span>
        </li>
      ))}
    </ol>
  );
}
