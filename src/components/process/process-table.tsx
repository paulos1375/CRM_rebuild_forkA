import Link from "next/link";
import { CompanyName } from "@/components/company/company-logo";
import { SortableHead } from "@/components/lists/sortable-head";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { toAmsterdamDate } from "@/lib/domain/dates";
import { serializeProcessQuery, summariseProcess, type OverviewRow, type ProcessQuery, type ProcessSortKey } from "@/lib/domain/process-views";
import { formatDate } from "@/lib/format";
import { statusStyles } from "@/lib/status-styles";
import { text } from "@/lib/text";
import { ProcessFlags } from "./flags";

/** The overview table (spec/08). Running shows the open tasks and the next due date; the others show how they ended. */
export function ProcessTable({ rows, query, today, currentUserId }: { rows: OverviewRow[]; query: ProcessQuery; today: string; currentUserId: number }) {
  const t = text.process.overview;
  const running = query.tab === "running";
  const sortHref = (key: ProcessSortKey) => {
    const dir = query.sort === key && query.dir === "asc" ? "desc" : "asc";
    const qs = serializeProcessQuery({ ...query, sort: key, dir, page: 1 }, currentUserId).toString();
    return qs ? `/processes?${qs}` : "/processes";
  };
  const head = (key: ProcessSortKey) => <SortableHead label={t.columns[key]} href={sortHref(key)} active={query.sort === key} dir={query.dir} />;

  return (
    <Table>
      <TableHeader>
        <TableRow>
          {head("opportunity")}
          {head("type")}
          {head("stage")}
          <TableHead>{t.columns.progress}</TableHead>
          {head(running ? "next_due" : "ended")}
          {head("owner")}
          {head("started")}
          <TableHead>
            <span className="sr-only">{text.process.overdue}, {text.process.escalated}</span>
          </TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {rows.map((row) => {
          const s = summariseProcess(row, today);
          const stageName = text.process.stage[row.stage];
          return (
            <TableRow key={row.id}>
              <TableCell className="max-w-72 whitespace-normal">
                <Link href={`/processes/${row.id}`} className="block rounded-sm font-medium hover:underline focus-visible:outline-2 focus-visible:outline-ring">
                  {row.opportunityName}
                </Link>
                <span className="text-sm text-muted-foreground">
                  <CompanyName name={row.companyName} website={row.companyWebsite} />
                </span>
              </TableCell>
              <TableCell>{text.process.type[row.type]}</TableCell>
              <TableCell className="max-w-80 whitespace-normal">
                {running ? t.openTasks(stageName, s.openInStage.count, s.openInStage.titles) : t.endedIn(stageName)}
              </TableCell>
              <TableCell className="tabular-nums">{t.progress(s.progress.done, s.progress.total)}</TableCell>
              <TableCell>
                {running ? (
                  s.nextDue ? (
                    <span className={s.nextDue < today ? `font-medium ${statusStyles.overdue}` : undefined}>{formatDate(s.nextDue)}</span>
                  ) : (
                    <Muted />
                  )
                ) : row.endedAt ? (
                  formatDate(toAmsterdamDate(row.endedAt))
                ) : (
                  <Muted />
                )}
              </TableCell>
              <TableCell>
                <span title={row.ownerName}>{row.ownerInitials}</span>
              </TableCell>
              <TableCell>{formatDate(toAmsterdamDate(row.startedAt))}</TableCell>
              <TableCell>
                <ProcessFlags overdue={s.overdue} escalated={row.escalated} />
              </TableCell>
            </TableRow>
          );
        })}
      </TableBody>
    </Table>
  );
}

function Muted() {
  return <span className="text-muted-foreground">{text.process.noValue}</span>;
}
