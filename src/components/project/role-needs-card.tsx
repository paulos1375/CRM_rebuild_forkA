"use client";

import { Pencil, Trash2, UserPlus } from "lucide-react";
import { useState, useTransition } from "react";
import type { ActionResult } from "@/app/action-support";
import { addRoleNeedAction, pickEmployeeAction, removeRoleNeedAction, updateRoleNeedAction } from "@/app/projects/staffing-actions";
import { EmployeeAvatar } from "@/components/employees/employee-avatar";
import { ConfirmDialog } from "@/components/opportunity/confirm-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { FTE_STEPS, type RoleNeedWarning } from "@/lib/domain/staffing";
import type { ItemKind, RequiredItem } from "@/lib/domain/skills";
import { text } from "@/lib/text";

export interface ItemChoice {
  id: number;
  name: string;
  kind: ItemKind;
  active: boolean;
}

export interface Candidate {
  id: number;
  name: string;
  pictureKey: string | null;
  /** The most FTE this person already has on other active projects during this project's period. */
  booked: number;
  levels: { name: string; level: number }[];
}

export interface RoleNeedView {
  id: number;
  fte: number;
  items: RequiredItem[];
  /** "Architecture 3+, Azure 2+ or AWS 2+" */
  description: string;
  employeeId: number | null;
  employeeName: string | null;
  employeePictureKey: string | null;
  warnings: RoleNeedWarning[];
  candidates: Candidate[];
}

const t = text.staffing;

function message(result: ActionResult): string {
  if (result.status !== "error") return result.status === "ok" ? "" : text.errors.saveFailed;
  if (result.errors?.[0]) return t.fieldErrors[result.errors[0].code] ?? text.errors.saveFailed;
  return result.message ?? text.errors.saveFailed;
}

/** Runs an action, closes on success and shows the reason on failure. */
function useAction(onDone: () => void) {
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  function run(action: () => Promise<ActionResult>) {
    setError(null);
    startTransition(async () => {
      try {
        const result = await action();
        if (result.status === "ok") onDone();
        else setError(message(result));
      } catch {
        setError(text.errors.saveFailed);
      }
    });
  }
  return { run, error, pending };
}

type Mode = { kind: "add" } | { kind: "edit" | "pick" | "remove"; need: RoleNeedView } | null;

/** The Roles needed card of a project: one line per role need, with Add, Edit, Remove and Pick (spec/11, Views). */
export function RoleNeedsCard({
  projectId,
  needs,
  items,
  editable,
  period,
  onChanged,
}: {
  projectId: number;
  needs: RoleNeedView[];
  items: ItemChoice[];
  editable: boolean;
  period: string;
  /** Called after a role was added, changed, removed or filled, so a screen that holds the data can read it again. */
  onChanged?: () => void;
}) {
  const [mode, setMode] = useState<Mode>(null);
  const names = new Map(items.map((i) => [i.id, i.name]));
  const close = () => setMode(null);

  return (
    <Card id="roles-needed">
      <CardHeader className="flex flex-row items-center justify-between gap-2">
        <CardTitle>{t.title}</CardTitle>
        {editable && (
          <Button size="sm" variant="outline" onClick={() => setMode({ kind: "add" })}>
            {t.add}
          </Button>
        )}
      </CardHeader>
      <CardContent className="space-y-3">
        {needs.length === 0 ? (
          <p className="text-sm text-muted-foreground">{editable ? t.empty : t.emptyReadOnly}</p>
        ) : (
          <ul className="divide-y rounded-lg border">
            {needs.map((need) => (
              <li key={need.id} className="flex flex-wrap items-start justify-between gap-3 p-3" data-testid="role-need">
                <div className="min-w-0 space-y-1.5">
                  <div className="flex flex-wrap gap-1.5" aria-label={need.description}>
                    {need.items.map((r) => (
                      <Badge key={r.itemId} variant="outline">
                        {names.get(r.itemId) ?? "?"}
                        {r.minimum > 1 ? ` ${r.minimum}+` : ""}
                      </Badge>
                    ))}
                  </div>
                  <p className="text-sm">
                    <span className="text-muted-foreground">{t.fte(need.fte)}</span>
                    {" · "}
                    {need.employeeName && need.employeeId !== null ? (
                      <span className="inline-flex items-center gap-1.5 align-middle">
                        <EmployeeAvatar id={need.employeeId} name={need.employeeName} pictureKey={need.employeePictureKey} size="sm" named />
                        <span className="font-medium">{need.employeeName}</span>
                      </span>
                    ) : <span className="font-medium text-amber-700">{t.notFilled}</span>}
                  </p>
                  {need.warnings.filter((w) => w !== "not_filled").map((w) => (
                    <p key={w} className="text-sm text-amber-700">
                      {t.warnings[w]}
                    </p>
                  ))}
                </div>
                {editable && (
                  <div className="flex shrink-0 gap-1">
                    <Button size="sm" variant="outline" aria-label={`${need.employeeId === null ? t.pick : t.change}: ${need.description}`} onClick={() => setMode({ kind: "pick", need })}>
                      <UserPlus aria-hidden className="size-4" />
                      {need.employeeId === null ? t.pick : t.change}
                    </Button>
                    <Button size="icon-sm" variant="ghost" aria-label={`${t.edit}: ${need.description}`} onClick={() => setMode({ kind: "edit", need })}>
                      <Pencil aria-hidden className="size-4" />
                    </Button>
                    <Button size="icon-sm" variant="ghost" aria-label={`${t.remove}: ${need.description}`} onClick={() => setMode({ kind: "remove", need })}>
                      <Trash2 aria-hidden className="size-4" />
                    </Button>
                  </div>
                )}
              </li>
            ))}
          </ul>
        )}
        {!editable && needs.length > 0 && <p className="text-sm text-muted-foreground">{t.readOnly}</p>}
      </CardContent>
      {mode?.kind === "add" && <RoleNeedDialog projectId={projectId} items={items} onClose={close} onChanged={onChanged} />}
      {mode?.kind === "edit" && <RoleNeedDialog projectId={projectId} items={items} need={mode.need} onClose={close} onChanged={onChanged} />}
      {mode?.kind === "pick" && <PickDialog projectId={projectId} need={mode.need} period={period} onClose={close} onChanged={onChanged} />}
      {mode?.kind === "remove" && <RemoveDialog projectId={projectId} need={mode.need} onClose={close} onChanged={onChanged} />}
    </Card>
  );
}

