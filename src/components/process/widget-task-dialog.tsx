"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { completeDatesTaskAction, completeTaskAction, loadWidgetDataAction } from "@/app/processes/actions";
import { RoleNeedsCard } from "@/components/project/role-needs-card";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { checkCompletionRule } from "@/lib/domain/staffing";
import type { TaskWidget } from "@/lib/domain/processes";
import type { WidgetData } from "@/lib/widget-data";
import { text } from "@/lib/text";

export type WidgetLoaded = { state: "loading" } | { state: "error"; message: string } | { state: "ready"; data: WidgetData };

/** Reads what the widget of a task shows. Called when Done is pressed and after each change of a role. */
export async function readWidget(taskId: number): Promise<WidgetLoaded> {
  try {
    const result = await loadWidgetDataAction(taskId);
    return result.status === "ok" ? { state: "ready", data: result.data } : { state: "error", message: result.message };
  } catch {
    return { state: "error", message: text.errors.saveFailed };
  }
}

/**
 * The screen of a staffing task (spec/12 rules 2 and 4): the delivery dates, the role needs, or the
 * employee picker. It edits the real data of the project; the task only checks its completion rule and
 * completes. Done stays disabled, with the reason next to it, until the rule is met. The data is read by
 * the caller (`readWidget`), which reads it again when `onChanged` is called.
 */
export function WidgetTaskDialog({
  taskId,
  title,
  widget,
  loaded,
  onChanged,
  onClose,
}: {
  taskId: number;
  title: string;
  widget: TaskWidget;
  loaded: WidgetLoaded;
  onChanged: () => void;
  onClose: () => void;
}) {
  const w = text.process.widgets;
  const description = widget === "delivery_dates" ? w.datesDescription : widget === "role_needs" ? w.rolesDescription : w.pickerDescription;

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-h-[85vh] overflow-y-auto overscroll-contain sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle className="break-words">{text.process.guided.title(title)}</DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>
        {loaded.state === "loading" && <p className="text-sm text-muted-foreground">{w.loading}</p>}
        {loaded.state === "error" && (
          <p role="alert" className="text-sm text-destructive">
            {loaded.message}
          </p>
        )}
        {loaded.state === "ready" && loaded.data.widget === "delivery_dates" && <DatesWidget taskId={taskId} start={loaded.data.start} end={loaded.data.end} onClose={onClose} />}
        {loaded.state === "ready" && loaded.data.widget !== "delivery_dates" && (
          <StaffingWidget taskId={taskId} widget={loaded.data.widget} data={loaded.data} onChanged={onChanged} onClose={onClose} />
        )}
        {loaded.state !== "ready" && (
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose}>
              {w.cancel}
            </Button>
          </DialogFooter>
        )}
      </DialogContent>
    </Dialog>
  );
}

function DatesWidget({ taskId, start: initialStart, end: initialEnd, onClose }: { taskId: number; start: string; end: string; onClose: () => void }) {
  const w = text.process.widgets;
  const [start, setStart] = useState(initialStart);
  const [end, setEnd] = useState(initialEnd);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const missing = [start === "" ? w.start : null, end === "" ? w.end : null].filter(Boolean) as string[];
  const reversed = start !== "" && end !== "" && end < start;
  const reason = missing.length > 0 ? w.stillNeeded(missing.join(", ")) : reversed ? text.process.errors.end_before_start : "";

  function submit(event: React.FormEvent) {
    event.preventDefault();
    if (reason !== "") return;
    setError(null);
    startTransition(async () => {
      try {
        const result = await completeDatesTaskAction(taskId, start, end);
        if (result.status === "ok") onClose();
        else setError(result.status === "error" ? (result.message ?? text.errors.saveFailed) : text.errors.saveFailed);
      } catch {
        setError(text.errors.saveFailed);
      }
    });
  }

  return (
    <form onSubmit={submit} className="space-y-4" noValidate>
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor="widget-start">{w.start}</Label>
          <Input id="widget-start" name="start" type="date" autoComplete="off" value={start} disabled={pending} onChange={(e) => setStart(e.target.value)} />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="widget-end">{w.end}</Label>
          <Input id="widget-end" name="end" type="date" autoComplete="off" value={end} disabled={pending} onChange={(e) => setEnd(e.target.value)} />
        </div>
      </div>
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
      <DialogFooter className="items-center sm:justify-between">
        <p className="text-sm text-muted-foreground" aria-live="polite">
          {reason}
        </p>
        <div className="flex gap-2">
          <Button type="button" variant="outline" onClick={onClose} disabled={pending}>
            {w.cancel}
          </Button>
          <Button type="submit" disabled={pending || reason !== ""}>
            {pending ? w.saving : w.done}
          </Button>
        </div>
      </DialogFooter>
    </form>
  );
}

function StaffingWidget({
  taskId,
  widget,
  data,
  onChanged,
  onClose,
}: {
  taskId: number;
  widget: "role_needs" | "employee_picker";
  data: Extract<WidgetData, { staffing: unknown }>;
  onChanged: () => void;
  onClose: () => void;
}) {
  const w = text.process.widgets;
  const { staffing } = data;
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const blocked = checkCompletionRule(widget === "role_needs" ? "define_roles" : "pick_employees", {
    hasProject: true,
    datesSet: true,
    roleNeeds: staffing.needs.map((n) => ({ employeeId: n.employeeId })),
  });
  const reason = blocked ? text.process.errors[blocked] : "";

  function done() {
    if (blocked) return;
    setError(null);
    startTransition(async () => {
      try {
        const result = await completeTaskAction(taskId, null);
        if (result.status === "ok") onClose();
        else setError(result.status === "error" ? (result.message ?? text.errors.saveFailed) : text.errors.saveFailed);
      } catch {
        setError(text.errors.saveFailed);
      }
    });
  }

  return (
    <div className="space-y-4">
      <RoleNeedsCard projectId={staffing.projectId} needs={staffing.needs} items={staffing.items} editable={staffing.editable} period={staffing.period} onChanged={onChanged} />
      <Link href={`/projects/${staffing.projectId}`} className="inline-block rounded-sm text-sm text-muted-foreground hover:underline focus-visible:outline-2 focus-visible:outline-ring" target="_blank">
        {w.openProject}
      </Link>
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
      <DialogFooter className="items-center sm:justify-between">
        <p className="text-sm text-muted-foreground" aria-live="polite">
          {reason}
        </p>
        <div className="flex gap-2">
          <Button type="button" variant="outline" onClick={onClose} disabled={pending}>
            {w.cancel}
          </Button>
          <Button type="button" onClick={done} disabled={pending || blocked !== null}>
            {pending ? w.saving : w.done}
          </Button>
        </div>
      </DialogFooter>
    </div>
  );
}
