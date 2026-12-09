"use client";

import { useState, useTransition } from "react";
import { addItem, renameItemAction, setItemActiveAction } from "@/app/settings/skill-actions";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import type { ItemRow } from "@/lib/data/skills";
import type { ItemKind } from "@/lib/domain/skills";
import { text } from "@/lib/text";

const kinds: ItemKind[] = ["skill", "technology"];

function errorText(result: { status: string; errors?: { code: string }[]; message?: string }): string {
  if (result.errors?.[0]) return text.errors[result.errors[0].code as keyof typeof text.errors] as string;
  return result.message ?? text.errors.saveFailed;
}

/** Skills and technologies: two groups, each with add, rename, deactivate and reactivate (spec/09, Views). */
export function SkillSettings({ rows }: { rows: ItemRow[] }) {
  const t = text.settings.skills;
  return (
    <Card>
      <CardHeader>
        <CardTitle>{t.title}</CardTitle>
        <CardDescription>{t.description}</CardDescription>
      </CardHeader>
      <CardContent className="grid gap-8 lg:grid-cols-2">
        {kinds.map((kind) => (
          <Group key={kind} kind={kind} rows={rows.filter((r) => r.kind === kind)} />
        ))}
      </CardContent>
    </Card>
  );
}

function Group({ kind, rows }: { kind: ItemKind; rows: ItemRow[] }) {
  const t = text.settings.skills;
  return (
    <section aria-labelledby={`items-${kind}`} className="space-y-4">
      <h2 id={`items-${kind}`} className="font-medium">
        {t.groups[kind]}
      </h2>
      <AddForm kind={kind} />
      {rows.length === 0 ? (
        <div className="rounded-lg border border-dashed p-6 text-center text-sm text-muted-foreground">{t.empty[kind]}</div>
      ) : (
        <div className="rounded-lg border">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{t.columns.name}</TableHead>
                <TableHead>{t.columns.status}</TableHead>
                <TableHead>{t.columns.employees}</TableHead>
                <TableHead className="w-0" />
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((row) => (
                <Row key={row.id} row={row} />
              ))}
            </TableBody>
          </Table>
        </div>
      )}
    </section>
  );
}

function AddForm({ kind }: { kind: ItemKind }) {
  const t = text.settings.skills;
  const p = text.settings.propositions;
  const [name, setName] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const inputId = `new-${kind}`;

  function submit(event: React.FormEvent) {
    event.preventDefault();
    setError(null);
    startTransition(async () => {
      const result = await addItem(name, kind);
      if (result.status === "ok") setName("");
      else setError(errorText(result));
    });
  }

  return (
    <form onSubmit={submit} className="flex flex-wrap items-end gap-2" noValidate>
      <div className="min-w-48 flex-1 space-y-1.5">
        <Label htmlFor={inputId}>{t.addLabel[kind]}</Label>
        <Input
          id={inputId}
          name={inputId}
          autoComplete="off"
          value={name}
          onChange={(e) => setName(e.target.value)}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? `${inputId}-error` : undefined}
        />
      </div>
      <Button type="submit" disabled={pending}>
        {pending ? p.adding : t.addButton[kind]}
      </Button>
      {error && (
        <p id={`${inputId}-error`} role="alert" className="basis-full text-xs text-destructive">
          {error}
        </p>
      )}
    </form>
  );
}

function Row({ row }: { row: ItemRow }) {
  const t = text.settings.skills;
  const p = text.settings.propositions;
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState(row.name);
  const [error, setError] = useState<string | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [pending, startTransition] = useTransition();

  function run(action: () => Promise<{ status: string; errors?: { code: string }[]; message?: string }>, done: () => void) {
    setError(null);
    startTransition(async () => {
      const result = await action();
      if (result.status === "ok") done();
      else setError(errorText(result));
    });
  }

  return (
    <TableRow>
      <TableCell className="max-w-64 whitespace-normal break-words font-medium">
        {editing ? (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              run(() => renameItemAction(row.id, name), () => setEditing(false));
            }}
            className="flex flex-wrap items-center gap-2"
            noValidate
          >
            <Input
              aria-label={p.renameLabel(row.name)}
              name={`item-${row.id}`}
              autoComplete="off"
              value={name}
              onChange={(e) => setName(e.target.value)}
              aria-invalid={error ? true : undefined}
              className="min-w-40 flex-1"
              autoFocus
            />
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
                setName(row.name);
                setError(null);
              }}
            >
              {p.cancel}
            </Button>
          </form>
        ) : (
          row.name
        )}
        {error && (
          <p role="alert" className="mt-1 text-xs font-normal text-destructive">
            {error}
          </p>
        )}
      </TableCell>
      <TableCell>
        <Badge variant="outline">{row.active ? p.active : p.inactive}</Badge>
      </TableCell>
      <TableCell className="text-muted-foreground">{t.employees(row.used_by)}</TableCell>
      <TableCell>
        <div className="flex justify-end gap-2">
          {!editing && (
            <Button
              size="sm"
              variant="outline"
              aria-label={`${p.rename} ${row.name}`}
              onClick={() => {
                setName(row.name);
                setError(null);
                setEditing(true);
              }}
            >
              {p.rename}
            </Button>
          )}
          {!editing &&
            (row.active ? (
              <Button size="sm" variant="outline" aria-label={`${p.deactivate} ${row.name}`} onClick={() => setConfirming(true)}>
                {p.deactivate}
              </Button>
            ) : (
              <Button
                size="sm"
                variant="outline"
                aria-label={`${t.reactivate} ${row.name}`}
                disabled={pending}
                onClick={() => run(() => setItemActiveAction(row.id, true), () => {})}
              >
                {t.reactivate}
              </Button>
            ))}
        </div>
        {confirming && (
          <Dialog open onOpenChange={(open) => !open && !pending && setConfirming(false)}>
            <DialogContent className="overscroll-contain">
              <DialogHeader>
                <DialogTitle className="break-words">{p.deactivateTitle(row.name)}</DialogTitle>
                <DialogDescription>{t.deactivateBody}</DialogDescription>
              </DialogHeader>
              {error && (
                <p role="alert" className="text-sm text-destructive">
                  {error}
                </p>
              )}
              <DialogFooter>
                <Button variant="outline" onClick={() => setConfirming(false)} disabled={pending}>
                  {p.cancel}
                </Button>
                <Button onClick={() => run(() => setItemActiveAction(row.id, false), () => setConfirming(false))} disabled={pending}>
                  {pending ? p.deactivating : p.deactivate}
                </Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>
        )}
      </TableCell>
    </TableRow>
  );
}
