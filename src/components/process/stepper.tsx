import { Check } from "lucide-react";
import { PROCESS_STAGES, type ProcessStage, type ProcessStatus } from "@/lib/domain/processes";
import { text } from "@/lib/text";
import { cn } from "@/lib/utils";

/** The three stages with the progress of each: done, current or still to come (spec/08, Process page). */
export function Stepper({
  stage,
  status,
  progress,
}: {
  stage: ProcessStage;
  status: ProcessStatus;
  progress: Record<ProcessStage, { done: number; total: number }>;
}) {
  const p = text.process.page;
  const currentIndex = PROCESS_STAGES.indexOf(stage);
  return (
    <ol aria-label={p.stepper} className="grid gap-3 sm:grid-cols-3">
      {PROCESS_STAGES.map((s, index) => {
        const finished = status === "completed" || index < currentIndex;
        const current = status === "running" && index === currentIndex;
        const endedHere = status === "cancelled" && index === currentIndex;
        return (
          <li
            key={s}
            aria-current={current ? "step" : undefined}
            className={cn("rounded-lg border p-3", current && "border-foreground", !finished && !current && "text-muted-foreground")}
          >
            <div className="flex items-center gap-2 text-sm font-medium">
              {finished ? (
                <Check aria-hidden className="size-4" />
              ) : (
                <span aria-hidden className="inline-flex size-4 items-center justify-center rounded-full border text-[10px]">
                  {index + 1}
                </span>
              )}
              {text.process.stage[s]}
              {current && <span className="text-xs font-normal">({p.currentStage})</span>}
              {endedHere && <span className="text-xs font-normal">({text.process.history.endedHere})</span>}
            </div>
            <p className="mt-1 text-xs">{p.stageProgress(progress[s].done, progress[s].total)}</p>
          </li>
        );
      })}
    </ol>
  );
}
