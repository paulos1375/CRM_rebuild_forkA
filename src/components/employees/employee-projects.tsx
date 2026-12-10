import Link from "next/link";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import type { Item } from "@/lib/domain/skills";
import { describeRequirements } from "@/lib/domain/staffing";
import type { EmployeeProject } from "@/lib/data/staffing";
import { formatDate } from "@/lib/format";
import { text } from "@/lib/text";

/** The projects an employee works on and the FTE booked today (spec/11, Employee page). */
export function EmployeeProjects({
  projects,
  items,
  bookedToday,
  overAllocated,
}: {
  projects: EmployeeProject[];
  items: Item[];
  bookedToday: number;
  overAllocated: boolean;
}) {
  const t = text.staffing.employee;
  return (
    <Card>
      <CardHeader>
        <CardTitle>{t.title}</CardTitle>
        <p className="text-sm text-muted-foreground">{t.booked(bookedToday)}</p>
        {overAllocated && <p className="text-sm text-amber-700">{t.overAllocated}</p>}
      </CardHeader>
      <CardContent>
        {projects.length === 0 ? (
          <p className="text-sm text-muted-foreground">{t.empty}</p>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{t.columns.project}</TableHead>
                <TableHead>{t.columns.kind}</TableHead>
                <TableHead>{t.columns.requirements}</TableHead>
                <TableHead>{t.columns.fte}</TableHead>
                <TableHead>{t.columns.period}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {projects.map((p) => (
                <TableRow key={p.roleNeedId}>
                  <TableCell className="max-w-72 whitespace-normal">
                    <Link href={`/projects/${p.projectId}`} className="rounded-sm font-medium hover:underline focus-visible:outline-2 focus-visible:outline-ring">
                      {p.projectName}
                    </Link>
                  </TableCell>
                  <TableCell>{text.project.kind[p.kind]}</TableCell>
                  <TableCell className="whitespace-normal">{describeRequirements(items, p.items)}</TableCell>
                  <TableCell className="tabular-nums">{p.fte.toFixed(1)}</TableCell>
                  <TableCell className="tabular-nums">{text.project.list.period(formatDate(p.start), formatDate(p.end))}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </CardContent>
    </Card>
  );
}
