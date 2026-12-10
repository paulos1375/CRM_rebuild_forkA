import Link from "next/link";
import { Suspense } from "react";
import { ProcessAreaNav } from "@/components/process/process-area-nav";
import { ProcessDiagram } from "@/components/process/process-diagram";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { getRunningCountsByType } from "@/lib/data/process-lists";
import { modelDiagram, triggerOf } from "@/lib/domain/process-models";
import { PROCESS_TYPES } from "@/lib/domain/processes";
import { text } from "@/lib/text";

// The design view of the processes (spec/10, Process models): read-only, drawn from the templates in code.

export default function ProcessModelsPage() {
  return (
    <main id="main-content" className="mx-auto w-full max-w-screen-2xl space-y-4 px-6 py-6">
      <h1 className="text-xl font-semibold">{text.process.models.title}</h1>
      <ProcessAreaNav current="models" />
      <p className="max-w-3xl text-sm text-muted-foreground">{text.process.models.intro}</p>
      <Suspense fallback={<p className="text-sm text-muted-foreground">{text.process.models.loading}</p>}>
        <ModelCards />
      </Suspense>
    </main>
  );
}

async function ModelCards() {
  const counts = await getRunningCountsByType();
  const m = text.process.models;
  return (
    <div className="space-y-4">
      {PROCESS_TYPES.map((type) => {
        const trigger = triggerOf(type);
        const name = text.process.type[type];
        return (
          <Card key={type}>
            <CardHeader className="space-y-1">
              <CardTitle>{name}</CardTitle>
              <p className="text-sm text-muted-foreground">{trigger.kind === "automatic" ? m.triggerAutomatic(trigger.stage) : m.triggerManual}</p>
              <p className="text-sm">
                {m.running(counts[type])}
                {counts[type] > 0 && (
                  <>
                    {" "}
                    <Link href={`/processes?owner=all&type=${type}`} className="rounded-sm underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-ring">
                      {m.viewRunning}
                    </Link>
                  </>
                )}
              </p>
            </CardHeader>
            <CardContent>
              <ProcessDiagram stages={modelDiagram(type)} label={m.stagesLabel(name)} mode="model" startWord={type === "project_start" ? m.fromWin : m.fromStart} />
            </CardContent>
          </Card>
        );
      })}
    </div>
  );
}
