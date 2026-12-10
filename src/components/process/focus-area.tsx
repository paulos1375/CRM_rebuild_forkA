import { Badge } from "@/components/ui/badge";
import { toAmsterdamDate } from "@/lib/domain/dates";
import type { ProcessDetailTask } from "@/lib/data/process-lists";
import type { CollectedStep } from "@/lib/domain/process-focus";
import { stepStatus } from "@/lib/domain/process-focus";
import { formOfTemplateTask, widgetOfTemplateTask, type ProcessStage, type ProcessStatus, type ProcessType } from "@/lib/domain/processes";
import { buildWinMessage, messageKindOf, type WinMessageData } from "@/lib/domain/win-messages";
import type { WidgetData } from "@/lib/widget-data";
import { formatDate } from "@/lib/format";
import { text } from "@/lib/text";
import { GuidedTaskForm } from "./guided-task-form";
import { StepLines } from "./collected-view";
import { AssigneeSelect, DueDateInput } from "./task-controls";
import { PlainDonePanel, SkipButton } from "./task-panels";
import { DatesPanel, StaffingPanel } from "./widget-panels";
import { WinMessagePanel } from "./win-message-panel";

/**
 * The selected step of the process page (spec/12 rule 12): what the step is for, its due date and
 * assignee, and its form or widget. A done or skipped task shows what it collected, read-only.
 */
export function FocusArea({
  task,
  process,
  today,
  users,
  step,
  widget,
  messageData,
  afterHref,
}: {
  task: ProcessDetailTask;
  process: { type: ProcessType; stage: ProcessStage; status: ProcessStatus };
  today: string;
  users: { id: number; name: string }[];
  step: CollectedStep | null;
  widget: WidgetData | { error: string } | null;
  messageData: WinMessageData | null;
  afterHref: string;
}) {
  const p = text.process;
  const status = stepStatus(task, process, today);
  const editable = process.status === "running" && task.status === "open";
  const form = formOfTemplateTask(task.templateKey);
  const widgetKind = widgetOfTemplateTask(task.templateKey);
  const messageKind = messageKindOf(task.templateKey);

  return (
    <section aria-labelledby="focus-title" className="space-y-5 rounded-lg border p-5">
      <header className="space-y-2">
        <div className="flex flex-wrap items-center gap-2">
          <h2 id="focus-title" className="min-w-0 break-words text-lg font-semibold">
            {task.title}
          </h2>
          <Badge variant="outline">{task.mandatory ? p.mandatory : p.optional}</Badge>
          <Badge variant={status === "overdue" ? "destructive" : "secondary"}>{p.steps.status[status]}</Badge>
          {task.escalatedAt && task.status === "open" && <Badge variant="destructive">{p.escalated}</Badge>}
        </div>
        {task.description && <p className="max-w-prose break-words text-sm text-muted-foreground">{task.description}</p>}
        {editable ? (
          <div className="flex flex-wrap items-start gap-2 pt-1">
            <AssigneeSelect taskId={task.id} title={task.title} assigneeId={task.assigneeId} users={users} />
            <DueDateInput taskId={task.id} title={task.title} dueDate={task.dueDate} overdue={status === "overdue"} />
          </div>
        ) : (
          <p className="text-sm text-muted-foreground">
            {task.assigneeName}. {p.page.dueDate} {formatDate(task.dueDate)}
            {task.closedAt && task.closedByName && <> {p.page.closedBy(task.closedByName, formatDate(toAmsterdamDate(task.closedAt)))}</>}
          </p>
        )}
      </header>

      {editable ? (
        <div className="space-y-4">
          {form && <GuidedTaskForm key={task.id} taskId={task.id} form={form} users={users} afterHref={afterHref} />}
          {widgetKind && widget && "error" in widget && (
            <p role="alert" className="text-sm text-destructive">
              {widget.error}
            </p>
          )}
          {widgetKind && widget && !("error" in widget) && <WidgetBody key={task.id} taskId={task.id} widget={widget} afterHref={afterHref} />}
          {messageKind && messageData && <WinMessagePanel key={task.id} taskId={task.id} kind={messageKind} message={buildWinMessage(messageKind, messageData)} afterHref={afterHref} />}
          {!form && !widgetKind && !messageKind && <PlainDonePanel key={task.id} taskId={task.id} afterHref={afterHref} />}
          <div className="border-t pt-4">
            <SkipButton taskId={task.id} title={task.title} mandatory={task.mandatory} afterHref={afterHref} />
          </div>
        </div>
      ) : (
        <div className="space-y-3">
          {process.status !== "running" && task.status === "open" && <p className="text-sm text-muted-foreground">{p.focus.readOnlyEnded}</p>}
          {task.status === "skipped" && <p className="text-sm font-medium">{p.focus.skipped}</p>}
          {step && task.status !== "skipped" && task.status !== "open" && (
            <div className="space-y-1.5">
              <h3 className="text-sm font-semibold">{p.focus.collectedHere}</h3>
              <StepLines lines={step.lines} />
            </div>
          )}
          {task.closingNote && !step?.lines.some((l) => l.value === task.closingNote) && (
            <p className="whitespace-pre-wrap break-words text-sm">
              <span className="text-muted-foreground">{p.page.note}: </span>
              {task.closingNote}
            </p>
          )}
          {task.status === "done" && !step && !task.closingNote && <p className="text-sm text-muted-foreground">{p.focus.nothingCollected}</p>}
        </div>
      )}
    </section>
  );
}

function WidgetBody({ taskId, widget, afterHref }: { taskId: number; widget: WidgetData; afterHref: string }) {
  if (widget.widget === "delivery_dates") return <DatesPanel taskId={taskId} start={widget.start} end={widget.end} afterHref={afterHref} />;
  return <StaffingPanel taskId={taskId} widget={widget.widget} staffing={widget.staffing} afterHref={afterHref} />;
}
