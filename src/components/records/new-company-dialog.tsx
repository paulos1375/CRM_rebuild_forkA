"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import { createCompany } from "@/app/companies/actions";
import { aktaEnabledAction } from "@/app/companies/akta-actions";
import { describeCreateError, focusFirstInvalid } from "@/components/records/describe-error";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { COMPANY_SIZES, RELATIONSHIPS } from "@/lib/domain/types";
import { text } from "@/lib/text";
import { CompanyMatches } from "./company-matches";
import { SelectField, TextField } from "./fields";
import { INDUSTRY_LIST_ID, IndustryOptions } from "./industry-options";

interface Props {
  users: { id: number; name: string }[];
  currentUserId: number;
  /** "button" is the Add button of a list. "link" is the inline action of an empty state. */
  variant?: "button" | "link";
}

/** The Add company button and its form (spec/03, Creating records). */
export function NewCompanyDialog({ users, currentUserId, variant = "button" }: Props) {
  const [open, setOpen] = useState(false);
  const t = text.create;
  return (
    <>
      {variant === "button" ? (
        <Button onClick={() => setOpen(true)}>{t.company.button}</Button>
      ) : (
        <Button variant="outline" onClick={() => setOpen(true)}>
          {t.company.button}
        </Button>
      )}
      {open && <CompanyForm users={users} currentUserId={currentUserId} onClose={() => setOpen(false)} />}
    </>
  );
}

function CompanyForm({ users, currentUserId, onClose }: Omit<Props, "variant"> & { onClose: () => void }) {
  const router = useRouter();
  const t = text.create;
  const [values, setValues] = useState({
    name: "",
    relationship: "prospect",
    owner_id: String(currentUserId),
    website: "",
    industry: "",
    size: "none",
    country: "",
    city: "",
  });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [general, setGeneral] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const formRef = useRef<HTMLFormElement>(null);
  // The second button only exists when the server has an akta.pro key (spec/13 rule 10).
  const [aktaOn, setAktaOn] = useState(false);
  useEffect(() => {
    let live = true;
    aktaEnabledAction()
      .then((on) => live && setAktaOn(on))
      .catch(() => {});
    return () => {
      live = false;
    };
  }, []);
  const set = (key: keyof typeof values) => (value: string) => setValues((v) => ({ ...v, [key]: value }));

  function submit(event: React.FormEvent, withProfile = false) {
    event.preventDefault();
    setErrors({});
    setGeneral(null);
    startTransition(async () => {
      const result = await createCompany({
        name: values.name,
        relationship: values.relationship,
        owner_id: Number(values.owner_id),
        website: values.website,
        industry: values.industry,
        size: values.size === "none" ? null : values.size,
        country: values.country,
        city: values.city,
      });
      if (result.status === "ok") {
        onClose();
        // Create and get AKTA profile saves the company first, then opens the AKTA dialog on its page (spec/13 rule 2).
        router.push(withProfile ? `/companies/${result.id}?akta=1` : `/companies/${result.id}`);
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
      <DialogContent className="max-h-[90dvh] overflow-y-auto overscroll-contain sm:max-w-lg">
        <form ref={formRef} onSubmit={submit} className="space-y-4" noValidate>
          <DialogHeader>
            <DialogTitle>{t.company.title}</DialogTitle>
            <DialogDescription>{t.company.description}</DialogDescription>
          </DialogHeader>

          <TextField id="new-company-name" label={t.company.name} value={values.name} onChange={set("name")} error={errors.name} required autoFocus>
            <CompanyMatches name={values.name} />
          </TextField>

          <div className="grid gap-4 sm:grid-cols-2">
            <SelectField
              id="new-company-relationship"
              label={text.companyPage.fields.relationship}
              value={values.relationship}
              options={RELATIONSHIPS.map((r) => ({ value: r, label: text.relationship[r] }))}
              onChange={set("relationship")}
              error={errors.relationship}
            />
            <SelectField
              id="new-company-owner"
              label={text.companyPage.fields.owner}
              value={values.owner_id}
              options={users.map((u) => ({ value: String(u.id), label: u.name }))}
              onChange={set("owner_id")}
              error={errors.owner_id}
            />
            <TextField id="new-company-website" label={text.companyPage.fields.website} value={values.website} onChange={set("website")} error={errors.website} type="url" />
            <TextField id="new-company-industry" label={text.companyPage.fields.industry} value={values.industry} onChange={set("industry")} error={errors.industry} list={INDUSTRY_LIST_ID}>
              <IndustryOptions />
            </TextField>
            <SelectField
              id="new-company-size"
              label={text.companyPage.fields.size}
              value={values.size}
              options={[
                { value: "none", label: t.company.noneOption },
                ...COMPANY_SIZES.map((s) => ({ value: s, label: text.companySize[s] })),
              ]}
              onChange={set("size")}
              error={errors.size}
            />
            <TextField id="new-company-country" label={text.companyPage.fields.country} value={values.country} onChange={set("country")} error={errors.country} />
            <TextField id="new-company-city" label={text.companyPage.fields.city} value={values.city} onChange={set("city")} error={errors.city} />
          </div>

          {general && (
            <p role="alert" className="text-sm text-destructive">
              {general}
            </p>
          )}

          {/* Three buttons with the AKTA one do not fit in one row on a small window, so they wrap instead of running out of the dialog. */}
          <DialogFooter className="sm:flex-wrap">
            <Button type="button" variant="outline" onClick={onClose} disabled={pending}>
              {t.cancel}
            </Button>
            {aktaOn && (
              <Button type="button" variant="outline" disabled={pending} onClick={(e) => submit(e, true)}>
                {text.akta.createAndGet}
              </Button>
            )}
            <Button type="submit" disabled={pending}>
              {pending ? t.creating : t.company.submit}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
