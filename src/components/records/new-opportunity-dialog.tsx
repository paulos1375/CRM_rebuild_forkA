"use client";

import { useRouter } from "next/navigation";
import { useRef, useState, useTransition } from "react";
import { createOpportunity } from "@/app/opportunities/actions";
import { describeCreateError, focusFirstInvalid } from "@/components/records/describe-error";
import { Button } from "@/components/ui/button";
import { RfpDetailsFields, emptyRfpValues, rfpPayload } from "@/components/rfp/rfp-details-fields";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { PRIORITIES } from "@/lib/domain/types";
import { text } from "@/lib/text";
import { CompanyMatches } from "./company-matches";
import { SelectField, TextField } from "./fields";

interface Props {
  users: { id: number; name: string }[];
  currentUserId: number;
  companies: { id: number; name: string; website?: string | null }[];
  /** Set on a company page: the opportunity is created for that company. */
  fixedCompany?: { id: number; name: string };
  variant?: "button" | "link";
}

/** Chosen in the company select to create a company by name instead. */
const NEW_COMPANY = "__new__";

/** The Add opportunity button and its form (spec/03, Creating records). */
export function NewOpportunityDialog({ variant = "button", ...props }: Props) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button variant={variant === "button" ? "default" : "outline"} onClick={() => setOpen(true)}>
        {text.create.opportunity.button}
      </Button>
      {open && <OpportunityForm {...props} onClose={() => setOpen(false)} />}
    </>
  );
}

function OpportunityForm({ users, currentUserId, companies, fixedCompany, onClose }: Omit<Props, "variant"> & { onClose: () => void }) {
  const router = useRouter();
  const t = text.create.opportunity;
  const [values, setValues] = useState({
    name: "",
    company: fixedCompany ? String(fixedCompany.id) : "",
    new_company_name: "",
    owner_id: String(currentUserId),
    priority: "medium",
  });
  const [rfp, setRfp] = useState(false);
  const [rfpValues, setRfpValues] = useState(emptyRfpValues);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [general, setGeneral] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const formRef = useRef<HTMLFormElement>(null);
  const set = (key: keyof typeof values) => (value: string) => setValues((v) => ({ ...v, [key]: value }));
  const creatingCompany = values.company === NEW_COMPANY;

  function submit(event: React.FormEvent) {
    event.preventDefault();
    setErrors({});
    setGeneral(null);
    startTransition(async () => {
      const result = await createOpportunity({
        name: values.name,
        ...(creatingCompany
          ? { new_company_name: values.new_company_name }
          : values.company === ""
            ? {}
            : { company_id: Number(values.company) }),
        owner_id: Number(values.owner_id),
        priority: values.priority,
        ...(rfp ? { rfp: true, rfp_details: rfpPayload(rfpValues) } : {}),
      });
      if (result.status === "ok") {
        onClose();
        router.push(`/opportunities/${result.id}`);
        return;
      }
      const described = describeCreateError(result);
      setErrors(described.byField);
      setGeneral(described.general);
      focusFirstInvalid(formRef.current);
    });
  }

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto overscroll-contain">
        <form ref={formRef} onSubmit={submit} className="space-y-4" noValidate>
          <DialogHeader>
            <DialogTitle>{t.title}</DialogTitle>
            <DialogDescription>{t.description}</DialogDescription>
          </DialogHeader>

          <TextField id="new-opportunity-name" label={t.name} value={values.name} onChange={set("name")} error={errors.name} required autoFocus />

          {fixedCompany ? (
            <p className="text-sm text-muted-foreground">{t.fixedCompany(fixedCompany.name)}</p>
          ) : (
            <>
              <SelectField
                id="new-opportunity-company"
                label={t.company}
                value={values.company === "" ? null : values.company}
                options={[
                  ...companies.map((c) => ({ value: String(c.id), label: c.name, website: c.website ?? null })),
                  { value: NEW_COMPANY, label: t.newCompanyOption },
                ]}
                onChange={set("company")}
                error={creatingCompany ? undefined : errors.company_id}
              />
              {creatingCompany && (
                <TextField
                  id="new-opportunity-new-company"
                  label={t.newCompanyName}
                  value={values.new_company_name}
                  onChange={set("new_company_name")}
                  error={errors.company_id}
                  required
                  autoFocus
                >
                  <p className="text-xs text-muted-foreground">{t.newCompanyHint}</p>
                  <CompanyMatches name={values.new_company_name} />
                </TextField>
              )}
            </>
          )}

          <div className="grid gap-4 sm:grid-cols-2">
            <SelectField
              id="new-opportunity-owner"
              label={text.opportunity.fields.owner}
              value={values.owner_id}
              options={users.map((u) => ({ value: String(u.id), label: u.name }))}
              onChange={set("owner_id")}
              error={errors.owner_id}
            />
            <SelectField
              id="new-opportunity-priority"
              label={text.opportunity.fields.priority}
              value={values.priority}
              options={PRIORITIES.map((p) => ({ value: p, label: text.priority[p] }))}
              onChange={set("priority")}
              error={errors.priority}
            />
          </div>

          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <Checkbox id="new-opportunity-rfp" checked={rfp} onCheckedChange={(checked) => setRfp(checked === true)} aria-describedby="new-opportunity-rfp-hint" />
              <Label htmlFor="new-opportunity-rfp" className="font-normal">
                {text.rfp.flag}
              </Label>
            </div>
            <p id="new-opportunity-rfp-hint" className="text-xs text-muted-foreground">
              {text.rfp.flagHint}
            </p>
          </div>
          {rfp && (
            <fieldset className="space-y-4 rounded-lg border p-3">
              <legend className="px-1 text-sm font-medium">{text.rfp.details.title}</legend>
              <RfpDetailsFields idPrefix="new-opportunity-rfp-details" values={rfpValues} onChange={setRfpValues} errors={errors} users={users} currentUserId={Number(values.owner_id)} />
            </fieldset>
          )}

          {general && (
            <p role="alert" className="text-sm text-destructive">
              {general}
            </p>
          )}

          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose} disabled={pending}>
              {text.create.cancel}
            </Button>
            <Button type="submit" disabled={pending}>
              {pending ? text.create.creating : t.submit}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
