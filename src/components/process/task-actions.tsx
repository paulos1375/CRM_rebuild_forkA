"use client";

import { useState } from "react";
import { completeTaskAction, skipTaskAction } from "@/app/processes/actions";
import { Button } from "@/components/ui/button";
import { formOfTemplateTask, SENT_TEXT_TASKS, widgetOfTemplateTask } from "@/lib/domain/processes";
import type { MessageKind, WinMessage } from "@/lib/domain/win-messages";
import { text } from "@/lib/text";
import { GuidedTaskDialog } from "./guided-task-dialog";
import { ReasonDialog } from "./reason-dialog";
import { readWidget, WidgetTaskDialog, type WidgetLoaded } from "./widget-task-dialog";
import { WinMessageDialog } from "./win-message-dialog";

type Mode = "done" | "skip" | "message" | null;

/** Done, Skip and, on the win communication tasks, Prepare message. Used on the process page and in My tasks. */
export function TaskActions({
  taskId,
  title,
  mandatory,
  templateKey = null,
  users = [],
  message,
}: {
  taskId: number;
  title: string;
  mandatory: boolean;
  /** The key of the template task, which says whether Done opens a form (spec/12). */
  templateKey?: string | null;
  users?: { id: number; name: string }[];
  message?: { kind: MessageKind; message: WinMessage } | null;
}) {
  const [mode, setMode] = useState<Mode>(null);
  const form = formOfTemplateTask(templateKey);
  const widget = widgetOfTemplateTask(templateKey);
  const [loaded, setLoaded] = useState<WidgetLoaded>({ state: "loading" });

  // A staffing task opens its screen, which reads the project first and again after each change of a role.
  async function openWidget() {
    setLoaded({ state: "loading" });
    setMode("done");
    setLoaded(await readWidget(taskId));
  }
  async function reloadWidget() {
    setLoaded(await readWidget(taskId));
  }
  const needsSentText = templateKey !== null && SENT_TEXT_TASKS.includes(templateKey);
  const d = text.process.taskDialog;
  const close = () => setMode(null);

  return (
    <div className="flex flex-wrap gap-2">
      {message && (
        <Button size="sm" variant="outline" onClick={() => setMode("message")} aria-label={`${text.process.messages.prepare}: ${title}`}>
          {text.process.messages.prepare}
        </Button>
      )}
      <Button size="sm" onClick={() => (widget ? void openWidget() : setMode(message ? "message" : "done"))} aria-label={`${text.process.page.done}: ${title}`}>
        {text.process.page.done}
      </Button>
      <Button size="sm" variant="outline" onClick={() => setMode("skip")} aria-label={`${text.process.page.skip}: ${title}`}>
        {text.process.page.skip}
      </Button>

      {mode === "done" && form && <GuidedTaskDialog taskId={taskId} title={title} form={form} users={users} onClose={close} />}
      {mode === "done" && widget && <WidgetTaskDialog taskId={taskId} title={title} widget={widget} loaded={loaded} onChanged={reloadWidget} onClose={close} />}
      {mode === "done" && !form && !widget && (
        <ReasonDialog
          title={d.doneTitle(title)}
          label={needsSentText ? text.process.messages.sentOnly : d.doneNote}
          description={needsSentText ? text.process.messages.sentNeeded : undefined}
          required={needsSentText}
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
