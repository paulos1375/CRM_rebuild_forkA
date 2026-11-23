"use client";

import { TriangleAlert } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState, useTransition } from "react";
import { createContact, findContactMatches } from "@/app/contacts/actions";
import { describeCreateError, focusFirstInvalid } from "@/components/records/describe-error";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { statusStyles } from "@/lib/status-styles";
import { text } from "@/lib/text";
import { SelectField, TextField } from "./fields";
import { useMatches } from "./use-matches";

interface Props {
  users: { id: number; name: string }[];
  currentUserId: number;
  /** Companies the contact can belong to. */
  companies: { id: number; name: string; website?: string | null }[];
  /** Set on a company page: the contact is created for that company and the page stays. */
  fixedCompany?: { id: number; name: string };
  variant?: "button" | "link";
}

const NO_MATCHES: { id: number; name: string }[] = [];

/** The Add contact button and its form (spec/03, Creating records). */
export function NewContactDialog({ variant = "button", ...props }: Props) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button variant={variant === "button" ? "default" : "outline"} onClick={() => setOpen(true)}>
        {text.create.contact.button}
      </Button>
      {open && <ContactForm {...props} onClose={() => setOpen(false)} />}
    </>
  );
}

function ContactForm({ users, currentUserId, companies, fixedCompany, onClose }: Omit<Props, "variant"> & { onClose: () => void }) {
  const router = useRouter();
  const t = text.create.contact;
  const [values, setValues] = useState({
    first_name: "",
    last_name: "",
    email: "",
    phone: "",
    job_title: "",
    company_id: fixedCompany ? String(fixedCompany.id) : "none",
    owner_id: String(currentUserId),
  });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [general, setGeneral] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const formRef = useRef<HTMLFormElement>(null);
  const set = (key: keyof typeof values) => (value: string) => setValues((v) => ({ ...v, [key]: value }));
  const sameEmail = useMatches(values.email, findContactMatches, NO_MATCHES);

  function submit(event: React.FormEvent) {
    event.preventDefault();
    setErrors({});
    setGeneral(null);
    startTransition(async () => {
      const result = await createContact({
        first_name: values.first_name,
        last_name: values.last_name,
        email: values.email,
        phone: values.phone,
        job_title: values.job_title,
        company_id: values.company_id === "none" ? null : Number(values.company_id),
        owner_id: Number(values.owner_id),
      });
      if (result.status === "ok") {
        onClose();
        // On a company page the new contact shows up in that page's list. Elsewhere, open it.
        if (!fixedCompany) router.push(`/contacts/${result.id}`);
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

          <div className="grid gap-4 sm:grid-cols-2">
            <TextField id="new-contact-first" label={text.contactPage.fields.first_name} value={values.first_name} onChange={set("first_name")} error={errors.first_name} required autoFocus />
            <TextField id="new-contact-last" label={text.contactPage.fields.last_name} value={values.last_name} onChange={set("last_name")} error={errors.last_name} required />
          </div>

          <TextField id="new-contact-email" label={text.contactPage.fields.email} value={values.email} onChange={set("email")} error={errors.email} type="email">
            {sameEmail.length > 0 && (
              <p className={`flex items-start gap-1.5 break-words text-xs ${statusStyles.noNextAction}`} aria-live="polite">
                <TriangleAlert aria-hidden className="mt-0.5 size-3.5 shrink-0" />
                <span>
                  {t.sameEmail(sameEmail[0].name)}{" "}
                  <Link href={`/contacts/${sameEmail[0].id}`} target="_blank" rel="noopener noreferrer" className="underline">
                    {text.create.openExisting}
                  </Link>
                </span>
              </p>
            )}
          </TextField>

          <div className="grid gap-4 sm:grid-cols-2">
            <TextField id="new-contact-phone" label={text.contactPage.fields.phone} value={values.phone} onChange={set("phone")} error={errors.phone} type="tel" />
            <TextField id="new-contact-job" label={text.contactPage.fields.job_title} value={values.job_title} onChange={set("job_title")} error={errors.job_title} />
            {fixedCompany ? (
              <p className="text-sm text-muted-foreground sm:col-span-2">{t.fixedCompany(fixedCompany.name)}</p>
            ) : (
              <SelectField
                id="new-contact-company"
                label={t.company}
                value={values.company_id}
                options={[
                  { value: "none", label: t.noCompany },
                  ...companies.map((c) => ({ value: String(c.id), label: c.name, website: c.website ?? null })),
                ]}
                onChange={set("company_id")}
                error={errors.company_id}
              />
            )}
            <SelectField
              id="new-contact-owner"
              label={text.contactPage.fields.owner}
              value={values.owner_id}
              options={users.map((u) => ({ value: String(u.id), label: u.name }))}
              onChange={set("owner_id")}
              error={errors.owner_id}
            />
          </div>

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
