"use client";

import { useState } from "react";
import { completeTaskAction, skipTaskAction } from "@/app/processes/actions";
import { Button } from "@/components/ui/button";
import type { MessageKind, WinMessage } from "@/lib/domain/win-messages";
import { text } from "@/lib/text";
import { ReasonDialog } from "./reason-dialog";
import { WinMessageDialog } from "./win-message-dialog";

type Mode = "done" | "skip" | "message" | null;

/** Done, Skip and, on the win communication tasks, Prepare message. Used on the process page and in My tasks. */
export function TaskActions({
  taskId,
  title,
  mandatory,
  message,
}: {
  taskId: number;
  title: string;
  mandatory: boolean;
  message?: { kind: MessageKind; message: WinMessage } | null;
}) {
  const [mode, setMode] = useState<Mode>(null);
  const d = text.process.taskDialog;
  const close = () => setMode(null);

  return (
    <div className="flex flex-wrap gap-2">
      {message && (
        <Button size="sm" variant="outline" onClick={() => setMode("message")} aria-label={`${text.process.messages.prepare}: ${title}`}>
          {text.process.messages.prepare}
        </Button>
      )}
      <Button size="sm" onClick={() => setMode("done")} aria-label={`${text.process.page.done}: ${title}`}>
        {text.process.page.done}
      </Button>
      <Button size="sm" variant="outline" onClick={() => setMode("skip")} aria-label={`${text.process.page.skip}: ${title}`}>
        {text.process.page.skip}
      </Button>

      {mode === "done" && (
        <ReasonDialog
          title={d.doneTitle(title)}
          label={d.doneNote}
          required={false}
          confirmLabel={d.doneConfirm}
          onSubmit={(note) => completeTaskAction(taskId, note)}
          onClose={close}
        />
      )}
      {mode === "skip" && (
        <ReasonDialog
          title={d.skipTitle(title)}
          description={mandatory ? d.skipReasonRequired : undefined}
          label={mandatory ? text.process.page.cancelReason : d.skipReasonOptional}
          required={mandatory}
          confirmLabel={d.skipConfirm}
          onSubmit={(reason) => skipTaskAction(taskId, reason)}
          onClose={close}
        />
      )}
      {mode === "message" && message && <WinMessageDialog taskId={taskId} kind={message.kind} message={message.message} onClose={close} />}
    </div>
  );
}
