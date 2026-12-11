"use client";

import { useState, useTransition } from "react";
import { removeAktaProfileAction } from "@/app/companies/akta-actions";
import { ConfirmDialog } from "@/components/opportunity/confirm-dialog";
import { Button } from "@/components/ui/button";
import { text } from "@/lib/text";

/** Remove AKTA profile (spec/13 rule 16). It asks first and says what getting a profile again costs. */
export function AktaRemoveButton({ companyId }: { companyId: number }) {
  const t = text.akta.card;
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function remove() {
    setError(null);
    startTransition(async () => {
      const result = await removeAktaProfileAction(companyId);
      if (result.status === "ok") setOpen(false);
      else setError(result.message);
    });
  }

  return (
    <>
      <Button variant="outline" size="sm" onClick={() => setOpen(true)}>
        {t.remove}
      </Button>
      <ConfirmDialog open={open} onOpenChange={(next) => !pending && setOpen(next)} title={t.removeTitle} description={t.removeBody} confirmLabel={t.remove} pending={pending} error={error} onConfirm={remove} />
    </>
  );
}
