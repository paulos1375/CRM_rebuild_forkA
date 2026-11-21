"use client";

import { useState, useTransition } from "react";
import { addNote, deleteNote, editNote } from "@/app/notes/actions";
import type { RecordRef } from "@/lib/data/timeline";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { text } from "@/lib/text";
import { describeResult } from "./action-helpers";
import { ConfirmDialog } from "./confirm-dialog";

/** A note can be added to a company, contact or opportunity at any time. */
export function AddNoteForm({ record }: { record: RecordRef }) {
  const t = text.opportunity.notes;
  const [value, setValue] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function submit(event: React.FormEvent) {
    event.preventDefault();
    startTransition(async () => {
      const result = await addNote(record.kind, record.id, value);
      if (result.status === "ok") {
        setValue("");
        setError(null);
        return;
      }
      const { byField, general } = describeResult(result);
      setError(byField.text ?? general);
    });
  }

  return (
    <form onSubmit={submit} className="space-y-2">
      <Label htmlFor="new-note">{t.label}</Label>
      <Textarea
        id="new-note"
        name="note"
        autoComplete="off"
        placeholder={t.placeholder}
        aria-invalid={error ? true : undefined}
        value={value}
        onChange={(e) => setValue(e.target.value)}
      />
      {error && (
        <p role="alert" className="text-xs text-destructive">
          {error}
        </p>
      )}
      <Button type="submit" size="sm" disabled={pending}>
        {pending ? text.opportunity.edit.saving : t.add}
      </Button>
    </form>
  );
}

/** Edit and delete for a note. Only its author sees these. */
export function NoteActions({ noteId, noteText }: { noteId: number; noteText: string }) {
  const t = text.opportunity.notes;
  const [editing, setEditing] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [draft, setDraft] = useState(noteText);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  if (editing) {
    return (
      <form
        className="mt-2 space-y-2"
        onSubmit={(event) => {
          event.preventDefault();
          startTransition(async () => {
            const result = await editNote(noteId, draft);
            if (result.status === "ok") return setEditing(false);
            const { byField, general } = describeResult(result);
            setError(byField.text ?? general);
          });
        }}
      >
        <Label htmlFor={`note-${noteId}`} className="sr-only">
          {t.noteText}
        </Label>
        <Textarea
          id={`note-${noteId}`}
          name="note"
          autoComplete="off"
          autoFocus
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
        />
        {error && (
          <p role="alert" className="text-xs text-destructive">
            {error}
          </p>
        )}
        <div className="flex gap-2">
          <Button type="submit" size="sm" disabled={pending}>
            {pending ? text.opportunity.edit.saving : text.opportunity.edit.save}
          </Button>
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={pending}
            onClick={() => {
              setEditing(false);
              setDraft(noteText);
              setError(null);
            }}
          >
            {text.opportunity.edit.cancel}
          </Button>
        </div>
      </form>
    );
  }

  return (
    <>
      <span className="mt-1 flex gap-1">
        <Button variant="ghost" size="xs" aria-label={t.editLabel} onClick={() => setEditing(true)}>
          {t.edit}
        </Button>
        <Button variant="ghost" size="xs" aria-label={t.deleteLabel} onClick={() => setConfirming(true)}>
          {t.delete}
        </Button>
      </span>
      {confirming && (
        <ConfirmDialog
          open
          onOpenChange={(open) => !open && setConfirming(false)}
          title={t.deleteTitle}
          description={t.deleteDescription}
          confirmLabel={t.delete}
          pending={pending}
          error={error}
          onConfirm={() =>
            startTransition(async () => {
              const result = await deleteNote(noteId);
              if (result.status === "ok") return setConfirming(false);
              setError(describeResult(result).general);
            })
          }
        />
      )}
    </>
  );
}
