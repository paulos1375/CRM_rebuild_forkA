"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { clearRfpFlagAction, startRfpResponseAction } from "@/app/rfp/actions";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { text } from "@/lib/text";
import { RfpStartDialog } from "./rfp-start-dialog";

/**
 * The RFP flag on the opportunity page (RFP spec rules 2 and 4). Ticking it asks for the RFP details and starts the
 * RFP response. While one runs the flag is locked; on a Won or Lost opportunity it cannot be ticked.
 */
export function RfpFlagControl({
  opportunityId,
  rfp,
  open,
  running,
  users,
  currentUserId,
}: {
  opportunityId: number;
  rfp: boolean;
  /** Open means not Won, not Lost and not archived. */
  open: boolean;
  /** An RFP response runs on this opportunity. */
  running: boolean;
  users: { id: number; name: string }[];
  currentUserId: number;
}) {
  const t = text.rfp;
  const router = useRouter();
  const [dialog, setDialog] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const locked = rfp && running;
  const disabled = pending || locked || (!rfp && !open);
  const hint = locked ? t.flagLocked : !rfp && !open ? t.flagClosed : t.flagHint;

  function change(checked: boolean) {
    setError(null);
    if (checked) {
      setDialog(true);
      return;
    }
    startTransition(async () => {
      const result = await clearRfpFlagAction(opportunityId);
      if (result.status === "error") setError(result.message ?? text.errors.saveFailed);
      else router.refresh();
    });
  }

  return (
    <div className="space-y-1">
      <div className="flex items-center gap-2">
        <Checkbox id="rfp-flag" checked={rfp} disabled={disabled} onCheckedChange={(checked) => change(checked === true)} aria-describedby="rfp-flag-hint" />
        <Label htmlFor="rfp-flag" className="font-normal">
          {t.flag}
        </Label>
      </div>
      <p id="rfp-flag-hint" className="text-xs text-muted-foreground">
        {hint}
      </p>
      {error && (
        <p role="alert" className="text-xs text-destructive">
          {error}
        </p>
      )}
      {dialog && (
        <RfpStartDialog
          users={users}
          currentUserId={currentUserId}
          onClose={() => setDialog(false)}
          save={(details) => startRfpResponseAction(opportunityId, details)}
        />
      )}
    </div>
  );
}
