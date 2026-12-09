"use client";

import { useState, useTransition } from "react";
import { cancelProjectAction, completeProjectAction, resumeProjectAction, suspendProjectAction } from "@/app/projects/actions";
import { ConfirmDialog } from "@/components/opportunity/confirm-dialog";
import { ReasonDialog } from "@/components/process/reason-dialog";
import { Button } from "@/components/ui/button";
import type { ProjectStatus } from "@/lib/domain/projects";
import { text } from "@/lib/text";

type Mode = "complete" | "suspend" | "cancel" | null;

/** Complete, Suspend, Resume and Cancel, by the status of the project (spec/11 rule 5). */
export function ProjectControls({ projectId, status, hasOpportunity }: { projectId: number; status: ProjectStatus; hasOpportunity: boolean }) {
  const p = text.project.page;
  const [mode, setMode] = useState<Mode>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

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

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap gap-2">
        {status === "active" && (
          <>
            <Button onClick={() => setMode("complete")} disabled={pending}>
              {p.complete}
            </Button>
            <Button variant="outline" onClick={() => setMode("suspend")} disabled={pending}>
              {p.suspend}
            </Button>
          </>
        )}
        {status === "suspended" && (
          <Button onClick={() => run(() => resumeProjectAction(projectId))} disabled={pending}>
            {pending ? text.project.saving : p.resume}
          </Button>
        )}
        {!hasOpportunity && (
          <Button variant="outline" onClick={() => setMode("cancel")} disabled={pending}>
            {p.cancelProject}
          </Button>
        )}
      </div>
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
      {mode === "complete" && (
        <ConfirmDialog
          open
          onOpenChange={(open) => !open && !pending && setMode(null)}
          title={p.completeTitle}
          description={p.completeBody}
          confirmLabel={p.completeConfirm}
          pending={pending}
          error={error}
          onConfirm={() => run(() => completeProjectAction(projectId), () => setMode(null))}
        />
      )}
      {mode === "suspend" && (
        <ReasonDialog
          title={p.suspendTitle}
          description={p.suspendBody}
          label={p.reasonLabel}
          required
          confirmLabel={p.suspendConfirm}
          onSubmit={(reason) => suspendProjectAction(projectId, reason)}
          onClose={() => setMode(null)}
        />
      )}
      {mode === "cancel" && (
        <ReasonDialog
          title={p.cancelTitle}
          description={p.cancelBody}
          label={p.reasonLabel}
          required
          destructive
          confirmLabel={p.cancelConfirm}
          onSubmit={(reason) => cancelProjectAction(projectId, reason)}
          onClose={() => setMode(null)}
        />
      )}
    </div>
  );
}
