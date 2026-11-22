"use client";

import { useRef, useState, useTransition } from "react";
import { addProposition, deactivatePropositionAction, renamePropositionAction } from "@/app/settings/actions";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import type { PropositionRow } from "@/lib/data/propositions";
import { text } from "@/lib/text";

/** The proposition list: add, rename and deactivate (spec/03, Navigation; spec/01, Proposition). */
export function PropositionSettings({ rows }: { rows: PropositionRow[] }) {
  const t = text.settings.propositions;
  return (
    <Card>
      <CardHeader>
        <CardTitle>{t.title}</CardTitle>
        <CardDescription>{t.description}</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <AddForm />
        {rows.length === 0 ? (
          <div className="rounded-lg border border-dashed p-8 text-center text-sm text-muted-foreground">{t.empty}</div>
        ) : (
          <div className="rounded-lg border">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{t.columns.name}</TableHead>
                  <TableHead>{t.columns.status}</TableHead>
                  <TableHead>{t.columns.usedBy}</TableHead>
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
      </CardContent>
    </Card>
  );
}

function errorText(result: { status: string; errors?: { code: string }[]; message?: string }): string {
  if (result.errors?.[0]) return text.errors[result.errors[0].code as keyof typeof text.errors] as string;
  return result.message ?? text.errors.saveFailed;
}

function AddForm() {
  const t = text.settings.propositions;
  const [name, setName] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const input = useRef<HTMLInputElement>(null);

  function submit(event: React.FormEvent) {
    event.preventDefault();
    setError(null);
    startTransition(async () => {
      const result = await addProposition(name);
      if (result.status === "ok") {
        setName("");
        return;
      }
      setError(errorText(result));
      input.current?.focus();
    });
  }

  return (
    <form onSubmit={submit} className="flex flex-wrap items-end gap-2" noValidate>
      <div className="min-w-60 flex-1 space-y-1.5 sm:max-w-sm">
        <Label htmlFor="new-proposition">{t.addLabel}</Label>
        <Input
          ref={input}
          id="new-proposition"
          name="new-proposition"
          autoComplete="off"
          value={name}
          onChange={(e) => setName(e.target.value)}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? "new-proposition-error" : undefined}
        />
      </div>
      <Button type="submit" disabled={pending}>
        {pending ? t.adding : t.addButton}
      </Button>
      {error && (
        <p id="new-proposition-error" role="alert" className="basis-full text-xs text-destructive">
          {error}
        </p>
      )}
    </form>
  );
}

function Row({ row }: { row: PropositionRow }) {
  const t = text.settings.propositions;
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState(row.name);
  const [error, setError] = useState<string | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [pending, startTransition] = useTransition();

  function save(event: React.FormEvent) {
    event.preventDefault();
    setError(null);
    startTransition(async () => {
      const result = await renamePropositionAction(row.id, name);
      if (result.status === "ok") setEditing(false);
      else setError(errorText(result));
    });
  }

  function deactivate() {
    setError(null);
    startTransition(async () => {
      const result = await deactivatePropositionAction(row.id);
      if (result.status === "ok") setConfirming(false);
      else setError(errorText(result));
    });
  }

  return (
    <TableRow>
      <TableCell className="max-w-96 whitespace-normal break-words font-medium">
        {editing ? (
          <form onSubmit={save} className="flex flex-wrap items-center gap-2" noValidate>
            <Input
              aria-label={t.renameLabel(row.name)}
              name={`proposition-${row.id}`}
              autoComplete="off"
              value={name}
              onChange={(e) => setName(e.target.value)}
              aria-invalid={error ? true : undefined}
              className="min-w-48 flex-1"
              autoFocus
            />
            <Button type="submit" size="sm" disabled={pending}>
              {pending ? t.saving : t.save}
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
              {t.cancel}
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
        <Badge variant="outline">{row.active ? t.active : t.inactive}</Badge>
      </TableCell>
      <TableCell className="text-muted-foreground">{t.usedBy(row.used_by)}</TableCell>
      <TableCell>
        <div className="flex justify-end gap-2">
          {!editing && (
            <Button
              size="sm"
              variant="outline"
              onClick={() => {
                setName(row.name);
                setError(null);
                setEditing(true);
              }}
              aria-label={`${t.rename} ${row.name}`}
            >
              {t.rename}
            </Button>
          )}
          {row.active && !editing && (
            <Button size="sm" variant="outline" onClick={() => setConfirming(true)} aria-label={`${t.deactivate} ${row.name}`}>
              {t.deactivate}
            </Button>
          )}
        </div>
        {confirming && (
          <Dialog open onOpenChange={(open) => !open && !pending && setConfirming(false)}>
            <DialogContent className="overscroll-contain">
              <DialogHeader>
                <DialogTitle className="break-words">{t.deactivateTitle(row.name)}</DialogTitle>
                <DialogDescription>{t.deactivateBody}</DialogDescription>
              </DialogHeader>
              {error && (
                <p role="alert" className="text-sm text-destructive">
                  {error}
                </p>
              )}
              <DialogFooter>
                <Button variant="outline" onClick={() => setConfirming(false)} disabled={pending}>
                  {t.cancel}
                </Button>
                <Button onClick={deactivate} disabled={pending}>
                  {pending ? t.deactivating : t.deactivate}
                </Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>
        )}
      </TableCell>
    </TableRow>
  );
}
