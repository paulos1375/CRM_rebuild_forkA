import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import { Suspense } from "react";
import { type ArchivableRecord, getArchivedRows } from "@/lib/data/archiving";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { text } from "@/lib/text";

const PATH: Record<ArchivableRecord, string> = { company: "/companies", contact: "/contacts", opportunity: "/opportunities" };

/** The Archived view of an area: every archived record, by name. Restore from the record's page. */
export function ArchivedView({ record }: { record: ArchivableRecord }) {
  const t = text.archive;
  return (
    <main id="main-content" className="mx-auto w-full max-w-screen-2xl space-y-4 px-6 py-6">
      <Link href={PATH[record]} className="inline-flex items-center gap-1 rounded-sm text-sm text-muted-foreground hover:underline focus-visible:outline-2 focus-visible:outline-ring">
        <ArrowLeft aria-hidden className="size-4" />
        {t.backTo[record]}
      </Link>
      <h1 className="text-xl font-semibold">{t.titles[record]}</h1>
      <Suspense fallback={<p className="text-sm text-muted-foreground">{t.loading}</p>}>
        <ArchivedTable record={record} />
      </Suspense>
    </main>
  );
}

async function ArchivedTable({ record }: { record: ArchivableRecord }) {
  const rows = await getArchivedRows(record);
  const t = text.archive;
  if (rows.length === 0) {
    return <div className="rounded-lg border border-dashed p-10 text-center text-sm text-muted-foreground">{t.emptyArchived}</div>;
  }
  return (
    <div className="rounded-lg border">
      <Table>
        <TableHeader>
          <TableRow>
            {t.columns[record].map((label) => (
              <TableHead key={label}>{label}</TableHead>
            ))}
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.map((row) => (
            <TableRow key={row.id}>
              <TableCell className="font-medium">
                <Link href={`${PATH[record]}/${row.id}`} className="rounded-sm hover:underline focus-visible:outline-2 focus-visible:outline-ring">
                  {row.title}
                </Link>
              </TableCell>
              {row.cells.map((cell, i) => (
                <TableCell key={i}>{cell}</TableCell>
              ))}
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}
