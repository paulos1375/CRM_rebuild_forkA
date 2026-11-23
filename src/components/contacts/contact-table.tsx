import Link from "next/link";
import { CompanyName } from "@/components/company/company-logo";
import { SortableHead } from "@/components/lists/sortable-head";
import { Table, TableBody, TableCell, TableHeader, TableRow } from "@/components/ui/table";
import { CONTACT_SORT_KEYS, contactName, serializeContactQuery, type ContactListRow, type ContactQuery } from "@/lib/contact-list";
import { toAmsterdamDate } from "@/lib/domain/dates";
import { formatDate } from "@/lib/format";
import { text } from "@/lib/text";

export function ContactTable({ rows, query }: { rows: ContactListRow[]; query: ContactQuery }) {
  const t = text.contacts;
  const sortHref = (key: (typeof CONTACT_SORT_KEYS)[number]) => {
    const dir = query.sort === key && query.dir === "asc" ? "desc" : "asc";
    const qs = serializeContactQuery({ ...query, sort: key, dir, page: 1 }).toString();
    return qs ? `/contacts?${qs}` : "/contacts";
  };

  return (
    <Table>
      <TableHeader>
        <TableRow>
          {CONTACT_SORT_KEYS.map((key) => (
            <SortableHead key={key} label={t.columns[key]} href={sortHref(key)} active={query.sort === key} dir={query.dir} />
          ))}
        </TableRow>
      </TableHeader>
      <TableBody>
        {rows.map((row) => (
          <TableRow key={row.id}>
            <TableCell className="font-medium">
              <Link href={`/contacts/${row.id}`} className="rounded-sm hover:underline focus-visible:outline-2 focus-visible:outline-ring">
                {contactName(row)}
              </Link>
            </TableCell>
            <TableCell>{row.email ? <a href={`mailto:${row.email}`} className="hover:underline">{row.email}</a> : <Muted />}</TableCell>
            <TableCell>{row.phone ?? <Muted />}</TableCell>
            <TableCell>
              {row.company_id !== null && row.company_name ? (
                <Link href={`/companies/${row.company_id}`} className="rounded-sm hover:underline focus-visible:outline-2 focus-visible:outline-ring">
                  <CompanyName name={row.company_name} website={row.company_website} />
                </Link>
              ) : (
                <Muted />
              )}
            </TableCell>
            <TableCell>
              <span title={row.owner_name}>{row.owner_initials}</span>
            </TableCell>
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
