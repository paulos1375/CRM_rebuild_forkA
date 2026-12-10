import Link from "next/link";
import { CompanyName } from "@/components/company/company-logo";
import { Badge } from "@/components/ui/badge";
import { toAmsterdamDate } from "@/lib/domain/dates";
import type { MyTaskRow } from "@/lib/domain/process-views";
import { formatDate } from "@/lib/format";
import { statusStyles } from "@/lib/status-styles";
import { text } from "@/lib/text";
import { TaskActions } from "./task-actions";

/** One line of My tasks: the task, where it belongs, and Done and Skip for an open one. */
export function MyTaskLine({ task, today }: { task: MyTaskRow; today: string }) {
  const t = text.process.myTasks;
  const open = task.status === "open";
  const overdue = open && task.dueDate < today;
  return (
    <li className="flex flex-wrap items-start gap-x-4 gap-y-2 p-3">
      <div className="min-w-0 flex-1 space-y-1">
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-medium">{task.title}</span>
          <Badge variant="outline">{task.mandatory ? text.process.mandatory : text.process.optional}</Badge>
          <span className="text-xs text-muted-foreground">
            {text.process.type[task.processType]}, {text.process.stage[task.stage]}
          </span>
        </div>
        <p className="flex flex-wrap items-center gap-x-3 text-sm text-muted-foreground">
          <Link href={`/opportunities/${task.opportunityId}`} className="rounded-sm text-foreground hover:underline focus-visible:outline-2 focus-visible:outline-ring">
            {task.opportunityName}
          </Link>
          <Link href={`/companies/${task.companyId}`} className="inline-flex rounded-sm hover:underline focus-visible:outline-2 focus-visible:outline-ring">
            <CompanyName name={task.companyName} website={task.companyWebsite} />
          </Link>
          <span className={overdue ? `font-medium ${statusStyles.overdue}` : undefined}>
            {open ? t.due(formatDate(task.dueDate)) : task.closedAt ? t.closed(formatDate(toAmsterdamDate(task.closedAt))) : null}
            {overdue && ` (${text.process.overdue})`}
          </span>
          <Link href={`/processes/${task.processId}`} className="rounded-sm hover:underline focus-visible:outline-2 focus-visible:outline-ring">
            {t.openProcess}
          </Link>
        </p>
      </div>
      {open && <TaskActions taskId={task.id} processId={task.processId} title={task.title} mandatory={task.mandatory} templateKey={task.templateKey} />}
    </li>
  );
}
