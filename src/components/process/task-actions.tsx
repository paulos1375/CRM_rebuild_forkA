"use client";

import Link from "next/link";
import { useState } from "react";
import { completeTaskAction, skipTaskAction } from "@/app/processes/actions";
import { Button, buttonVariants } from "@/components/ui/button";
import { formOfTemplateTask, SENT_TEXT_TASKS, widgetOfTemplateTask } from "@/lib/domain/processes";
import { text } from "@/lib/text";
import { ReasonDialog } from "./reason-dialog";

type Mode = "done" | "skip" | null;

/**
 * The buttons of a task in My tasks. A task that collects something (a form, a widget, or the text of a sent
 * email) is not completed from here: "Open task" goes to its step on the process page (spec/12 rule 12), where
 * the form is. A plain task gets Done with a note, and every task can be skipped.
 */
export function TaskActions({
  taskId,
  processId,
  title,
  mandatory,
  templateKey = null,
}: {
  taskId: number;
  processId: number;
  title: string;
  mandatory: boolean;
  /** The key of the template task, which says whether the task collects something (spec/12). */
  templateKey?: string | null;
}) {
  const [mode, setMode] = useState<Mode>(null);
  const guided = formOfTemplateTask(templateKey) !== null || widgetOfTemplateTask(templateKey) !== null || (templateKey !== null && SENT_TEXT_TASKS.includes(templateKey));
  const d = text.process.taskDialog;
  const close = () => setMode(null);

  return (
    <div className="flex flex-wrap gap-2">
      {guided ? (
        <Link href={`/processes/${processId}?task=${taskId}`} className={buttonVariants({ size: "sm" })} aria-label={`${text.process.focus.openTask}: ${title}`}>
          {text.process.focus.openTask}
        </Link>
      ) : (
        <Button size="sm" onClick={() => setMode("done")} aria-label={`${text.process.page.done}: ${title}`}>
          {text.process.page.done}
        </Button>
      )}
      <Button size="sm" variant="outline" onClick={() => setMode("skip")} aria-label={`${text.process.page.skip}: ${title}`}>
        {text.process.page.skip}
      </Button>

      {mode === "done" && (
        <ReasonDialog title={d.doneTitle(title)} label={d.doneNote} required={false} confirmLabel={d.doneConfirm} onSubmit={(note) => completeTaskAction(taskId, note)} onClose={close} />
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
    </div>
  );
}
