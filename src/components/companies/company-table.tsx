import Link from "next/link";
import { SortableHead } from "@/components/lists/sortable-head";
import { Badge } from "@/components/ui/badge";
import { CompanyName } from "@/components/company/company-logo";
import { Table, TableBody, TableCell, TableHeader, TableRow } from "@/components/ui/table";
import { COMPANY_SORT_KEYS, serializeCompanyQuery, type CompanyListRow, type CompanyQuery } from "@/lib/company-list";
import { toAmsterdamDate } from "@/lib/domain/dates";
import { formatDate } from "@/lib/format";
import { text } from "@/lib/text";

export function CompanyTable({ rows, query }: { rows: CompanyListRow[]; query: CompanyQuery }) {
  const t = text.companies;
  const sortHref = (key: (typeof COMPANY_SORT_KEYS)[number]) => {
    const dir = query.sort === key && query.dir === "asc" ? "desc" : "asc";
    const qs = serializeCompanyQuery({ ...query, sort: key, dir, page: 1 }).toString();
    return qs ? `/companies?${qs}` : "/companies";
  };

  return (
    <Table>
      <TableHeader>
        <TableRow>
          {COMPANY_SORT_KEYS.map((key) => (
            <SortableHead
              key={key}
              label={t.columns[key]}
              href={sortHref(key)}
              active={query.sort === key}
              dir={query.dir}
              className={key === "open_opportunities" ? "text-right" : undefined}
            />
          ))}
        </TableRow>
      </TableHeader>
      <TableBody>
        {rows.map((row) => (
          <TableRow key={row.id}>
            <TableCell className="font-medium">
              <Link href={`/companies/${row.id}`} className="rounded-sm hover:underline focus-visible:outline-2 focus-visible:outline-ring">
                <CompanyName name={row.name} website={row.website} />
              </Link>
            </TableCell>
            <TableCell>
              <Badge variant="outline">{text.relationship[row.relationship]}</Badge>
            </TableCell>
            <TableCell>{row.country ?? <Muted />}</TableCell>
            <TableCell>
              <span title={row.owner_name}>{row.owner_initials}</span>
            </TableCell>
            <TableCell className="text-right tabular-nums">{row.open_opportunities}</TableCell>
            <TableCell>{row.last_activity ? formatDate(toAmsterdamDate(row.last_activity)) : <Muted />}</TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}

function Muted() {
  return <span className="text-muted-foreground">{text.opportunities.noValue}</span>;
}
