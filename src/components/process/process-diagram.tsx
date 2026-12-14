import { ChevronRight } from "lucide-react";
import Link from "next/link";
import type { DiagramStage } from "@/lib/domain/process-models";
import { statusStyles } from "@/lib/status-styles";
import { text } from "@/lib/text";
import { cn } from "@/lib/utils";
import { STEP_ICON } from "./steps-column";

/**
 * The diagram of a process type: stages left to right, each with its tasks (spec/10). The model shows what the
 * template says, the map shows a process with the status of every task. Colour is for status only; every status
 * also has an icon and words. On a narrow screen the stages stack.
 */
export function ProcessDiagram({
  stages,
  label,
  mode,
  basePath,
  startWord,
}: {
  stages: DiagramStage[];
  label: string;
  mode: "model" | "map";
  /** The map links each task to its step on the process page. */
  basePath?: string;
  /** "win" for project start, "start" for the others, in the due days of the model. */
  startWord?: string;
}) {
  const m = text.process.models;
  const map = text.process.map;
  return (
    <ol aria-label={label} className="flex flex-col gap-2 lg:flex-row lg:items-stretch">
      {stages.map((stage, index) => (
        <li key={stage.stage} className="flex min-w-0 flex-1 flex-col gap-2 lg:flex-row lg:items-stretch">
          {index > 0 && <ChevronRight aria-hidden className="hidden size-5 shrink-0 self-center text-muted-foreground lg:block" />}
          <section aria-labelledby={`diagram-${label}-${stage.stage}`} className={cn("min-w-0 flex-1 space-y-2 rounded-lg border p-3", stage.current && "border-foreground")}>
            <header className="flex flex-wrap items-baseline justify-between gap-x-2">
              <h3 id={`diagram-${label}-${stage.stage}`} className="text-sm font-semibold">
                {text.process.stage[stage.stage]}
              </h3>
              {stage.current && <span className="text-xs font-medium">{map.currentStage}</span>}
              {stage.progress && <span className="text-xs text-muted-foreground">{map.stageProgress(stage.progress.done, stage.progress.total)}</span>}
            </header>
            <ul className="space-y-1.5">
              {stage.tasks.map((task, i) => {
                const Icon = task.status ? STEP_ICON[task.status] : null;
                const overdue = task.status === "overdue";
                const title = (
                  <span className={cn("block break-words text-sm", task.status === "done" || task.status === "skipped" ? "text-muted-foreground" : "font-medium")}>{task.title}</span>
                );
                return (
                  <li key={task.taskId ?? `${task.key}-${i}`} className="flex items-start gap-2 rounded-md bg-muted/40 px-2 py-1.5">
                    {Icon && <Icon aria-hidden className={cn("mt-0.5 size-4 shrink-0", overdue ? statusStyles.overdue : "text-muted-foreground")} />}
                    <span className="min-w-0 flex-1">
                      {mode === "map" && basePath && task.taskId !== null ? (
                        <Link href={`${basePath}?task=${task.taskId}`} aria-label={map.openTask(task.title)} className="rounded-sm hover:underline focus-visible:outline-2 focus-visible:outline-ring">
                          {title}
                        </Link>
                      ) : (
                        title
                      )}
                      <span className={cn("block text-xs", overdue ? `font-medium ${statusStyles.overdue}` : "text-muted-foreground")}>
                        {task.status && text.process.steps.status[task.status]}
                        {task.status && !task.mandatory && <> &middot; {text.process.optional}</>}
                        {mode === "model" && (
                          <>
                            {task.mandatory ? m.mandatory : m.optional}
                            {task.dueFrom ? (
                              <> &middot; {m.dueFrom(task.dueFrom, task.dueAfterDays, startWord ?? m.fromStart)}</>
                            ) : (
                              task.dueAfterDays !== null && <> &middot; {m.dueAfter(task.dueAfterDays, startWord ?? m.fromStart)}</>
                            )}
                            {task.requires && <> &middot; {m.requires[task.requires]}</>}
                          </>
                        )}
                      </span>
                      {(task.independentReview || task.newCustomerOnly) && (
                        <span className="mt-0.5 flex flex-wrap gap-x-3 text-xs text-muted-foreground">
                          {task.independentReview && <span title={m.independentReviewHint}>{m.independentReview}</span>}
                          {task.newCustomerOnly && <span>{m.newCustomerOnly}</span>}
                        </span>
                      )}
                    </span>
                  </li>
                );
              })}
            </ul>
          </section>
        </li>
      ))}
    </ol>
  );
}
