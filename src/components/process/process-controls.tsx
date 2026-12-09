"use client";

import { useState, useTransition } from "react";
import { cancelProcessAction, changeOwnerAction, completeStageAction } from "@/app/processes/actions";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { text } from "@/lib/text";
import { ReasonDialog } from "./reason-dialog";

/** Complete stage and Cancel process, for a running process. */
export function ProcessControls({ processId, openMandatory, lastStage }: { processId: number; openMandatory: number; lastStage: boolean }) {
  const p = text.process.page;
  const [cancelling, setCancelling] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const blocked = openMandatory > 0;

  function completeStage() {
    setError(null);
    startTransition(async () => {
      const result = await completeStageAction(processId);
      if (result.status === "error") setError(result.message ?? text.errors.saveFailed);
    });
  }

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-2">
        <Button onClick={completeStage} disabled={blocked || pending} aria-describedby={blocked ? "stage-blocked" : undefined}>
          {pending ? text.process.saving : lastStage ? p.completeStageLast : p.completeStage}
        </Button>
        <Button variant="outline" onClick={() => setCancelling(true)} disabled={pending}>
          {p.cancelProcess}
        </Button>
        {blocked && (
          <span id="stage-blocked" className="text-sm text-muted-foreground">
            {p.completeStageBlocked(openMandatory)}
          </span>
        )}
      </div>
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
      {cancelling && (
        <ReasonDialog
          title={p.cancelTitle}
          description={p.cancelBody}
          label={p.cancelReason}
          required
          destructive
          confirmLabel={p.cancelConfirm}
          onSubmit={(reason) => cancelProcessAction(processId, reason)}
          onClose={() => setCancelling(false)}
        />
      )}
    </div>
  );
}

/** Changes the owner of a running process. Open tasks keep their assignees. */
export function OwnerSelect({ processId, ownerId, users }: { processId: number; ownerId: number; users: { id: number; name: string }[] }) {
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const items = Object.fromEntries(users.map((u) => [String(u.id), u.name]));
  return (
    <span className="inline-flex flex-col">
      <Select
        value={String(ownerId)}
        items={items}
        disabled={pending}
        onValueChange={(v) =>
          v &&
          Number(v) !== ownerId &&
          startTransition(async () => {
            const result = await changeOwnerAction(processId, Number(v));
            setError(result.status === "error" ? (result.message ?? text.errors.saveFailed) : null);
          })
        }
      >
        <SelectTrigger size="sm" aria-label={text.process.page.changeOwner} className="min-w-36">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {users.map((u) => (
            <SelectItem key={u.id} value={String(u.id)}>
              {u.name}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      {error && (
        <span role="alert" className="text-xs text-destructive">
          {error}
        </span>
      )}
    </span>
  );
}
