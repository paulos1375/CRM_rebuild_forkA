import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import type { ProcessType } from "@/lib/domain/processes";
import { toAmsterdamDate } from "@/lib/domain/dates";
import { summariseProcess, type OverviewRow } from "@/lib/domain/process-views";
import { formatDate } from "@/lib/format";
import { text } from "@/lib/text";
import { ProcessFlags } from "./flags";
import { StartProcessButton } from "./start-process-button";

/** The processes of an opportunity or of the opportunities of a company, running ones first (spec/08, Views). */
export function ProcessesCard({
  rows,
  today,
  showOpportunity,
  start,
}: {
  rows: OverviewRow[];
  today: string;
  showOpportunity: boolean;
  /** The manual types that can be started now (spec/10 rule 4), with who can do the review. Only the opportunity page passes it. */
  start?: { opportunityId: number; types: ProcessType[]; users: { id: number; name: string }[]; currentUserId: number };
}) {
  const c = text.process.card;
  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between gap-2">
        <CardTitle>{c.title}</CardTitle>
        {start && start.types.length > 0 && <StartProcessButton opportunityId={start.opportunityId} types={start.types} users={start.users} currentUserId={start.currentUserId} />}
      </CardHeader>
      <CardContent>
        {rows.length === 0 ? (
          <p className="text-sm text-muted-foreground">{showOpportunity ? c.emptyCompany : c.empty}</p>
        ) : (
          <ul className="divide-y">
            {rows.map((row) => {
              const s = summariseProcess(row, today);
              return (
                <li key={row.id} className="flex flex-wrap items-center gap-x-4 gap-y-1 py-2 first:pt-0 last:pb-0">
                  <div className="min-w-0 flex-1">
                    <Link href={`/processes/${row.id}`} className="font-medium hover:underline focus-visible:outline-2 focus-visible:outline-ring">
                      {text.process.type[row.type]}
                    </Link>
                    {showOpportunity && (
                      <>
                        {" "}
                        <Link href={`/opportunities/${row.opportunityId}`} className="text-sm text-muted-foreground hover:underline focus-visible:outline-2 focus-visible:outline-ring">
                          {row.opportunityName}
                        </Link>
                      </>
                    )}
                    <p className="text-sm text-muted-foreground">
                      {text.process.stage[row.stage]}. {c.progress(s.progress.done, s.progress.total)}
                      {row.endedAt && ` (${formatDate(toAmsterdamDate(row.endedAt))})`}
                    </p>
                  </div>
                  <Badge variant="outline">{text.process.status[row.status]}</Badge>
                  <ProcessFlags overdue={s.overdue} escalated={row.status === "running" && row.escalated} />
                </li>
              );
            })}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}
