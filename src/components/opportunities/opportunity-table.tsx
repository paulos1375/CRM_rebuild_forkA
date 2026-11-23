import { ArrowDown, ArrowUp, ArrowUpDown } from "lucide-react";
import Link from "next/link";
import { CompanyName } from "@/components/company/company-logo";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { toAmsterdamDate } from "@/lib/domain/dates";
import { formatDate, formatEuro } from "@/lib/format";
import {
  SORT_KEYS,
  serializeListQuery,
  type ListQuery,
  type OpportunityListRow,
  type SortKey,
} from "@/lib/opportunity-list";
import { text } from "@/lib/text";
import { NextActionCell } from "./next-action-cell";
import { StageBadge } from "./stage-badge";

interface Props {
  rows: OpportunityListRow[];
  query: ListQuery;
  currentUserId: number;
  today: string;
}

const RIGHT_ALIGNED: SortKey[] = ["deal_value"];

export function OpportunityTable({ rows, query, currentUserId, today }: Props) {
  const t = text.opportunities;

  function sortHref(key: SortKey): string {
    const dir = query.sort === key && query.dir === "asc" ? "desc" : "asc";
    const qs = serializeListQuery({ ...query, sort: key, dir, page: 1 }, currentUserId).toString();
    return qs ? `/opportunities?${qs}` : "/opportunities";
  }

  return (
    <Table>
      <TableHeader>
        <TableRow>
          {SORT_KEYS.map((key) => {
            const active = query.sort === key;
            const Icon = !active ? ArrowUpDown : query.dir === "asc" ? ArrowUp : ArrowDown;
            return (
              <TableHead
                key={key}
                aria-sort={active ? (query.dir === "asc" ? "ascending" : "descending") : "none"}
                className={RIGHT_ALIGNED.includes(key) ? "text-right" : undefined}
              >
                <Link
                  href={sortHref(key)}
                  className="inline-flex items-center gap-1 rounded-sm hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring"
                >
                  {t.columns[key]}
                  <Icon aria-hidden className={`size-3.5 ${active ? "" : "text-muted-foreground/60"}`} />
                </Link>
              </TableHead>
            );
          })}
        </TableRow>
      </TableHeader>
      <TableBody>
        {rows.map((row) => (
          <TableRow key={row.id}>
            <TableCell className="font-medium">
              <Link href={`/opportunities/${row.id}`} className="rounded-sm hover:underline focus-visible:outline-2 focus-visible:outline-ring">
                {row.name}
              </Link>
            </TableCell>
            <TableCell>
              <Link href={`/companies/${row.company_id}`} className="rounded-sm hover:underline focus-visible:outline-2 focus-visible:outline-ring">
                <CompanyName name={row.company_name} website={row.company_website} />
              </Link>
            </TableCell>
            <TableCell>
              <StageBadge stage={row.stage} />
            </TableCell>
            <TableCell>
              <NextActionCell nextAction={row.next_action} stage={row.stage} today={today} />
            </TableCell>
            <TableCell className="text-right tabular-nums">
              {row.deal_value === null ? <Muted>{t.noValue}</Muted> : formatEuro(row.deal_value)}
            </TableCell>
            <TableCell>
              {row.expected_close_date ? formatDate(row.expected_close_date) : <Muted>{t.noValue}</Muted>}
            </TableCell>
            <TableCell>{text.priority[row.priority]}</TableCell>
            <TableCell>
              <span title={row.owner_name}>{row.owner_initials}</span>
            </TableCell>
            <TableCell>
              {row.last_activity ? formatDate(toAmsterdamDate(row.last_activity)) : <Muted>{t.noValue}</Muted>}
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}

function Muted({ children }: { children: React.ReactNode }) {
  return <span className="text-muted-foreground">{children}</span>;
}
