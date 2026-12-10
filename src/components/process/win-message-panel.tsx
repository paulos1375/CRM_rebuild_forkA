"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { completeTaskAction } from "@/app/processes/actions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import type { MessageKind, WinMessage } from "@/lib/domain/win-messages";
import { text } from "@/lib/text";

/**
 * The prefilled win message with copy buttons (spec/08), and below it a box for the text of the email
 * that was actually sent (spec/12). Nothing is sent from here. The pasted text is kept as the note of
 * the task, and the task can only be marked done once it is filled in.
 */
export function WinMessagePanel({ taskId, kind, message, afterHref }: { taskId: number; kind: MessageKind; message: WinMessage; afterHref: string }) {
  const t = text.process.messages;
  const router = useRouter();
  const [body, setBody] = useState(message.body);
  const [sent, setSent] = useState("");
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
      const result = await completeTaskAction(taskId, sent);
      if (result.status === "ok") router.replace(afterHref);
      else setError(result.status === "error" ? (result.message ?? text.errors.saveFailed) : text.errors.saveFailed);
    });
  }

  return (
    <div className="max-w-xl space-y-4">
      <p className="text-sm text-muted-foreground">{t.hint}</p>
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
          <div className="space-y-1.5">
            <Label htmlFor="win-sent">{t.sent}</Label>
            <Textarea id="win-sent" name="sent" autoComplete="off" value={sent} onChange={(e) => setSent(e.target.value)} rows={6} placeholder={t.sentPlaceholder} />
          </div>
          <p className="sr-only" aria-live="polite">
            {copied ? t.copied : ""}
          </p>
          {error && (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          )}
      <div className="flex flex-wrap items-center gap-3">
        <Button type="button" onClick={markDone} disabled={pending || sent.trim() === ""}>
          {pending ? text.process.saving : t.useAsNote}
        </Button>
        <p className="text-sm text-muted-foreground" aria-live="polite">
          {sent.trim() === "" ? t.sentNeeded : ""}
        </p>
      </div>
    </div>
  );
}
