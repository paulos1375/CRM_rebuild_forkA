"use client";

import { useCallback, useEffect, useState, useTransition } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { cancelRun, listRuns, runSteps, sendAnswer, startRun, type TrialRun, type TrialStep } from "./actions";
import { syncSecretsToVault } from "./sync-secrets";

// Trial screen: plain English text here on purpose, it is removed with the rest of the trial.

const time = (ms: number | null) => (ms === null ? "–" : new Date(ms).toLocaleTimeString("en-GB"));

export function TrialPanel() {
  const [runs, setRuns] = useState<TrialRun[]>([]);
  const [selected, setSelected] = useState<string | null>(null);
  const [steps, setSteps] = useState<TrialStep[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [syncReport, setSyncReport] = useState<string[] | null>(null);
  const [pending, startTransition] = useTransition();

  const refresh = useCallback(async () => {
    try {
      setRuns(await listRuns());
      if (selected) setSteps(await runSteps(selected));
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not read DBOS");
    }
  }, [selected]);

  useEffect(() => {
    const first = setTimeout(refresh, 0);
    const timer = setInterval(refresh, 2000);
    return () => {
      clearTimeout(first);
      clearInterval(timer);
    };
  }, [refresh]);

  const act = (work: () => Promise<unknown>) =>
    startTransition(async () => {
      try {
        await work();
        await refresh();
      } catch (e) {
        setError(e instanceof Error ? e.message : "Failed");
      }
    });

  const current = runs.find((r) => r.id === selected) ?? null;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <Button disabled={pending} onClick={() => act(async () => setSelected((await startRun(`Run ${new Date().toLocaleTimeString("en-GB")}`, 60)).id))}>
          Start a run (waits 60 s for an answer)
        </Button>
        <Button variant="outline" onClick={() => act(refresh)}>
          Refresh
        </Button>
        <Button variant="outline" disabled={pending} onClick={() => act(async () => setSyncReport(await syncSecretsToVault().catch((e: unknown) => [`The action did not run: ${e instanceof Error ? e.message : "unknown error"}`])))}>
          Copy this deployment&apos;s secrets to the Vault
        </Button>
      </div>
      {syncReport && (
        <ul role="status" className="space-y-1 rounded-md border bg-muted/40 p-3 text-xs">
          {syncReport.map((line) => (
            <li key={line}>{line}</li>
          ))}
        </ul>
      )}
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
      <div className="grid gap-6 lg:grid-cols-2">
        <section aria-label="Runs" className="space-y-2">
          <h2 className="text-sm font-medium">Runs</h2>
          {runs.length === 0 && <p className="text-sm text-muted-foreground">No runs yet.</p>}
          <ul className="space-y-1">
            {runs.map((run) => (
              <li key={run.id}>
                <button
                  type="button"
                  onClick={() => setSelected(run.id)}
                  aria-pressed={run.id === selected}
                  className="flex w-full items-center justify-between gap-3 rounded-md border px-3 py-2 text-left text-sm hover:bg-muted aria-pressed:border-foreground"
                >
                  <span className="min-w-0 truncate">{run.label || run.id}</span>
                  <span className="flex shrink-0 items-center gap-2">
                    {run.stage && <span className="text-xs text-muted-foreground">{run.stage}</span>}
                    <Badge variant="outline">{run.status}</Badge>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </section>
        <section aria-label="Steps" className="space-y-2">
          <h2 className="text-sm font-medium">Steps of the selected run</h2>
          {!current && <p className="text-sm text-muted-foreground">Select a run.</p>}
          {current && (
            <>
              <p className="break-all text-xs text-muted-foreground">
                {current.id} · started {time(current.createdAt)} · finished {time(current.completedAt)}
              </p>
              <div className="flex flex-wrap gap-2">
                <Button size="sm" disabled={pending || current.stage !== "waiting"} onClick={() => act(() => sendAnswer(current.id))}>
                  Send the answer
                </Button>
                <Button size="sm" variant="outline" disabled={pending || ["SUCCESS", "ERROR", "CANCELLED"].includes(current.status)} onClick={() => act(() => cancelRun(current.id))}>
                  Cancel
                </Button>
              </div>
              <ol className="space-y-1 text-sm">
                {steps.length === 0 && <li className="text-muted-foreground">No step has finished yet.</li>}
                {steps.map((s) => (
                  <li key={s.order} className="rounded-md border px-3 py-2">
                    <span className="font-medium">{s.name}</span>{" "}
                    <span className="text-xs text-muted-foreground">
                      {time(s.startedAt)} to {time(s.completedAt)}
                    </span>
                    {s.output && <p className="break-words text-xs">{s.output}</p>}
                    {s.error && <p className="break-words text-xs text-destructive">{s.error}</p>}
                  </li>
                ))}
              </ol>
            </>
          )}
        </section>
      </div>
    </div>
  );
}
