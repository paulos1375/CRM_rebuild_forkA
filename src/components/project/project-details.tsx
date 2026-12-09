"use client";

import { useState, useTransition } from "react";
import { setProjectDatesAction, updateProjectAction } from "@/app/projects/actions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import type { ProjectStatus } from "@/lib/domain/projects";
import { text } from "@/lib/text";

/** The editable parts of a project: its name, its lead and its delivery period (spec/11 rules 5 and 6). */
export function ProjectDetails({
  projectId,
  name,
  leadId,
  startDate,
  endDate,
  status,
  users,
}: {
  projectId: number;
  name: string;
  leadId: number;
  startDate: string;
  endDate: string;
  status: ProjectStatus;
  users: { id: number; name: string }[];
}) {
  const p = text.project.page;
  const canEdit = status === "active" || status === "suspended";
  const canEditDates = status === "active";
  const [renaming, setRenaming] = useState(false);
  const [newName, setNewName] = useState(name);
  const [start, setStart] = useState(startDate);
  const [end, setEnd] = useState(endDate);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const leadItems = Object.fromEntries(users.map((u) => [String(u.id), u.name]));

  function run(action: () => Promise<{ status: string; message?: string }>, done?: () => void) {
    setError(null);
    startTransition(async () => {
      try {
        const result = await action();
        if (result.status === "ok") done?.();
        else setError(result.message ?? text.errors.saveFailed);
      } catch {
        // The request itself failed, so nothing is known about the result.
        setError(text.errors.saveFailed);
      }
    });
  }

  const datesChanged = start !== startDate || end !== endDate;

  return (
    <div className="space-y-4">
      {canEdit && (
        <div className="flex flex-wrap items-end gap-3">
          {renaming ? (
            <form
              className="flex flex-wrap items-end gap-2"
              noValidate
              onSubmit={(e) => {
                e.preventDefault();
                run(() => updateProjectAction(projectId, { name: newName }), () => setRenaming(false));
              }}
            >
              <div className="space-y-1.5">
                <Label htmlFor="project-name">{text.project.create.name}</Label>
                <Input id="project-name" name="project-name" autoComplete="off" value={newName} onChange={(e) => setNewName(e.target.value)} className="min-w-60" />
              </div>
              <Button type="submit" size="sm" disabled={pending}>
                {pending ? text.project.saving : p.saveName}
              </Button>
              <Button type="button" size="sm" variant="outline" disabled={pending} onClick={() => { setRenaming(false); setNewName(name); setError(null); }}>
                {text.project.cancel}
              </Button>
            </form>
          ) : (
            <Button size="sm" variant="outline" onClick={() => setRenaming(true)}>
              {p.rename}
            </Button>
          )}
          <div className="space-y-1.5">
            <Label id="project-lead-label">{p.lead}</Label>
            <Select value={String(leadId)} items={leadItems} disabled={pending} onValueChange={(v) => v && Number(v) !== leadId && run(() => updateProjectAction(projectId, { leadId: Number(v) }))}>
              <SelectTrigger size="sm" aria-labelledby="project-lead-label" className="min-w-40">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {users.map((u) => (
                  <SelectItem key={u.id} value={String(u.id)}>
                    {u.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>
      )}

      <form
        className="flex flex-wrap items-end gap-3"
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          run(() => setProjectDatesAction(projectId, start, end));
        }}
      >
        <div className="space-y-1.5">
          <Label htmlFor="project-start">{p.start}</Label>
          <Input id="project-start" name="start" autoComplete="off" type="date" value={start} disabled={!canEditDates || pending} onChange={(e) => setStart(e.target.value)} className="w-44" />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="project-end">{p.end}</Label>
          <Input id="project-end" name="end" autoComplete="off" type="date" value={end} disabled={!canEditDates || pending} onChange={(e) => setEnd(e.target.value)} className="w-44" />
        </div>
        {canEditDates && (
          <Button type="submit" size="sm" disabled={pending || !datesChanged}>
            {pending ? text.project.saving : p.savePeriod}
          </Button>
        )}
      </form>
      {!canEditDates && canEdit && <p className="text-xs text-muted-foreground">{p.readOnlyDates}</p>}
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
    </div>
  );
}
