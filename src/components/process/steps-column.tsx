import { Check, CircleAlert, CircleDashed, CircleDot, CircleSlash, ListChecks } from "lucide-react";
import Link from "next/link";
import { COLLECTED_PARAM, stepStatus, type Focus, type StepStatus } from "@/lib/domain/process-focus";
import { stagesOf, type ProcessStage, type ProcessStatus, type ProcessType, type TaskStatus } from "@/lib/domain/processes";
import { formatDate } from "@/lib/format";
import { statusStyles } from "@/lib/status-styles";
import { text } from "@/lib/text";
import { cn } from "@/lib/utils";

interface ColumnTask {
  id: number;
  stage: ProcessStage;
  title: string;
  mandatory: boolean;
  status: TaskStatus;
  dueDate: string;
}

export const STEP_ICON: Record<StepStatus, typeof Check> = { done: Check, skipped: CircleSlash, overdue: CircleAlert, current: CircleDot, upcoming: CircleDashed, not_done: CircleDashed };

/**
 * The column of the process page (spec/12 rule 12): every stage with its tasks and their status, and
 * Collected so far as the last entry. Each entry is a link, so the selected step is in the address. On a small
 * screen it is the list to choose from, above the step.
 */
export function StepsColumn({
  basePath,
  tasks,
  process,
  focus,
  today,
}: {
  basePath: string;
  tasks: ColumnTask[];
  process: { type: ProcessType; stage: ProcessStage; status: ProcessStatus };
  focus: Focus;
  today: string;
}) {
  const t = text.process;
  return (
    <nav aria-label={t.steps.column} className="space-y-5">
      {stagesOf(process.type).map((stage) => {
        const inStage = tasks.filter((task) => task.stage === stage);
        const mandatory = inStage.filter((task) => task.mandatory);
        const done = mandatory.filter((task) => task.status !== "open").length;
        const isCurrent = process.status === "running" && stage === process.stage;
        const ready = isCurrent && mandatory.length === done;
        return (
          <section key={stage} aria-labelledby={`column-${stage}`} className="space-y-1">
            <div className="flex flex-wrap items-baseline justify-between gap-x-2 px-2">
              <h3 id={`column-${stage}`} className="text-sm font-semibold">
                {t.stage[stage]}
                {isCurrent && <span className="ml-2 text-xs font-normal text-muted-foreground">({t.page.currentStage})</span>}
              </h3>
              <span className="text-xs text-muted-foreground">{ready ? t.steps.stageReady : t.steps.stageProgress(done, mandatory.length)}</span>
            </div>
            {inStage.length === 0 ? (
              <p className="px-2 text-sm text-muted-foreground">{t.page.noTasksInStage}</p>
            ) : (
              <ul className="space-y-0.5">
                {inStage.map((task) => {
                  const status = stepStatus(task, process, today);
                  const Icon = STEP_ICON[status];
                  const selected = focus.kind === "task" && focus.taskId === task.id;
                  return (
                    <li key={task.id}>
                      <Link
                        href={`${basePath}?task=${task.id}`}
                        scroll={false}
                        aria-current={selected ? "step" : undefined}
                        className={cn(
                          "flex items-start gap-2 rounded-md border border-transparent px-2 py-1.5 text-sm hover:bg-muted focus-visible:outline-2 focus-visible:outline-ring",
                          selected && "border-foreground bg-muted",
                        )}
                      >
                        <Icon aria-hidden className={cn("mt-0.5 size-4 shrink-0", status === "overdue" ? statusStyles.overdue : "text-muted-foreground")} />
                        <span className="min-w-0 flex-1">
                          <span className={cn("block break-words", status === "done" || status === "skipped" ? "text-muted-foreground" : "font-medium")}>{task.title}</span>
                          <span className={cn("block text-xs", status === "overdue" ? `font-medium ${statusStyles.overdue}` : "text-muted-foreground")}>
                            {t.steps.status[status]}
                            {status !== "done" && status !== "skipped" && <> &middot; {t.page.dueDate} {formatDate(task.dueDate)}</>}
                            {!task.mandatory && <> &middot; {t.optional}</>}
                          </span>
                        </span>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
        );
      })}
      <div className="border-t pt-3">
        <Link
          href={`${basePath}?task=${COLLECTED_PARAM}`}
          scroll={false}
          aria-current={focus.kind === "collected" ? "step" : undefined}
          className={cn(
            "flex items-center gap-2 rounded-md border border-transparent px-2 py-1.5 text-sm font-medium hover:bg-muted focus-visible:outline-2 focus-visible:outline-ring",
            focus.kind === "collected" && "border-foreground bg-muted",
          )}
        >
          <ListChecks aria-hidden className="size-4 shrink-0 text-muted-foreground" />
          {t.steps.collected}
        </Link>
      </div>
    </nav>
  );
}
