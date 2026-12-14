"use client";

import { useRouter } from "next/navigation";
import { useRef, useState, useTransition } from "react";
import { changeKeyDatesAction } from "@/app/rfp/actions";
import { describeCreateError, focusFirstInvalid } from "@/components/records/describe-error";
import { TextField } from "@/components/records/fields";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import type { KeyDates } from "@/lib/domain/processes";
import { text } from "@/lib/text";

/** Change dates on the process page of an RFP response (RFP spec rule 10). The question round itself cannot change. */
export function ChangeKeyDates({ processId, keyDates }: { processId: number; keyDates: KeyDates }) {
  const t = text.rfp.keyDates;
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [values, setValues] = useState({ question: "", submission: "", presentation: "" });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [general, setGeneral] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const formRef = useRef<HTMLFormElement>(null);

  // The dialog opens with the dates as they are now.
  function openDialog() {
    setValues({ question: keyDates.questionDeadline ?? "", submission: keyDates.submissionDeadline, presentation: keyDates.presentationDate ?? "" });
    setErrors({});
    setGeneral(null);
    setOpen(true);
  }

  function submit(event: React.FormEvent) {
    event.preventDefault();
    setErrors({});
    setGeneral(null);
    startTransition(async () => {
      const result = await changeKeyDatesAction(processId, {
        submission_deadline: values.submission,
        question_deadline: keyDates.questionRound ? values.question : null,
        presentation_date: values.presentation === "" ? null : values.presentation,
      });
      if (result.status === "ok") {
        setOpen(false);
        router.refresh();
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
    <>
      <Button variant="outline" size="sm" onClick={openDialog}>
        {t.change}
      </Button>
      <Dialog open={open} onOpenChange={(next) => !pending && setOpen(next)}>
        <DialogContent className="max-h-[90dvh] overflow-y-auto overscroll-contain">
          <form ref={formRef} onSubmit={submit} className="space-y-4" noValidate>
            <DialogHeader>
              <DialogTitle>{t.changeTitle}</DialogTitle>
              <DialogDescription>{t.changeDescription}</DialogDescription>
            </DialogHeader>
            {keyDates.questionRound && (
              <TextField id="keydates-question" label={t.questionDeadline} type="date" value={values.question} onChange={(v) => setValues((x) => ({ ...x, question: v }))} error={errors.question_deadline} required />
            )}
            <TextField id="keydates-submission" label={t.submissionDeadline} type="date" value={values.submission} onChange={(v) => setValues((x) => ({ ...x, submission: v }))} error={errors.submission_deadline} required />
            <TextField id="keydates-presentation" label={t.presentationDate} type="date" value={values.presentation} onChange={(v) => setValues((x) => ({ ...x, presentation: v }))} error={errors.presentation_date}>
              {keyDates.presentationDate && <p className="text-xs text-muted-foreground">{t.presentationLocked}</p>}
            </TextField>
            {general && (
              <p role="alert" className="text-sm text-destructive">
                {general}
              </p>
            )}
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setOpen(false)} disabled={pending}>
                {text.process.cancel}
              </Button>
              <Button type="submit" disabled={pending}>
                {pending ? text.process.saving : t.save}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}
