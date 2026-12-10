import Link from "next/link";
import { CompanyName } from "@/components/company/company-logo";
import { SortableHead } from "@/components/lists/sortable-head";
import { TeamStrip } from "@/components/employees/team-strip";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { serializeProjectQuery, type ProjectQuery, type ProjectRow, type ProjectSortKey } from "@/lib/domain/project-views";
import { pastEndDate } from "@/lib/domain/projects";
import { formatDate } from "@/lib/format";
import { text } from "@/lib/text";
import { ProjectStatusBadge } from "./status-badge";

/** The Projects list (spec/11, Views). */
export function ProjectTable({ rows, query, today }: { rows: ProjectRow[]; query: ProjectQuery; today: string }) {
  const t = text.project.list;
  const sortHref = (key: ProjectSortKey) => {
    const dir = query.sort === key && query.dir === "asc" ? "desc" : "asc";
    const qs = serializeProjectQuery({ ...query, sort: key, dir, page: 1 }).toString();
    return qs ? `/projects?${qs}` : "/projects";
  };
  const head = (key: ProjectSortKey) => <SortableHead label={t.columns[key === "period" ? "period" : key]} href={sortHref(key)} active={query.sort === key} dir={query.dir} />;

  return (
    <Table>
      <TableHeader>
        <TableRow>
          {head("name")}
          {head("kind")}
          {head("period")}
          <TableHead>{t.columns.staffing}</TableHead>
          {head("lead")}
          <TableHead>{t.columns.status}</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {rows.map((row) => (
          <TableRow key={row.id}>
            <TableCell className="max-w-72 whitespace-normal">
              <Link href={`/projects/${row.id}`} className="block rounded-sm font-medium hover:underline focus-visible:outline-2 focus-visible:outline-ring">
                {row.name}
              </Link>
              <span className="text-sm text-muted-foreground">
                {row.companyName ? <CompanyName name={row.companyName} website={row.companyWebsite} /> : null}
                {row.kind === "external" && row.opportunityId === null && <span className="ml-1 text-xs">({text.project.noOpportunity})</span>}
              </span>
            </TableCell>
            <TableCell>{text.project.kind[row.kind]}</TableCell>
            <TableCell className="tabular-nums">{t.period(formatDate(row.startDate), formatDate(row.endDate))}</TableCell>
            <TableCell>
              {t.staffing(row.roleNeeds.filled, row.roleNeeds.total)}
              {row.team.length > 0 && (
                <span className="mt-1 block">
                  <TeamStrip team={row.team} size="sm" moreHref={`/projects/${row.id}`} />
                </span>
              )}
              {row.overAllocated && <span className="block text-xs text-amber-700">{t.overAllocated}</span>}
            </TableCell>
            <TableCell>
              <span title={row.leadName}>{row.leadInitials}</span>
            </TableCell>
            <TableCell>
              <ProjectStatusBadge status={row.status} pastEnd={pastEndDate({ status: row.status, endDate: row.endDate }, today)} />
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}
