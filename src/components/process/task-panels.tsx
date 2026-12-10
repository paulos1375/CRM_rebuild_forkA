"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { completeTaskAction, skipTaskAction } from "@/app/processes/actions";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { text } from "@/lib/text";
import { ReasonDialog } from "./reason-dialog";

/** A task without a form or widget: an optional note and Done (spec/08 rule 8, spec/12 rule 1). */
export function PlainDonePanel({ taskId, afterHref }: { taskId: number; afterHref: string }) {
  const router = useRouter();
  const [note, setNote] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function submit(event: React.FormEvent) {
    event.preventDefault();
    setError(null);
    startTransition(async () => {
      try {
        const result = await completeTaskAction(taskId, note);
        if (result.status === "ok") router.replace(afterHref);
        else setError(result.status === "error" ? (result.message ?? text.errors.saveFailed) : text.errors.saveFailed);
      } catch {
        setError(text.errors.saveFailed);
      }
    });
  }

  return (
    <form onSubmit={submit} className="max-w-xl space-y-4">
      <div className="space-y-1.5">
        <Label htmlFor="plain-note">{text.process.focus.plainNote}</Label>
        <Textarea id="plain-note" name="note" autoComplete="off" rows={4} value={note} disabled={pending} onChange={(e) => setNote(e.target.value)} />
      </div>
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
      <Button type="submit" disabled={pending}>
        {pending ? text.process.saving : text.process.focus.markDone}
      </Button>
    </form>
  );
}

/** Skips the selected task, with a reason when it is mandatory (spec/08 rule 9). */
export function SkipButton({ taskId, title, mandatory, afterHref }: { taskId: number; title: string; mandatory: boolean; afterHref: string }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const d = text.process.taskDialog;
  return (
    <>
      <Button variant="outline" onClick={() => setOpen(true)} aria-label={`${text.process.page.skip}: ${title}`}>
        {text.process.page.skip}
      </Button>
      {open && (
        <ReasonDialog
          title={d.skipTitle(title)}
          description={mandatory ? d.skipReasonRequired : undefined}
          label={mandatory ? text.process.page.cancelReason : d.skipReasonOptional}
          required={mandatory}
          confirmLabel={d.skipConfirm}
          onSubmit={async (reason) => {
            const result = await skipTaskAction(taskId, reason);
            if (result.status === "ok") router.replace(afterHref);
            return result;
          }}
          onClose={() => setOpen(false)}
        />
      )}
    </>
  );
}
