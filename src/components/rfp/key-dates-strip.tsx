import { formatDate } from "@/lib/format";
import type { KeyDates } from "@/lib/domain/processes";
import { text } from "@/lib/text";
import { ChangeKeyDates } from "./change-key-dates";

/** The key dates of an RFP response in the header of its process page, with Change dates while it runs (RFP spec rule 10). */
export function KeyDatesStrip({ keyDates, processId, running }: { keyDates: KeyDates; processId: number; running: boolean }) {
  const t = text.rfp.keyDates;
  const items: { label: string; value: string }[] = [
    { label: t.questionDeadline, value: keyDates.questionRound && keyDates.questionDeadline ? formatDate(keyDates.questionDeadline) : t.noQuestionRound },
    { label: t.submissionDeadline, value: formatDate(keyDates.submissionDeadline) },
    { label: t.presentationDate, value: keyDates.presentationDate ? formatDate(keyDates.presentationDate) : t.notSet },
  ];
  return (
    <div role="group" aria-label={t.title} className="flex flex-wrap items-center gap-x-6 gap-y-2 rounded-lg border bg-muted/30 p-3 text-sm">
      {items.map((item) => (
        <span key={item.label}>
          <span className="text-muted-foreground">{item.label}: </span>
          <span className="font-medium">{item.value}</span>
        </span>
      ))}
      {running && <ChangeKeyDates processId={processId} keyDates={keyDates} />}
    </div>
  );
}
