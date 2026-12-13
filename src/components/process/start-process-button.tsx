"use client";

import { useState, useTransition } from "react";
import { startProcessAction } from "@/app/processes/actions";
import { startRfpResponseAction } from "@/app/rfp/actions";
import { RfpStartDialog } from "@/components/rfp/rfp-start-dialog";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { needsReviewer, startsWithDetails, type ProcessType } from "@/lib/domain/processes";
import { text } from "@/lib/text";

/**
 * Start process (spec/10 rule 4): offers the manual types that can start now. A type with an independent review
 * asks who does it, someone other than the user starting the process, who becomes its owner.
 */
export function StartProcessButton({
  opportunityId,
  types,
  users,
  currentUserId,
}: {
  opportunityId: number;
  types: ProcessType[];
  users: { id: number; name: string }[];
  currentUserId: number;
}) {
  const t = text.process.card.start;
  const [open, setOpen] = useState(false);
  const [type, setType] = useState<ProcessType>(types[0]);
  const [reviewer, setReviewer] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const reviewers = users.filter((u) => u.id !== currentUserId);
  // A type with details has its own form; its reviewers are part of it.
  const askDetails = startsWithDetails(type);
  const askReviewer = needsReviewer(type) && !askDetails;
  const [details, setDetails] = useState(false);

  // The page stays mounted after a start, so the fields start fresh each time the dialog opens.
  function openDialog() {
    setType(types[0]);
    setReviewer("");
    setError(null);
    setOpen(true);
  }

  function submit(event: React.FormEvent) {
    event.preventDefault();
    setError(null);
    if (askDetails) {
      setOpen(false);
      setDetails(true);
      return;
    }
    startTransition(async () => {
      const result = await startProcessAction(opportunityId, type, askReviewer ? Number(reviewer) : null);
      if (result.status === "ok") setOpen(false);
      else setError(result.status === "error" ? (result.message ?? text.errors.saveFailed) : text.errors.saveFailed);
    });
  }

  const typeItems = Object.fromEntries(types.map((x) => [x, text.process.type[x]]));
  const reviewerItems = Object.fromEntries(reviewers.map((u) => [String(u.id), u.name]));

  return (
    <>
      <Button variant="outline" size="sm" onClick={openDialog}>
        {text.process.card.startProcess}
      </Button>
      <Dialog open={open} onOpenChange={(next) => !pending && setOpen(next)}>
        <DialogContent>
          <form onSubmit={submit} className="space-y-4">
            <DialogHeader>
              <DialogTitle>{t.title}</DialogTitle>
              <DialogDescription>{t.description}</DialogDescription>
            </DialogHeader>
            <div className="space-y-1.5">
              <Label>{t.type}</Label>
              <Select value={type} items={typeItems} onValueChange={(v) => v && setType(v as ProcessType)}>
                <SelectTrigger aria-label={t.type} className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {types.map((x) => (
                    <SelectItem key={x} value={x}>
                      {text.process.type[x]}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            {askReviewer && (
              <div className="space-y-1.5">
                <Label>{t.reviewer}</Label>
                <Select value={reviewer} items={reviewerItems} onValueChange={(v) => v && setReviewer(v)}>
                  <SelectTrigger aria-label={t.reviewer} className="w-full">
                    <SelectValue placeholder={t.choose} />
                  </SelectTrigger>
                  <SelectContent>
                    {reviewers.map((u) => (
                      <SelectItem key={u.id} value={String(u.id)}>
                        {u.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <p className="text-sm text-muted-foreground">{t.reviewerHint}</p>
              </div>
            )}
            {error && (
              <p role="alert" className="text-sm text-destructive">
                {error}
              </p>
            )}
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setOpen(false)} disabled={pending}>
                {text.process.cancel}
              </Button>
              <Button type="submit" disabled={pending || (askReviewer && reviewer === "")}>
                {pending ? text.process.saving : askDetails ? text.rfp.details.continue : t.confirm}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
      {details && (
        <RfpStartDialog users={users} currentUserId={currentUserId} onClose={() => setDetails(false)} save={(d) => startRfpResponseAction(opportunityId, d)} />
      )}
    </>
  );
}
