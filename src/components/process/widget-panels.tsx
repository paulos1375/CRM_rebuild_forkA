"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { completeDatesTaskAction, completeTaskAction } from "@/app/processes/actions";
import { RoleNeedsCard } from "@/components/project/role-needs-card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { checkCompletionRule } from "@/lib/domain/staffing";
import type { StaffingView } from "@/lib/data/staffing-view";
import { text } from "@/lib/text";

/**
 * The delivery dates of the project (spec/12 rules 2 and 4), in the focus area. They are saved on the
 * project when the task is completed. Done stays disabled, with the reason next to it, until both dates are
 * set and the end is not before the start.
 */
export function DatesPanel({ taskId, start: initialStart, end: initialEnd, afterHref }: { taskId: number; start: string; end: string; afterHref: string }) {
  const w = text.process.widgets;
  const router = useRouter();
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
        if (result.status === "ok") router.replace(afterHref);
        else setError(result.status === "error" ? (result.message ?? text.errors.saveFailed) : text.errors.saveFailed);
      } catch {
        setError(text.errors.saveFailed);
      }
    });
  }

  return (
    <form onSubmit={submit} className="max-w-xl space-y-4" noValidate>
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
      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" disabled={pending || reason !== ""}>
          {pending ? w.saving : w.done}
        </Button>
        <p className="text-sm text-muted-foreground" aria-live="polite">
          {reason}
        </p>
      </div>
    </form>
  );
}

/**
 * The Roles needed card of the project, for the tasks that define the roles and pick the employees. It edits
 * the real role needs; the task only checks its completion rule and completes. The page reads the data again
 * after every change, so the rule and the card are always current.
 */
export function StaffingPanel({ taskId, widget, staffing, afterHref }: { taskId: number; widget: "role_needs" | "employee_picker"; staffing: StaffingView; afterHref: string }) {
  const w = text.process.widgets;
  const router = useRouter();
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
        if (result.status === "ok") router.replace(afterHref);
        else setError(result.status === "error" ? (result.message ?? text.errors.saveFailed) : text.errors.saveFailed);
      } catch {
        setError(text.errors.saveFailed);
      }
    });
  }

  return (
    <div className="space-y-4">
      <RoleNeedsCard projectId={staffing.projectId} needs={staffing.needs} items={staffing.items} editable={staffing.editable} period={staffing.period} />
      <Link href={`/projects/${staffing.projectId}`} className="inline-block rounded-sm text-sm text-muted-foreground hover:underline focus-visible:outline-2 focus-visible:outline-ring">
        {w.openProject}
      </Link>
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
      <div className="flex flex-wrap items-center gap-3">
        <Button type="button" onClick={done} disabled={pending || blocked !== null}>
          {pending ? w.saving : w.done}
        </Button>
        <p className="text-sm text-muted-foreground" aria-live="polite">
          {reason}
        </p>
      </div>
    </div>
  );
}
