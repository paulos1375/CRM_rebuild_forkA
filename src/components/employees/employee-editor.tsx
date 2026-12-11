"use client";

import { useState, useTransition } from "react";
import { deactivateEmployeeAction, renameEmployeeAction, setEmployeeLevelAction } from "@/app/settings/skill-actions";
import { PictureControls } from "./picture-controls";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import type { EmployeeSkills, Item, ItemKind } from "@/lib/domain/skills";
import { text } from "@/lib/text";

type Result = { status: string; errors?: { code: string }[]; message?: string };

function errorText(result: Result): string {
  if (result.errors?.[0]) return text.errors[result.errors[0].code as keyof typeof text.errors] as string;
  return result.message ?? text.errors.saveFailed;
}

const levelLabels = Object.fromEntries([0, 1, 2, 3, 4].map((n) => [String(n), `${n} ${text.levels[n]}`]));

/** The employee page: name, status and the skills and technologies with their levels (spec/09, Views). */
export function EmployeeEditor({ employee, items }: { employee: EmployeeSkills; items: (Item & { active: boolean })[] }) {
  return (
    <div className="space-y-6">
      <PictureControls employee={employee} />
      <Header employee={employee} />
      <div className="grid gap-6 lg:grid-cols-2">
        {(["skill", "technology"] as ItemKind[]).map((kind) => (
          <Levels key={kind} kind={kind} employee={employee} items={items.filter((i) => i.kind === kind)} />
        ))}
      </div>
    </div>
  );
}

function Header({ employee }: { employee: EmployeeSkills }) {
  const t = text.employeePage;
  const p = text.settings.propositions;
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState(employee.name);
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function run(action: () => Promise<Result>, done: () => void) {
    setError(null);
    startTransition(async () => {
      const result = await action();
      if (result.status === "ok") done();
      else setError(errorText(result));
    });
  }

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-3">
        {editing ? (
          <form
            className="flex flex-wrap items-end gap-2"
            noValidate
            onSubmit={(e) => {
              e.preventDefault();
              run(() => renameEmployeeAction(employee.id, name), () => setEditing(false));
            }}
          >
            <div className="space-y-1.5">
              <Label htmlFor="employee-name">{t.renameLabel}</Label>
              <Input id="employee-name" name="employee-name" autoComplete="off" value={name} onChange={(e) => setName(e.target.value)} autoFocus className="min-w-60" />
            </div>
            <Button type="submit" size="sm" disabled={pending}>
              {pending ? p.saving : p.save}
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={pending}
              onClick={() => {
                setEditing(false);
                setName(employee.name);
                setError(null);
              }}
            >
              {p.cancel}
            </Button>
          </form>
        ) : (
          <>
            <h1 className="min-w-0 break-words text-xl font-semibold">{employee.name}</h1>
            {!employee.active && <Badge variant="outline">{t.inactiveBadge}</Badge>}
            <Button size="sm" variant="outline" onClick={() => setEditing(true)}>
              {t.rename}
            </Button>
            {employee.active && (
              <Button size="sm" variant="outline" onClick={() => setConfirming(true)}>
                {t.deactivate}
              </Button>
            )}
          </>
        )}
      </div>
      {error && (
        <p role="alert" className="text-xs text-destructive">
          {error}
        </p>
      )}
      {confirming && (
        <Dialog open onOpenChange={(open) => !open && !pending && setConfirming(false)}>
          <DialogContent className="overscroll-contain">
            <DialogHeader>
              <DialogTitle className="break-words">{t.deactivateTitle(employee.name)}</DialogTitle>
              <DialogDescription>{t.deactivateBody}</DialogDescription>
            </DialogHeader>
            <DialogFooter>
              <Button variant="outline" onClick={() => setConfirming(false)} disabled={pending}>
                {p.cancel}
              </Button>
              <Button onClick={() => run(() => deactivateEmployeeAction(employee.id), () => setConfirming(false))} disabled={pending}>
                {pending ? t.deactivating : t.deactivate}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      )}
    </div>
  );
}

function Levels({ kind, employee, items }: { kind: ItemKind; employee: EmployeeSkills; items: (Item & { active: boolean })[] }) {
  const t = text.employeePage;
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const held = items
    .filter((i) => (employee.levels[i.id] ?? 0) > 0)
    .sort((a, b) => employee.levels[b.id] - employee.levels[a.id] || a.name.localeCompare(b.name, "en", { sensitivity: "base" }));
  const addable = items.filter((i) => i.active && (employee.levels[i.id] ?? 0) === 0);

  function set(itemId: number, level: number) {
    setError(null);
    startTransition(async () => {
      const result = await setEmployeeLevelAction(employee.id, itemId, level);
      if (result.status !== "ok") setError(errorText(result));
    });
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>{t.sections[kind]}</CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="space-y-1.5">
          <Label id={`add-${kind}`}>{t.addLabel[kind]}</Label>
          {addable.length === 0 ? (
            <p className="text-sm text-muted-foreground">{t.nothingToAdd}</p>
          ) : (
            <Select value="" items={Object.fromEntries(addable.map((i) => [String(i.id), i.name]))} disabled={pending} onValueChange={(v) => v && set(Number(v), 1)}>
              <SelectTrigger size="sm" aria-labelledby={`add-${kind}`} className="min-w-56">
                <SelectValue placeholder={t.addPlaceholder} />
              </SelectTrigger>
              <SelectContent>
                {addable.map((i) => (
                  <SelectItem key={i.id} value={String(i.id)}>
                    {i.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          )}
        </div>
        {error && (
          <p role="alert" className="text-xs text-destructive">
            {error}
          </p>
        )}
        {held.length === 0 ? (
          <div className="rounded-lg border border-dashed p-6 text-center text-sm text-muted-foreground">{t.noneYet[kind]}</div>
        ) : (
          <div className="rounded-lg border">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{t.columns.item}</TableHead>
                  <TableHead>{t.columns.level}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {held.map((i) => (
                  <TableRow key={i.id}>
                    <TableCell className="whitespace-normal break-words font-medium">
                      {i.name} {!i.active && <Badge variant="outline">{t.inactiveItem}</Badge>}
                    </TableCell>
                    <TableCell>
                      <Select value={String(employee.levels[i.id])} items={levelLabels} disabled={pending} onValueChange={(v) => v !== null && set(i.id, Number(v))}>
                        <SelectTrigger size="sm" aria-label={t.levelLabel(i.name)} className="min-w-40">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          {[0, 1, 2, 3, 4].map((n) => (
                            <SelectItem key={n} value={String(n)}>
                              {levelLabels[String(n)]}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
