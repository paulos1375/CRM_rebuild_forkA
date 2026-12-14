import type { Metadata } from "next";
import { TrialPanel } from "./trial-panel";

export const metadata: Metadata = { title: "DBOS trial" };

/** A screen for the DBOS trial only (branch dbos-trial). It is not in the navigation and is removed after the trial. */
export default function DbosTrialPage() {
  return (
    <div className="space-y-4">
      <div className="space-y-1">
        <h1 className="text-xl font-semibold">DBOS trial</h1>
        <p className="text-sm text-muted-foreground">
          One small process with a waiting step, run by DBOS in its own worker. Everything below is read from DBOS, not from our process tables.
        </p>
      </div>
      <TrialPanel />
    </div>
  );
}
