"use client";

import { useState, useTransition } from "react";
import { completeNextAction, saveNextAction } from "@/app/opportunities/[id]/next-action-actions";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { NEXT_ACTION_TYPES, type NextAction, type NextActionType } from "@/lib/domain/types";
import { text } from "@/lib/text";
import { describeResult } from "./action-helpers";
import { ConfirmDialog } from "./confirm-dialog";

type Mode = "edit" | "complete" | "remove" | null;

/** Buttons and dialogs to set, change, complete or remove the next action. */
export function NextActionEditor({ opportunityId, nextAction }: { opportunityId: number; nextAction: NextAction | null }) {
  const t = text.opportunity.nextActionEditor;
  const [mode, setMode] = useState<Mode>(null);

  return (
    <div className="flex flex-wrap gap-2">
      {nextAction ? (
        <>
          <Button size="sm" onClick={() => setMode("complete")}>
            {t.complete}
          </Button>
          <Button size="sm" variant="outline" onClick={() => setMode("edit")}>
            {t.change}
          </Button>
          <Button size="sm" variant="outline" onClick={() => setMode("remove")}>
            {t.remove}
          </Button>
        </>
      ) : (
        <Button size="sm" variant="outline" onClick={() => setMode("edit")}>
          {t.set}
        </Button>
      )}

      {mode === "edit" && (
        <EditDialog opportunityId={opportunityId} nextAction={nextAction} onClose={() => setMode(null)} />
      )}
      {mode === "complete" && <CompleteDialog opportunityId={opportunityId} onClose={() => setMode(null)} />}
      {mode === "remove" && <RemoveDialog opportunityId={opportunityId} onClose={() => setMode(null)} />}
    </div>
  );
}

function EditDialog({
  opportunityId,
  nextAction,
  onClose,
}: {
  opportunityId: number;
  nextAction: NextAction | null;
  onClose: () => void;
}) {
  const t = text.opportunity.nextActionEditor;
  const [type, setType] = useState<NextActionType | null>(nextAction?.type ?? null);
  const [dueDate, setDueDate] = useState(nextAction?.due_date ?? "");
  const [note, setNote] = useState(nextAction?.note ?? "");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [general, setGeneral] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function submit(event: React.FormEvent) {
    event.preventDefault();
    if (type === null) {
      setErrors({ type: text.errors.required });
      return;
    }
    startTransition(async () => {
      const result = await saveNextAction(opportunityId, { type, due_date: dueDate, note });
      if (result.status === "ok") return onClose();
      const { byField, general: message } = describeResult(result);
      setErrors(byField);
      setGeneral(message);
    });
  }

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent>
        <form onSubmit={submit} className="space-y-4">
          <DialogHeader>
            <DialogTitle>{nextAction ? t.dialogTitleChange : t.dialogTitleSet}</DialogTitle>
          </DialogHeader>

          <div className="space-y-1.5">
            <Label id="next-action-type-label">{t.type}</Label>
            <Select
              value={type}
              items={text.nextActionType}
              onValueChange={(v) => v && setType(v as NextActionType)}
            >
              <SelectTrigger aria-labelledby="next-action-type-label" className="w-full">
                <SelectValue placeholder={text.opportunity.edit.choose} />
              </SelectTrigger>
              <SelectContent>
                {NEXT_ACTION_TYPES.map((value) => (
                  <SelectItem key={value} value={value}>
                    {text.nextActionType[value]}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            {errors.type && (
              <p role="alert" className="text-xs text-destructive">
                {errors.type}
              </p>
            )}
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="next-action-due">{t.dueDate}</Label>
            <Input
              id="next-action-due"
              name="due_date"
              type="date"
              autoComplete="off"
              aria-invalid={errors.due_date ? true : undefined}
              value={dueDate}
              onChange={(e) => setDueDate(e.target.value)}
            />
            {errors.due_date && (
              <p role="alert" className="text-xs text-destructive">
                {errors.due_date}
              </p>
            )}
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="next-action-note">{t.note}</Label>
            <Textarea
              id="next-action-note"
              name="note"
              autoComplete="off"
              aria-describedby="next-action-note-hint"
              aria-invalid={errors.note ? true : undefined}
              value={note}
              onChange={(e) => setNote(e.target.value)}
            />
            <p id="next-action-note-hint" className="text-xs text-muted-foreground">
              {t.noteRequired}
            </p>
            {errors.note && (
              <p role="alert" className="text-xs text-destructive">
                {errors.note}
              </p>
            )}
          </div>

          {general && (
            <p role="alert" className="text-sm text-destructive">
              {general}
            </p>
          )}

          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose} disabled={pending}>
              {text.opportunity.edit.cancel}
            </Button>
            <Button type="submit" disabled={pending}>
              {pending ? text.opportunity.edit.saving : text.opportunity.edit.save}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function CompleteDialog({ opportunityId, onClose }: { opportunityId: number; onClose: () => void }) {
  const t = text.opportunity.nextActionEditor;
  const [outcome, setOutcome] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function submit(event: React.FormEvent) {
    event.preventDefault();
    startTransition(async () => {
      const result = await completeNextAction(opportunityId, outcome);
      if (result.status === "ok") return onClose();
      const described = describeResult(result);
      setError(described.byField.outcome ?? described.general ?? text.errors.saveFailed);
    });
  }

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent>
        <form onSubmit={submit} className="space-y-4">
          <DialogHeader>
            <DialogTitle>{t.completeTitle}</DialogTitle>
            <DialogDescription>{t.completeDescription}</DialogDescription>
          </DialogHeader>
          <div className="space-y-1.5">
            <Label htmlFor="outcome-note">{t.outcome}</Label>
            <Textarea
              id="outcome-note"
              name="outcome"
              autoComplete="off"
              autoFocus
              value={outcome}
              onChange={(e) => setOutcome(e.target.value)}
            />
          </div>
          {error && (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          )}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose} disabled={pending}>
              {text.opportunity.edit.cancel}
            </Button>
            <Button type="submit" disabled={pending}>
              {pending ? text.opportunity.edit.saving : t.completeSubmit}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function RemoveDialog({ opportunityId, onClose }: { opportunityId: number; onClose: () => void }) {
  const t = text.opportunity.nextActionEditor;
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  return (
    <ConfirmDialog
      open
      onOpenChange={(open) => !open && onClose()}
      title={t.removeTitle}
      description={t.removeDescription}
      confirmLabel={t.remove}
      pending={pending}
      error={error}
      onConfirm={() =>
        startTransition(async () => {
          const result = await saveNextAction(opportunityId, null);
          if (result.status === "ok") return onClose();
          setError(describeResult(result).general ?? text.errors.saveFailed);
        })
      }
    />
  );
}
