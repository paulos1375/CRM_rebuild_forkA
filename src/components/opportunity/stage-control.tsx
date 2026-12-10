"use client";

import { useState, useTransition } from "react";
import { changeStage } from "@/app/opportunities/[id]/actions";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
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
import { LOST_REASONS, STAGES, WON_REASONS, type GateField, type Stage } from "@/lib/domain/types";
import { text } from "@/lib/text";
import { describeResult } from "./action-helpers";
import { ConfirmDialog } from "./confirm-dialog";

interface Props {
  opportunityId: number;
  stage: Stage;
  propositionOptions: { id: number; name: string }[];
}

type Draft = Record<string, string | number[]>;

/** The stage selector. A move that lacks gate fields opens a dialog asking for exactly those. */
export function StageControl({ opportunityId, stage, propositionOptions }: Props) {
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [dialog, setDialog] = useState<{ target: Stage; missing: GateField[] } | null>(null);
  const [confirm, setConfirm] = useState<{ target: Stage; message: string } | null>(null);

  function move(target: Stage, confirmed = false) {
    setError(null);
    startTransition(async () => {
      const result = await changeStage(opportunityId, target, {}, confirmed);
      if (result.status === "needs_input") setDialog({ target, missing: result.missing });
      else if (result.status === "needs_confirmation") setConfirm({ target, message: result.message });
      else if (result.status === "error") setError(describeResult(result).general ?? text.errors.saveFailed);
      else setConfirm(null);
    });
  }

  return (
    <div className="space-y-1">
      <Select
        value={stage}
        items={text.stage}
        disabled={pending}
        onValueChange={(value) => {
          if (value && value !== stage) move(value as Stage);
        }}
      >
        <SelectTrigger size="sm" aria-label={text.opportunity.fields.stage} className="min-w-40">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {STAGES.map((s) => (
            <SelectItem key={s} value={s}>
              {text.stage[s]}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      {error && (
        <p role="alert" className="text-xs text-destructive">
          {error}
        </p>
      )}
      {confirm && (
        <ConfirmDialog
          open
          onOpenChange={(open) => !open && !pending && setConfirm(null)}
          title={text.project.leavingWon.title}
          description={confirm.message}
          confirmLabel={text.project.leavingWon.confirm}
          pending={pending}
          error={error}
          onConfirm={() => move(confirm.target, true)}
        />
      )}
      {dialog && (
        <MissingFieldsDialog
          key={dialog.target}
          opportunityId={opportunityId}
          target={dialog.target}
          initialMissing={dialog.missing}
          propositionOptions={propositionOptions}
          onClose={() => setDialog(null)}
        />
      )}
    </div>
  );
}

export function MissingFieldsDialog({
  opportunityId,
  target,
  initialMissing,
  propositionOptions,
  onClose,
}: {
  opportunityId: number;
  target: Stage;
  initialMissing: GateField[];
  propositionOptions: { id: number; name: string }[];
  onClose: () => void;
}) {
  const t = text.opportunity.stageDialog;
  const [missing, setMissing] = useState(initialMissing);
  const [draft, setDraft] = useState<Draft>({});
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [general, setGeneral] = useState<string | null>(null);
  const [confirmMessage, setConfirmMessage] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const reasons = target === "won" ? WON_REASONS : LOST_REASONS;
  const reasonItems = Object.fromEntries(reasons.map((r) => [r, text.closingReason[r]]));
  const setValue = (key: string, value: string | number[]) => setDraft((d) => ({ ...d, [key]: value }));
  const reason = draft.closing_reason as string | undefined;
  const asksForNote = missing.includes("closing_note") || reason === "other";

  function submit(event: React.FormEvent) {
    event.preventDefault();
    startTransition(async () => {
      const result = await changeStage(opportunityId, target, draft, confirmMessage !== null);
      if (result.status === "ok") return onClose();
      if (result.status === "needs_confirmation") {
        // The fields are filled in; the move now asks for a yes, and the same button sends it.
        setConfirmMessage(result.message);
        setGeneral(null);
        return;
      }
      if (result.status === "needs_input") {
        // Fields that were on screen and are still missing get an error. New ones just appear.
        const shown = new Set<GateField>([...missing, ...(asksForNote ? (["closing_note"] as const) : [])]);
        const stillMissing = result.missing.filter((field) => shown.has(field));
        setMissing(result.missing);
        setErrors(Object.fromEntries(stillMissing.map((field) => [field, text.errors.required])));
        setGeneral(null);
        return;
      }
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
            <DialogTitle>{t.title(text.stage[target])}</DialogTitle>
            <DialogDescription>{t.description}</DialogDescription>
          </DialogHeader>

          <div className="space-y-4">
            {missing.includes("expected_close_date") && (
              <DateField id="expected_close_date" label={text.opportunity.fields.expected_close_date} draft={draft} error={errors.expected_close_date} onChange={setValue} />
            )}
            {missing.includes("propositions") && (
              <fieldset className="space-y-2">
                <legend className="text-sm font-medium">{text.opportunity.fields.propositions}</legend>
                {propositionOptions.map((p) => {
                  const chosen = ((draft.propositions as number[] | undefined) ?? []).includes(p.id);
                  return (
                    <label key={p.id} className="flex items-center gap-2 text-sm">
                      <Checkbox
                        checked={chosen}
                        onCheckedChange={(on) => {
                          const current = (draft.propositions as number[] | undefined) ?? [];
                          setValue("propositions", on ? [...current, p.id] : current.filter((id) => id !== p.id));
                        }}
                      />
                      {p.name}
                    </label>
                  );
                })}
                <FieldError message={errors.propositions} />
              </fieldset>
            )}
            {missing.includes("deal_value") && (
              <NumberField id="deal_value" label={`${text.opportunity.fields.deal_value} (€)`} draft={draft} error={errors.deal_value} onChange={setValue} min={0} />
            )}
            {missing.includes("project_start_date") && (
              <DateField id="project_start_date" label={text.opportunity.fields.project_start_date} draft={draft} error={errors.project_start_date} onChange={setValue} />
            )}
            {missing.includes("project_end_date") && (
              <DateField id="project_end_date" label={text.opportunity.fields.project_end_date} draft={draft} error={errors.project_end_date} onChange={setValue} />
            )}
            {missing.includes("win_percentage") && (
              <NumberField id="win_percentage" label={`${text.opportunity.fields.win_percentage} (%)`} draft={draft} error={errors.win_percentage} onChange={setValue} min={0} max={100} />
            )}
            {(missing.includes("closing_reason") || reason) && (
              <div className="space-y-1.5">
                <Label id="closing-reason-label">{t.closingReason}</Label>
                <Select
                  value={reason ?? null}
                  items={reasonItems}
                  onValueChange={(v) => v && setValue("closing_reason", v)}
                >
                  <SelectTrigger aria-labelledby="closing-reason-label" className="w-full">
                    <SelectValue placeholder={text.opportunity.edit.choose} />
                  </SelectTrigger>
                  <SelectContent>
                    {reasons.map((r) => (
                      <SelectItem key={r} value={r}>
                        {text.closingReason[r]}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <FieldError message={errors.closing_reason} />
              </div>
            )}
            {asksForNote && (
              <div className="space-y-1.5">
                <Label htmlFor="closing_note">{t.closingNote}</Label>
                <Textarea
                  id="closing_note"
                  name="closing_note"
                  autoComplete="off"
                  aria-describedby="closing-note-hint"
                  value={(draft.closing_note as string | undefined) ?? ""}
                  onChange={(e) => setValue("closing_note", e.target.value)}
                />
                <p id="closing-note-hint" className="text-xs text-muted-foreground">
                  {t.closingNoteHint}
                </p>
                <FieldError message={errors.closing_note} />
              </div>
            )}
          </div>

          {general && (
            <p role="alert" className="text-sm text-destructive">
              {general}
            </p>
          )}
          {confirmMessage && (
            <p role="alert" className="rounded-md border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">
              {confirmMessage}
            </p>
          )}

          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose} disabled={pending}>
              {text.opportunity.edit.cancel}
            </Button>
            <Button type="submit" disabled={pending}>
              {pending ? text.opportunity.edit.saving : confirmMessage ? text.project.leavingWon.confirm : t.submit(text.stage[target])}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function FieldError({ message }: { message?: string }) {
  if (!message) return null;
  return (
    <p role="alert" className="text-xs text-destructive">
      {message}
    </p>
  );
}

function DateField({
  id,
  label,
  draft,
  error,
  onChange,
}: {
  id: string;
  label: string;
  draft: Draft;
  error?: string;
  onChange: (key: string, value: string) => void;
}) {
  return (
    <div className="space-y-1.5">
      <Label htmlFor={id}>{label}</Label>
      <Input
        id={id}
        name={id}
        type="date"
        autoComplete="off"
        aria-invalid={error ? true : undefined}
        value={(draft[id] as string | undefined) ?? ""}
        onChange={(e) => onChange(id, e.target.value)}
      />
      <FieldError message={error} />
    </div>
  );
}

function NumberField({
  id,
  label,
  draft,
  error,
  onChange,
  min,
  max,
}: {
  id: string;
  label: string;
  draft: Draft;
  error?: string;
  onChange: (key: string, value: string) => void;
  min?: number;
  max?: number;
}) {
  return (
    <div className="space-y-1.5">
      <Label htmlFor={id}>{label}</Label>
      <Input
        id={id}
        name={id}
        type="number"
        inputMode="numeric"
        autoComplete="off"
        min={min}
        max={max}
        step={1}
        aria-invalid={error ? true : undefined}
        value={(draft[id] as string | undefined) ?? ""}
        onChange={(e) => onChange(id, e.target.value)}
      />
      <FieldError message={error} />
    </div>
  );
}