function RoleNeedDialog({ projectId, items, need, onClose, onChanged }: { projectId: number; items: ItemChoice[]; need?: RoleNeedView; onClose: () => void; onChanged?: () => void }) {
  const d = t.dialog;
  const [fte, setFte] = useState(need?.fte ?? 1);
  const [minimums, setMinimums] = useState<Record<number, number>>(Object.fromEntries((need?.items ?? []).map((r) => [r.itemId, r.minimum])));
  const { run, error, pending } = useAction(() => {
    onChanged?.();
    onClose();
  });
  const existing = new Set((need?.items ?? []).map((r) => r.itemId));

  function toggle(id: number, on: boolean) {
    setMinimums((current) => {
      const next = { ...current };
      if (on) next[id] = 1;
      else delete next[id];
      return next;
    });
  }

  function submit(event: React.FormEvent) {
    event.preventDefault();
    const input = { fte, items: Object.entries(minimums).map(([id, minimum]) => ({ itemId: Number(id), minimum })) };
    run(() => (need ? updateRoleNeedAction(projectId, need.id, input) : addRoleNeedAction(projectId, input)));
  }

  const fteLabels = Object.fromEntries(FTE_STEPS.map((f) => [String(f), f.toFixed(1)]));
  const levelLabels = Object.fromEntries([1, 2, 3, 4].map((n) => [String(n), `${n} ${text.levels[n]}`]));

  return (
    <Dialog open onOpenChange={(open) => !open && !pending && onClose()}>
      <DialogContent className="max-h-[85vh] overflow-y-auto overscroll-contain">
        <form onSubmit={submit} className="space-y-4">
          <DialogHeader>
            <DialogTitle>{need ? d.editTitle : d.addTitle}</DialogTitle>
            <DialogDescription>{d.description}</DialogDescription>
          </DialogHeader>
          <div className="space-y-1.5">
            <Label id="role-fte">{d.fte}</Label>
            <Select value={String(fte)} items={fteLabels} disabled={pending} onValueChange={(v) => v !== null && setFte(Number(v))}>
              <SelectTrigger size="sm" aria-labelledby="role-fte" className="min-w-28">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {FTE_STEPS.map((f) => (
                  <SelectItem key={f} value={String(f)}>
                    {f.toFixed(1)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          {(["skill", "technology"] as ItemKind[]).map((kind) => {
            const list = items.filter((i) => i.kind === kind && (i.active || existing.has(i.id)));
            return (
              <fieldset key={kind} className="space-y-2">
                <legend className="text-sm font-medium">{kind === "skill" ? d.skills : d.technologies}</legend>
                {list.length === 0 && <p className="text-sm text-muted-foreground">{d.noItems}</p>}
                {list.map((i) => {
                  const on = minimums[i.id] !== undefined;
                  return (
                    <div key={i.id} className="flex items-center justify-between gap-3">
                      <label className="flex min-w-0 items-center gap-2 text-sm">
                        <Checkbox checked={on} disabled={pending} onCheckedChange={(checked) => toggle(i.id, checked === true)} />
                        <span className="break-words">{i.name}</span>
                      </label>
                      {on && (
                        <Select value={String(minimums[i.id])} items={levelLabels} disabled={pending} onValueChange={(v) => v !== null && setMinimums((m) => ({ ...m, [i.id]: Number(v) }))}>
                          <SelectTrigger size="sm" aria-label={d.minimum(i.name)} className="min-w-40">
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
                      )}
                    </div>
                  );
                })}
              </fieldset>
            );
          })}
          {error && (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          )}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose} disabled={pending}>
              {d.cancel}
            </Button>
            <Button type="submit" disabled={pending}>
              {pending ? d.saving : d.save}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function PickDialog({ projectId, need, period, onClose, onChanged }: { projectId: number; need: RoleNeedView; period: string; onClose: () => void; onChanged?: () => void }) {
  const d = t.pickDialog;
  const { run, error, pending } = useAction(() => {
    onChanged?.();
    onClose();
  });
  return (
    <Dialog open onOpenChange={(open) => !open && !pending && onClose()}>
      <DialogContent className="max-h-[85vh] overflow-y-auto overscroll-contain">
        <DialogHeader>
          <DialogTitle className="break-words">{d.title(need.description)}</DialogTitle>
          <DialogDescription>{d.description(period)}</DialogDescription>
        </DialogHeader>
        {need.candidates.length === 0 ? (
          <p className="text-sm text-muted-foreground">{d.none}</p>
        ) : (
          <ul className="space-y-2">
            {need.candidates.map((c) => {
              const over = Math.round((c.booked + need.fte) * 10) > 10;
              const current = c.id === need.employeeId;
              return (
                <li key={c.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border p-3">
                  <div className="flex min-w-0 items-start gap-2 text-sm">
                    <EmployeeAvatar id={c.id} name={c.name} pictureKey={c.pictureKey} size="md" named />
                    <div className="min-w-0">
                    <p className="font-medium break-words">{c.name}</p>
                    <p className="text-muted-foreground">{c.levels.map((l) => `${l.name} ${l.level}`).join(", ")}</p>
                    <p className={over ? "text-amber-700" : "text-muted-foreground"}>
                      {d.booked(c.booked)}
                      {over ? ` · ${d.overbooked}` : ""}
                    </p>
                    </div>
                  </div>
                  <Button size="sm" variant={current ? "secondary" : "outline"} aria-label={`${t.pick} ${c.name}`} disabled={pending || current} onClick={() => run(() => pickEmployeeAction(projectId, need.id, c.id))}>
                    {current ? t.pickDialog.title("").slice(0, 0) + "✓" : t.pick}
                  </Button>
                </li>
              );
            })}
          </ul>
        )}
        {error && (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        )}
        <DialogFooter>
          {need.employeeId !== null && (
            <Button variant="outline" disabled={pending} onClick={() => run(() => pickEmployeeAction(projectId, need.id, null))}>
              {d.remove}
            </Button>
          )}
          <Button variant="outline" onClick={onClose} disabled={pending}>
            {d.cancel}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function RemoveDialog({ projectId, need, onClose, onChanged }: { projectId: number; need: RoleNeedView; onClose: () => void; onChanged?: () => void }) {
  const { run, error, pending } = useAction(() => {
    onChanged?.();
    onClose();
  });
  return (
    <ConfirmDialog
      open
      onOpenChange={(open) => !open && !pending && onClose()}
      title={t.removeDialog.title}
      description={t.removeDialog.body(need.description)}
      confirmLabel={t.removeDialog.confirm}
      pending={pending}
      error={error}
      onConfirm={() => run(() => removeRoleNeedAction(projectId, need.id))}
    />
  );
}
