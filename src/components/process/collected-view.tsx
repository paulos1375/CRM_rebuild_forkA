import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import type { CollectedLine, CollectedStep } from "@/lib/domain/process-focus";
import { stagesOf, type ProcessType } from "@/lib/domain/processes";
import { text } from "@/lib/text";

/** The lines of one step: the value, or a muted "Not filled in yet" while it is missing. */
export function StepLines({ lines }: { lines: CollectedLine[] }) {
  return (
    <dl className="space-y-1 text-sm">
      {lines.map((line, index) => (
        <div key={`${line.label}-${index}`} className="grid gap-x-4 sm:grid-cols-[14rem_1fr]">
          <dt className="text-muted-foreground">{line.label}</dt>
          <dd className="whitespace-pre-wrap break-words">{line.value ?? <span className="text-muted-foreground">{text.process.collected.missing}</span>}</dd>
        </div>
      ))}
    </dl>
  );
}

/**
 * Collected so far (spec/12 rule 13): what the process has gathered, read-only and grouped by step. A step that
 * is not done yet shows what is still missing, and the fields of the next open step are marked.
 */
export function CollectedView({ steps, basePath, type }: { steps: CollectedStep[]; basePath: string; type: ProcessType }) {
  const c = text.process.collected;
  return (
    <section aria-labelledby="collected-title" className="space-y-5 rounded-lg border p-5">
      <header className="space-y-1">
        <h2 id="collected-title" className="text-lg font-semibold">
          {c.title}
        </h2>
        <p className="text-sm text-muted-foreground">{c.intro}</p>
      </header>
      {steps.length === 0 && <p className="text-sm text-muted-foreground">{c.noSteps}</p>}
      {stagesOf(type).map((stage) => {
        const inStage = steps.filter((s) => s.stage === stage);
        if (inStage.length === 0) return null;
        return (
          <div key={stage} className="space-y-3">
            <h3 className="text-sm font-semibold">{text.process.stage[stage]}</h3>
            {inStage.map((step) => (
              <div key={step.taskId} className={`space-y-1.5 rounded-md border p-3 ${step.current ? "border-foreground" : ""}`}>
                <div className="flex flex-wrap items-center gap-2">
                  <Link href={`${basePath}?task=${step.taskId}`} aria-label={`${c.open}: ${step.title}`} className="rounded-sm text-sm font-medium hover:underline focus-visible:outline-2 focus-visible:outline-ring">
                    {step.title}
                  </Link>
                  <Badge variant="secondary">{text.process.taskStatus[step.status]}</Badge>
                  {step.current && <Badge variant="outline">{c.currentStep}</Badge>}
                </div>
                <StepLines lines={step.lines} />
              </div>
            ))}
          </div>
        );
      })}
    </section>
  );
}
