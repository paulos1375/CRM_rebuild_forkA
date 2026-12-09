"use client";

import { useState, useTransition } from "react";
import type { ActionResult } from "@/app/action-support";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { text } from "@/lib/text";

interface Props {
  title: string;
  description?: string;
  label: string;
  required: boolean;
  confirmLabel: string;
  destructive?: boolean;
  onSubmit: (value: string) => Promise<ActionResult>;
  onClose: () => void;
}

/** A dialog with one free-text field: a note, a reason. Closes when the action succeeds. */
export function ReasonDialog({ title, description, label, required, confirmLabel, destructive = false, onSubmit, onClose }: Props) {
  const [value, setValue] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function submit(event: React.FormEvent) {
    event.preventDefault();
    if (required && value.trim() === "") {
      setError(text.process.errors.reason_required);
      return;
    }
    setError(null);
    startTransition(async () => {
      const result = await onSubmit(value);
      if (result.status === "ok") onClose();
      else setError(result.status === "error" ? (result.message ?? text.errors.saveFailed) : text.errors.saveFailed);
    });
  }

  return (
    <Dialog open onOpenChange={(open) => !open && !pending && onClose()}>
      <DialogContent>
        <form onSubmit={submit} className="space-y-4">
          <DialogHeader>
            <DialogTitle>{title}</DialogTitle>
            {description && <DialogDescription>{description}</DialogDescription>}
          </DialogHeader>
          <div className="space-y-1.5">
            <Label htmlFor="reason-text">{label}</Label>
            <Textarea
              id="reason-text"
              name="reason"
              autoComplete="off"
              value={value}
              onChange={(e) => setValue(e.target.value)}
              rows={4}
              aria-invalid={error !== null}
              aria-describedby={error ? "reason-error" : undefined}
            />
            {error && (
              <p id="reason-error" role="alert" className="text-sm text-destructive">
                {error}
              </p>
            )}
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose} disabled={pending}>
              {text.process.cancel}
            </Button>
            <Button type="submit" variant={destructive ? "destructive" : "default"} disabled={pending}>
              {pending ? text.process.saving : confirmLabel}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
