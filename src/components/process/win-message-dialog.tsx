"use client";

import { useState, useTransition } from "react";
import { completeTaskAction } from "@/app/processes/actions";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import type { MessageKind, WinMessage } from "@/lib/domain/win-messages";
import { text } from "@/lib/text";

/**
 * The prefilled win message, editable, with copy buttons (spec/08). Nothing is sent. Marking the task
 * done keeps the final text as its note.
 */
export function WinMessageDialog({ taskId, kind, message, onClose }: { taskId: number; kind: MessageKind; message: WinMessage; onClose: () => void }) {
  const t = text.process.messages;
  const [body, setBody] = useState(message.body);
  const [copied, setCopied] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  async function copy(key: string, value: string) {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(key);
    } catch {
      setCopied(null);
      setError(text.errors.saveFailed);
    }
  }

  function markDone() {
    setError(null);
    startTransition(async () => {
      const result = await completeTaskAction(taskId, `${message.subject}\n\n${body}`);
      if (result.status === "ok") onClose();
      else setError(result.status === "error" ? (result.message ?? text.errors.saveFailed) : text.errors.saveFailed);
    });
  }

  return (
    <Dialog open onOpenChange={(open) => !open && !pending && onClose()}>
      <DialogContent className="sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>{t.title(kind === "internal" ? t.internal : t.external)}</DialogTitle>
          <DialogDescription>{t.hint}</DialogDescription>
        </DialogHeader>
        <div className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="win-subject">{t.subject}</Label>
            <div className="flex gap-2">
              <Input id="win-subject" name="subject" autoComplete="off" readOnly value={message.subject} />
              <Button type="button" variant="outline" onClick={() => copy("subject", message.subject)}>
                {copied === "subject" ? t.copied : t.copySubject}
              </Button>
            </div>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="win-body">{t.body}</Label>
            <Textarea id="win-body" name="message" autoComplete="off" value={body} onChange={(e) => setBody(e.target.value)} rows={7} />
            <Button type="button" variant="outline" size="sm" onClick={() => copy("body", body)}>
              {copied === "body" ? t.copied : t.copy}
            </Button>
          </div>
          {kind === "external" && (
            <div className="space-y-1.5">
              <p className="text-sm font-medium">{t.recipients}</p>
              {message.recipients.length === 0 ? (
                <p className="text-sm text-muted-foreground">{t.noRecipients}</p>
              ) : (
                <div className="flex items-center gap-2">
                  <p className="min-w-0 flex-1 break-all text-sm">{message.recipients.join(", ")}</p>
                  <Button type="button" variant="outline" size="sm" onClick={() => copy("to", message.recipients.join(", "))}>
                    {copied === "to" ? t.copied : t.copy}
                  </Button>
                </div>
              )}
            </div>
          )}
          <p className="sr-only" aria-live="polite">
            {copied ? t.copied : ""}
          </p>
          {error && (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          )}
        </div>
        <DialogFooter>
          <Button type="button" variant="outline" onClick={onClose} disabled={pending}>
            {text.process.cancel}
          </Button>
          <Button type="button" onClick={markDone} disabled={pending}>
            {pending ? text.process.saving : t.useAsNote}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
