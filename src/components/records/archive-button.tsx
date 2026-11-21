"use client";

import { useState, useTransition } from "react";
import { setArchived } from "@/app/archive-actions";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { text } from "@/lib/text";

interface Props {
  record: "company" | "contact" | "opportunity";
  id: number;
  archived: boolean;
}

/** Archive or Restore for a record page (spec/04, Archiving). Archiving asks first, restoring does not. */
export function ArchiveButton({ record, id, archived }: Props) {
  const t = text.archive;
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function run(next: boolean) {
    setError(null);
    startTransition(async () => {
      const result = await setArchived(record, id, next);
      if (result.status === "ok") setOpen(false);
      else setError(result.status === "error" ? (result.message ?? text.errors.saveFailed) : text.errors.saveFailed);
    });
  }

  return (
    <div className="ml-auto flex flex-col items-end gap-1">
      {archived ? (
        <Button variant="outline" onClick={() => run(false)} disabled={pending}>
          {pending ? t.restoring : t.restore}
        </Button>
      ) : (
        <Button
          variant="outline"
          onClick={() => {
            setError(null);
            setOpen(true);
          }}
        >
          {t.archive}
        </Button>
      )}
      {archived && error && (
        <p role="alert" className="max-w-sm break-words text-right text-sm text-destructive">
          {error}
        </p>
      )}

      {open && (
        <Dialog open onOpenChange={(next) => !next && !pending && setOpen(false)}>
          <DialogContent className="overscroll-contain">
            <DialogHeader>
              <DialogTitle>{t.confirmTitle[record]}</DialogTitle>
              <DialogDescription>{t.confirmBody[record]}</DialogDescription>
            </DialogHeader>
            {error && (
              <p role="alert" className="break-words text-sm text-destructive">
                {error}
              </p>
            )}
            <DialogFooter>
              <Button variant="outline" onClick={() => setOpen(false)} disabled={pending}>
                {t.cancel}
              </Button>
              <Button onClick={() => run(true)} disabled={pending}>
                {pending ? t.archiving : t.archive}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      )}
    </div>
  );
}
