import { CircleCheck, CircleSlash, Circle } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { toAmsterdamDate } from "@/lib/domain/dates";
import type { ProcessDetailTask } from "@/lib/data/process-lists";
import { PROCESS_STAGES, isOverdue, type ProcessStage } from "@/lib/domain/processes";
import { buildWinMessage, messageKindOf, type WinMessageData } from "@/lib/domain/win-messages";
import { formatDate } from "@/lib/format";
import { statusStyles } from "@/lib/status-styles";
import { text } from "@/lib/text";
import { TaskActions } from "./task-actions";
import { AssigneeSelect, DueDateInput } from "./task-controls";

/** The tasks grouped by stage, each with its status and, while the process runs, its actions (spec/08). */
export function TaskList({
  tasks,
  running,
  users,
  today,
  messageData,
}: {
  tasks: ProcessDetailTask[];
  running: boolean;
  users: { id: number; name: string }[];
  today: string;
  messageData: WinMessageData | null;
}) {
  const p = text.process;
  return (
    <div className="space-y-6">
      {PROCESS_STAGES.map((stage) => {
        const inStage = tasks.filter((t) => t.stage === stage);
        return (
          <section key={stage} aria-labelledby={`stage-${stage}`} className="space-y-2">
            <h3 id={`stage-${stage}`} className="text-sm font-semibold">
              {p.stage[stage as ProcessStage]}
            </h3>
            {inStage.length === 0 ? (
              <p className="text-sm text-muted-foreground">{p.page.noTasksInStage}</p>
            ) : (
              <ul className="divide-y rounded-lg border">
                {inStage.map((task) => (
                  <TaskItem key={task.id} task={task} editable={running && task.status === "open"} users={users} today={today} messageData={messageData} />
                ))}
              </ul>
            )}
          </section>
        );
      })}
    </div>
  );
}

function TaskItem({ task, editable, users, today, messageData }: { task: ProcessDetailTask; editable: boolean; users: { id: number; name: string }[]; today: string; messageData: WinMessageData | null }) {
  const p = text.process;
  const overdue = isOverdue(task, today);
  const kind = editable ? messageKindOf(task.templateKey) : null;
  const message = kind && messageData ? { kind, message: buildWinMessage(kind, messageData) } : null;
  const Icon = task.status === "done" ? CircleCheck : task.status === "skipped" ? CircleSlash : Circle;

  return (
    <li className="flex flex-wrap items-start gap-x-4 gap-y-2 p-3">
      <Icon aria-hidden className="mt-0.5 size-5 shrink-0 text-muted-foreground" />
      <div className="min-w-0 flex-1 space-y-1">
        <div className="flex flex-wrap items-center gap-2">
          <span className={task.status === "open" ? "font-medium" : "font-medium text-muted-foreground"}>{task.title}</span>
          <span className="sr-only">{p.taskStatus[task.status]}</span>
          <Badge variant="outline">{task.mandatory ? p.mandatory : p.optional}</Badge>
          {task.status === "skipped" && <Badge variant="secondary">{p.taskStatus.skipped}</Badge>}
          {task.escalatedAt && task.status === "open" && <Badge variant="destructive">{p.escalated}</Badge>}
          {overdue && <span className={`text-xs font-medium ${statusStyles.overdue}`}>{p.overdue}</span>}
        </div>
        {task.description && <p className="break-words text-sm text-muted-foreground">{task.description}</p>}
        {editable ? (
          <div className="flex flex-wrap items-start gap-2 pt-1">
            <AssigneeSelect taskId={task.id} title={task.title} assigneeId={task.assigneeId} users={users} />
            <DueDateInput taskId={task.id} title={task.title} dueDate={task.dueDate} overdue={overdue} />
          </div>
        ) : (
          <p className="text-sm text-muted-foreground">
            {task.assigneeName}. {p.page.dueDate} {formatDate(task.dueDate)}
            {task.closedAt && task.closedByName && <> {p.page.closedBy(task.closedByName, formatDate(toAmsterdamDate(task.closedAt)))}</>}
          </p>
        )}
        {task.closingNote && (
          <p className="whitespace-pre-wrap break-words text-sm">
            <span className="text-muted-foreground">{p.page.note}: </span>
            {task.closingNote}
          </p>
        )}
      </div>
      {editable && <TaskActions taskId={task.id} title={task.title} mandatory={task.mandatory} templateKey={task.templateKey} users={users} message={message} />}
    </li>
  );
}
