import { toAmsterdamDate } from "@/lib/domain/dates";
import type { History } from "@/lib/domain/process-views";
import { formatDate } from "@/lib/format";
import { statusStyles } from "@/lib/status-styles";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { text } from "@/lib/text";

const day = (timestamp: string | null) => (timestamp ? formatDate(toAmsterdamDate(timestamp)) : text.process.noValue);

/** How the process ran: per stage, per task, and what happened in between (spec/08, History). */
export function HistorySection({ history, collected }: { history: History; collected: Map<number, string[]> }) {
  const h = text.process.history;
  return (
    <div className="space-y-6">
      <section aria-labelledby="history-stages" className="space-y-2">
        <h3 id="history-stages" className="text-sm font-semibold">
          {h.stages}
        </h3>
        <div className="rounded-lg border">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{h.stageColumns.stage}</TableHead>
                <TableHead>{h.stageColumns.started}</TableHead>
                <TableHead>{h.stageColumns.completed}</TableHead>
                <TableHead>{h.stageColumns.took}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {history.stages.map((s) => (
                <TableRow key={s.stage}>
                  <TableCell className="font-medium">{text.process.stage[s.stage]}</TableCell>
                  <TableCell>{s.startedAt ? day(s.startedAt) : h.notStarted}</TableCell>
                  <TableCell>{s.endedHere ? h.endedHere : day(s.completedAt)}</TableCell>
                  <TableCell>{s.days === null ? text.process.noValue : s.current ? h.runningFor(s.days) : h.took(s.days)}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      </section>

      <section aria-labelledby="history-tasks" className="space-y-2">
        <h3 id="history-tasks" className="text-sm font-semibold">
          {h.tasks}
        </h3>
        <div className="rounded-lg border">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{h.taskColumns.task}</TableHead>
                <TableHead>{h.taskColumns.planned}</TableHead>
                <TableHead>{h.taskColumns.actual}</TableHead>
                <TableHead>{h.taskColumns.result}</TableHead>
                <TableHead>{h.taskColumns.by}</TableHead>
                <TableHead>{h.taskColumns.note}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {history.tasks.map((t) => (
                <TableRow key={t.id}>
                  <TableCell className="max-w-64 whitespace-normal font-medium">{t.title}</TableCell>
                  <TableCell>{formatDate(t.dueDate)}</TableCell>
                  <TableCell>{day(t.closedAt)}</TableCell>
                  <TableCell>
                    {t.timing === null ? (
                      <span className="text-muted-foreground">{h.notDone}</span>
                    ) : (
                      <span className={t.timing.kind === "late" ? statusStyles.overdue : undefined}>
                        {t.skipped && `${h.skipped}. `}
                        {t.timing.kind === "late" ? h.late(t.timing.days) : h.onTime(t.timing.days)}
                      </span>
                    )}
                  </TableCell>
                  <TableCell>{t.doneBy ?? text.process.noValue}</TableCell>
                  <TableCell className="max-w-72 whitespace-pre-wrap break-words">
                    {t.note ?? (collected.has(t.id) ? null : text.process.noValue)}
                    {t.note && collected.has(t.id) && <br />}
                    {collected.get(t.id)?.map((line) => (
                      <span key={line} className="block">
                        {line}
                      </span>
                    ))}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      </section>

      <section aria-labelledby="history-events" className="space-y-2">
        <h3 id="history-events" className="text-sm font-semibold">
          {h.events}
        </h3>
        {history.events.length === 0 ? (
          <p className="text-sm text-muted-foreground">{h.eventsEmpty}</p>
        ) : (
          <ul className="space-y-1 text-sm">
            {history.events.map((e, i) => (
              <li key={`${e.created_at}-${i}`}>
                <span className="text-muted-foreground">{day(e.created_at)}</span> {e.detail}
                {e.actor_name && <span className="text-muted-foreground"> ({e.actor_name})</span>}
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
