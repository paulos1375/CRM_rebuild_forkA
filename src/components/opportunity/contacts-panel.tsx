import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { contactIsElsewhere } from "@/lib/domain/relations";
import type { OpportunityDetail } from "@/lib/data/opportunity-detail";
import { text } from "@/lib/text";

export function ContactsPanel({ detail }: { detail: OpportunityDetail }) {
  const t = text.opportunity;
  if (detail.contacts.length === 0) {
    return <p className="text-sm text-muted-foreground">{t.noContacts}</p>;
  }
  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead>{t.contactColumns.name}</TableHead>
          <TableHead>{t.contactColumns.role}</TableHead>
          <TableHead>{t.contactColumns.company}</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {detail.contacts.map((c) => {
          const elsewhere = contactIsElsewhere(c.company_id, detail.company.id);
          return (
            <TableRow key={c.link_id}>
              <TableCell className="font-medium">
                {c.name}
                {c.archived && (
                  <Badge variant="outline" className="ml-2">
                    {t.archivedContact}
                  </Badge>
                )}
              </TableCell>
              <TableCell>{text.contactRole[c.role]}</TableCell>
              <TableCell>
                {elsewhere ? (
                  <span className="text-muted-foreground">{c.company_name ? t.nowAt(c.company_name) : t.noCompany}</span>
                ) : (
                  c.company_name
                )}
              </TableCell>
            </TableRow>
          );
        })}
      </TableBody>
    </Table>
  );
}
