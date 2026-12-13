"use client";

import { SelectField, TextField } from "@/components/records/fields";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { text } from "@/lib/text";

/** What the user types in the RFP details. Dates are YYYY-MM-DD strings, people are user ids as strings. */
export interface RfpFormValues {
  submission_deadline: string;
  no_question_round: boolean;
  question_deadline: string;
  presentation_date: string;
  reviewer_id: string;
  approver_id: string;
}

export const emptyRfpValues: RfpFormValues = {
  submission_deadline: "",
  no_question_round: false,
  question_deadline: "",
  presentation_date: "",
  reviewer_id: "",
  approver_id: "",
};

/** The details as the server action reads them (src/lib/domain/rfp.ts, validateRfpDetails). */
export function rfpPayload(values: RfpFormValues): Record<string, unknown> {
  const id = (value: string) => (value === "" ? null : Number(value));
  return {
    submission_deadline: values.submission_deadline,
    no_question_round: values.no_question_round,
    question_deadline: values.no_question_round ? null : values.question_deadline,
    presentation_date: values.presentation_date === "" ? null : values.presentation_date,
    reviewer_id: id(values.reviewer_id),
    approver_id: id(values.approver_id),
  };
}

interface Props {
  idPrefix: string;
  values: RfpFormValues;
  onChange: (values: RfpFormValues) => void;
  errors: Record<string, string>;
  users: { id: number; name: string }[];
  currentUserId: number;
}

/** The RFP details of rule 3: the key dates and the two people who check the response. Used when an RFP response starts. */
export function RfpDetailsFields({ idPrefix, values, onChange, errors, users, currentUserId }: Props) {
  const t = text.rfp.details;
  const set = <K extends keyof RfpFormValues>(key: K) => (value: RfpFormValues[K]) => onChange({ ...values, [key]: value });
  const others = users.filter((u) => u.id !== currentUserId).map((u) => ({ value: String(u.id), label: u.name }));
  return (
    <div className="space-y-4">
      <TextField id={`${idPrefix}-submission`} label={t.submission} type="date" value={values.submission_deadline} onChange={set("submission_deadline")} error={errors.submission_deadline} required>
        <p className="text-xs text-muted-foreground">{t.submissionHint}</p>
      </TextField>
      <div className="flex items-center gap-2">
        <Checkbox id={`${idPrefix}-no-questions`} checked={values.no_question_round} onCheckedChange={(checked) => set("no_question_round")(checked === true)} />
        <Label htmlFor={`${idPrefix}-no-questions`} className="font-normal">
          {t.noQuestionRound}
        </Label>
      </div>
      {!values.no_question_round && (
        <TextField id={`${idPrefix}-question`} label={t.question} type="date" value={values.question_deadline} onChange={set("question_deadline")} error={errors.question_deadline} required />
      )}
      <TextField id={`${idPrefix}-presentation`} label={t.presentation} type="date" value={values.presentation_date} onChange={set("presentation_date")} error={errors.presentation_date}>
        <p className="text-xs text-muted-foreground">{t.presentationHint}</p>
      </TextField>
      <SelectField id={`${idPrefix}-reviewer`} label={t.reviewer} value={values.reviewer_id === "" ? null : values.reviewer_id} options={others} onChange={set("reviewer_id")} error={errors.reviewer_id} placeholder={t.choose} />
      <SelectField id={`${idPrefix}-approver`} label={t.approver} value={values.approver_id === "" ? null : values.approver_id} options={others} onChange={set("approver_id")} error={errors.approver_id} placeholder={t.choose} />
      <p className="text-xs text-muted-foreground">{t.peopleHint}</p>
    </div>
  );
}
