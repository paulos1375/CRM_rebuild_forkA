"use client";

import { useState, useTransition } from "react";
import { completeGuidedTaskAction } from "@/app/processes/actions";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import type { FormField, TaskForm } from "@/lib/domain/task-forms";
import { text } from "@/lib/text";

type Draft = Record<string, string | boolean>;

const filled = (value: string | boolean | undefined) => (typeof value === "string" ? value.trim() !== "" : value !== undefined);

/** What the browser sends: numbers as numbers, empty as null. The server checks everything again. */
function toAnswers(form: TaskForm, draft: Draft): Record<string, string | number | boolean | null> {
  const answers: Record<string, string | number | boolean | null> = {};
  for (const field of form.fields) {
    const value = draft[field.key];
    if (!filled(value)) answers[field.key] = field.kind === "boolean" ? false : null;
    else if (field.kind === "number") answers[field.key] = Number(value);
    else if (field.kind === "user") answers[field.key] = Number(value);
    else answers[field.key] = value as string | boolean;
  }
  return answers;
}

/**
 * The form of a guided task (spec/12). Done stays disabled, with the reason next to it, until every
 * required field is filled in. The answers are saved in the same step as the completion.
 */
export function GuidedTaskDialog({
  taskId,
  title,
  form,
  users,
  onClose,
}: {
  taskId: number;
  title: string;
  form: TaskForm;
  users: { id: number; name: string }[];
  onClose: () => void;
}) {
  const g = text.process.guided;
  const [draft, setDraft] = useState<Draft>({});
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const missing = form.fields.filter((f) => f.required && f.kind !== "boolean" && !filled(draft[f.key])).map((f) => f.label);

  function submit(event: React.FormEvent) {
    event.preventDefault();
    if (missing.length > 0) return;
    setError(null);
    setFieldErrors({});
    startTransition(async () => {
      try {
        const result = await completeGuidedTaskAction(taskId, toAnswers(form, draft));
        if (result.status === "ok") {
          onClose();
        } else if (result.status === "error" && result.errors) {
          setFieldErrors(Object.fromEntries(result.errors.map((e) => [e.field, g.fieldErrors[e.code] ?? g.fieldErrors.invalid])));
        } else {
          setError(result.status === "error" ? (result.message ?? text.errors.saveFailed) : text.errors.saveFailed);
        }
      } catch {
        setError(text.errors.saveFailed);
      }
    });
  }

  return (
    <Dialog open onOpenChange={(open) => !open && !pending && onClose()}>
      <DialogContent className="max-h-[85vh] overflow-y-auto overscroll-contain">
        <form onSubmit={submit} className="space-y-4" noValidate>
          <DialogHeader>
            <DialogTitle className="break-words">{g.title(title)}</DialogTitle>
            <DialogDescription>{g.description}</DialogDescription>
          </DialogHeader>
          {form.fields.map((field) => (
            <FieldInput
              key={field.key}
              field={field}
              value={draft[field.key]}
              error={fieldErrors[field.key]}
              users={users}
              disabled={pending}
              onChange={(value) => setDraft((d) => ({ ...d, [field.key]: value }))}
            />
          ))}
          {error && (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          )}
          <DialogFooter className="items-center sm:justify-between">
            <p className="text-sm text-muted-foreground" aria-live="polite">
              {missing.length > 0 ? g.stillNeeded(missing.join(", ")) : ""}
            </p>
            <div className="flex gap-2">
              <Button type="button" variant="outline" onClick={onClose} disabled={pending}>
                {g.cancel}
              </Button>
              <Button type="submit" disabled={pending || missing.length > 0}>
                {pending ? g.saving : g.confirm}
              </Button>
            </div>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function FieldInput({
  field,
  value,
  error,
  users,
  disabled,
  onChange,
}: {
  field: FormField;
  value: string | boolean | undefined;
  error?: string;
  users: { id: number; name: string }[];
  disabled: boolean;
  onChange: (value: string | boolean) => void;
}) {
  const g = text.process.guided;
  const id = `guided-${field.key}`;
  const hint = field.savedOn === "company" ? g.savedOnCompany : field.savedOn === "project_lead" ? g.savedOnProject : null;
  const label = (
    <Label htmlFor={id} id={`${id}-label`}>
      {field.label}
      {!field.required && <span className="font-normal text-muted-foreground"> ({g.optional})</span>}
    </Label>
  );
  const described = error ? `${id}-error` : undefined;

  let control: React.ReactNode;
  if (field.kind === "long_text") {
    control = <Textarea id={id} name={field.key} autoComplete="off" rows={3} value={(value as string) ?? ""} disabled={disabled} aria-invalid={!!error} aria-describedby={described} onChange={(e) => onChange(e.target.value)} />;
  } else if (field.kind === "boolean") {
    return (
      <div className="space-y-1">
        <label className="flex items-center gap-2 text-sm">
          <Checkbox checked={value === true} disabled={disabled} onCheckedChange={(checked) => onChange(checked === true)} />
          {field.label}
        </label>
        {error && <FieldError id={`${id}-error`} message={error} />}
      </div>
    );
  } else if (field.kind === "choice" || field.kind === "user") {
    const options = field.kind === "user" ? users.map((u) => ({ value: String(u.id), label: u.name })) : (field.options ?? []).map((o) => ({ value: o, label: o }));
    control = (
      <Select value={(value as string) ?? ""} items={Object.fromEntries(options.map((o) => [o.value, o.label]))} disabled={disabled} onValueChange={(v) => v !== null && onChange(v)}>
        <SelectTrigger id={id} aria-labelledby={`${id}-label`} aria-invalid={!!error} className="w-full">
          <SelectValue placeholder={g.choose} />
        </SelectTrigger>
        <SelectContent>
          {options.map((o) => (
            <SelectItem key={o.value} value={o.value}>
              {o.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    );
  } else {
    const type = field.kind === "date" ? "date" : field.kind === "email" ? "email" : "text";
    control = (
      <Input
        id={id}
        name={field.key}
        type={type}
        inputMode={field.kind === "number" ? "numeric" : undefined}
        autoComplete="off"
        spellCheck={field.kind === "text"}
        value={(value as string) ?? ""}
        disabled={disabled}
        aria-invalid={!!error}
        aria-describedby={described}
        onChange={(e) => onChange(e.target.value)}
      />
    );
  }

  return (
    <div className="space-y-1.5">
      {label}
      {control}
      {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
      {error && <FieldError id={`${id}-error`} message={error} />}
    </div>
  );
}

function FieldError({ id, message }: { id: string; message: string }) {
  return (
    <p id={id} role="alert" className="text-sm text-destructive">
      {message}
    </p>
  );
}
