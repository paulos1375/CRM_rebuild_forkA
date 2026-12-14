"use client";

import { useRef, useState, useTransition } from "react";
import { describeCreateError, focusFirstInvalid } from "@/components/records/describe-error";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import type { ActionResult } from "@/app/action-support";
import { text } from "@/lib/text";
import { emptyRfpValues, RfpDetailsFields, rfpPayload } from "./rfp-details-fields";

/**
 * The RFP details in a dialog (RFP spec rules 2, 3 and 5). `save` is the server action that checks them and starts the
 * process; the dialog shows what it refuses, field by field, and closes when it works.
 */
export function RfpStartDialog({
  users,
  currentUserId,
  onClose,
  save,
}: {
  users: { id: number; name: string }[];
  currentUserId: number;
  onClose: () => void;
  save: (details: Record<string, unknown>) => Promise<ActionResult>;
}) {
  const t = text.rfp.details;
  const [values, setValues] = useState(emptyRfpValues);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [general, setGeneral] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const formRef = useRef<HTMLFormElement>(null);

  function submit(event: React.FormEvent) {
    event.preventDefault();
    setErrors({});
    setGeneral(null);
    startTransition(async () => {
      const result = await save(rfpPayload(values));
      if (result.status === "ok") {
        onClose();
        return;
      }
      if (result.status === "error") {
        const described = describeCreateError({ status: "error", message: result.message, errors: result.errors });
        setErrors(described.byField);
        setGeneral(described.general);
        focusFirstInvalid(formRef.current);
      }
    });
  }

  return (
    <Dialog open onOpenChange={(next) => !next && !pending && onClose()}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto overscroll-contain">
        <form ref={formRef} onSubmit={submit} className="space-y-4" noValidate>
          <DialogHeader>
            <DialogTitle>{t.title}</DialogTitle>
            <DialogDescription>{t.description}</DialogDescription>
          </DialogHeader>
          <RfpDetailsFields idPrefix="rfp-start" values={values} onChange={setValues} errors={errors} users={users} currentUserId={currentUserId} />
          {general && (
            <p role="alert" className="text-sm text-destructive">
              {general}
            </p>
          )}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose} disabled={pending}>
              {text.process.cancel}
            </Button>
            <Button type="submit" disabled={pending}>
              {pending ? text.process.saving : t.start}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
