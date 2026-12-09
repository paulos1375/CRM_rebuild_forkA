"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { addEmployee } from "@/app/settings/skill-actions";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { topItems, type EmployeeSkills, type Item } from "@/lib/domain/skills";
import { text } from "@/lib/text";

const ANY = "any";

/** The employee list: name, three highest items, a filter on an item with a minimum level (spec/09, Views). */
export function EmployeeSettings({ employees, items }: { employees: EmployeeSkills[]; items: Item[] }) {
  const t = text.settings.employees;
  const [itemId, setItemId] = useState(ANY);
  const [level, setLevel] = useState("1");
  const shown =
    itemId === ANY ? employees : employees.filter((e) => (e.levels[Number(itemId)] ?? 0) >= Number(level));
  const itemLabels = { [ANY]: t.anyItem, ...Object.fromEntries(items.map((i) => [String(i.id), i.name])) };
  const levelLabels = Object.fromEntries([1, 2, 3, 4].map((n) => [String(n), `${n} ${text.levels[n]}`]));

  return (
    <Card>
      <CardHeader>
        <CardTitle>{t.title}</CardTitle>
        <CardDescription>{t.description}</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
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
          <div className="rounded-lg border border-dashed p-8 text-center text-sm text-muted-foreground">{t.empty}</div>
        ) : shown.length === 0 ? (
          <div className="rounded-lg border border-dashed p-8 text-center text-sm text-muted-foreground">{t.noMatch}</div>
        ) : (
          <div className="rounded-lg border">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{t.columns.name}</TableHead>
                  <TableHead>{t.columns.topItems}</TableHead>
                  <TableHead>{t.columns.status}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {shown.map((e) => {
                  const top = topItems(e, items, 3);
                  return (
                    <TableRow key={e.id}>
                      <TableCell className="max-w-64 whitespace-normal break-words font-medium">
                        <Link
                          href={`/settings/employees/${e.id}`}
                          className="rounded-sm underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-ring"
                        >
                          {e.name}
                        </Link>
                      </TableCell>
                      <TableCell className="whitespace-normal">
                        {top.length === 0 ? (
                          <span className="text-muted-foreground">{t.noSkills}</span>
                        ) : (
                          <ul className="flex flex-wrap gap-1.5">
                            {top.map((i) => (
                              <li key={i.id}>
                                <Badge variant="secondary">
                                  {i.name} {i.level}
                                </Badge>
                              </li>
                            ))}
                          </ul>
                        )}
                      </TableCell>
                      <TableCell>
                        <Badge variant="outline">{e.active ? text.settings.propositions.active : text.settings.propositions.inactive}</Badge>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </div>
        )}
      </CardContent>
    </Card>
  );
}

function AddForm() {
  const t = text.settings.employees;
  const [name, setName] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function submit(event: React.FormEvent) {
    event.preventDefault();
    setError(null);
    startTransition(async () => {
      const result = await addEmployee(name);
      if (result.status === "ok") setName("");
      else if (result.status === "error") setError(result.errors?.[0] ? text.errors[result.errors[0].code] : (result.message ?? text.errors.saveFailed));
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
      {error && (
        <p id="new-employee-error" role="alert" className="basis-full text-xs text-destructive">
          {error}
        </p>
      )}
    </form>
  );
}
