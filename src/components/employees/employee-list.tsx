"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { addEmployee } from "@/app/settings/skill-actions";
import { Badge } from "@/components/ui/badge";
import { EmployeeAvatar } from "./employee-avatar";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { topItems, type EmployeeSkills, type Item } from "@/lib/domain/skills";
import { text } from "@/lib/text";

const ANY = "any";

/** The overview of employees: all their skills and technologies with levels, and a filter on an item with a minimum level (spec/09, Views). */
export function EmployeeList({ employees, items }: { employees: EmployeeSkills[]; items: Item[] }) {
  const t = text.employeeList;
  const [itemId, setItemId] = useState(ANY);
  const [level, setLevel] = useState("1");
  const shown = itemId === ANY ? employees : employees.filter((e) => (e.levels[Number(itemId)] ?? 0) >= Number(level));
  const itemLabels = { [ANY]: t.anyItem, ...Object.fromEntries(items.map((i) => [String(i.id), i.name])) };
  const levelLabels = Object.fromEntries([1, 2, 3, 4].map((n) => [String(n), `${n} ${text.levels[n]}`]));
  const skills = items.filter((i) => i.kind === "skill");
  const technologies = items.filter((i) => i.kind === "technology");

  return (
    <div className="space-y-4">
      <AddForm />
      <div role="group" aria-label={t.filterLabel} className="flex flex-wrap items-end gap-3">
        <div className="space-y-1.5">
          <Label id="employee-filter-item">{t.filterItem}</Label>
          <Select value={itemId} items={itemLabels} onValueChange={(v) => v !== null && setItemId(v)}>
            <SelectTrigger size="sm" aria-labelledby="employee-filter-item" className="min-w-48">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={ANY}>{t.anyItem}</SelectItem>
              {items.map((i) => (
                <SelectItem key={i.id} value={String(i.id)}>
                  {i.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        {itemId !== ANY && (
          <div className="space-y-1.5">
            <Label id="employee-filter-level">{t.filterLevel}</Label>
            <Select value={level} items={levelLabels} onValueChange={(v) => v !== null && setLevel(v)}>
              <SelectTrigger size="sm" aria-labelledby="employee-filter-level" className="min-w-40">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {[1, 2, 3, 4].map((n) => (
                  <SelectItem key={n} value={String(n)}>
                    {n} {text.levels[n]}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        )}
      </div>

      {employees.length === 0 ? (
        <div className="rounded-lg border border-dashed p-10 text-center text-sm text-muted-foreground">{t.empty}</div>
      ) : shown.length === 0 ? (
        <div className="rounded-lg border border-dashed p-10 text-center text-sm text-muted-foreground">{t.noMatch}</div>
      ) : (
        <div className="rounded-lg border">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{t.columns.name}</TableHead>
                <TableHead>{t.columns.skills}</TableHead>
                <TableHead>{t.columns.technologies}</TableHead>
                <TableHead>{t.columns.status}</TableHead>
                <TableHead>
                  <span className="sr-only">{t.columns.edit}</span>
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {shown.map((e) => (
                <TableRow key={e.id}>
                  <TableCell className="max-w-64 whitespace-normal break-words align-top font-medium">
                    <Link href={`/employees/${e.id}`} className="inline-flex items-center gap-2 rounded-sm underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-ring">
                      <EmployeeAvatar id={e.id} name={e.name} pictureKey={e.pictureKey} size="md" named />
                      <span>{e.name}</span>
                    </Link>
                  </TableCell>
                  <TableCell className="whitespace-normal align-top">
                    <Levels employee={e} items={skills} none={t.noSkills} />
                  </TableCell>
                  <TableCell className="whitespace-normal align-top">
                    <Levels employee={e} items={technologies} none={t.noTechnologies} />
                  </TableCell>
                  <TableCell className="align-top">
                    <Badge variant="outline">{e.active ? text.settings.propositions.active : text.settings.propositions.inactive}</Badge>
                  </TableCell>
                  <TableCell className="text-right align-top">
                    <Link href={`/employees/${e.id}`} aria-label={t.editSkillsOf(e.name)} className={buttonVariants({ variant: "outline", size: "sm" })}>
                      {t.editSkills}
                    </Link>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}
      <p className="text-sm text-muted-foreground" aria-live="polite">
        {t.showing(shown.length, employees.length)}
      </p>
    </div>
  );
}

/** The items an employee has, highest level first, as small labels such as "Architecture 3". */
function Levels({ employee, items, none }: { employee: EmployeeSkills; items: Item[]; none: string }) {
  const held = topItems(employee, items, items.length);
  if (held.length === 0) return <span className="text-muted-foreground">{none}</span>;
  return (
    <ul className="flex flex-wrap gap-1.5">
      {held.map((i) => (
        <li key={i.id}>
          <Badge variant="secondary">
            {i.name} {i.level}
          </Badge>
        </li>
      ))}
    </ul>
  );
}

function AddForm() {
  const t = text.employeeList;
  const router = useRouter();
  const [name, setName] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function submit(event: React.FormEvent) {
    event.preventDefault();
    setError(null);
    startTransition(async () => {
      const result = await addEmployee(name);
      if (result.status === "ok") {
        setName("");
        // The skills are added on the employee page, so go there straight away.
        if ("id" in result) router.push(`/employees/${result.id}`);
      } else if (result.status === "error") setError(result.errors?.[0] ? text.errors[result.errors[0].code] : (result.message ?? text.errors.saveFailed));
    });
  }

  return (
    <form onSubmit={submit} className="flex flex-wrap items-end gap-2" noValidate>
      <div className="min-w-60 flex-1 space-y-1.5 sm:max-w-sm">
        <Label htmlFor="new-employee">{t.addLabel}</Label>
        <Input
          id="new-employee"
          name="new-employee"
          autoComplete="off"
          value={name}
          onChange={(e) => setName(e.target.value)}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? "new-employee-error" : undefined}
        />
      </div>
      <Button type="submit" disabled={pending}>
        {pending ? text.settings.propositions.adding : t.addButton}
      </Button>
      <p className="basis-full text-xs text-muted-foreground">{t.addHint}</p>
      {error && (
        <p id="new-employee-error" role="alert" className="basis-full text-xs text-destructive">
          {error}
        </p>
      )}
    </form>
  );
}
