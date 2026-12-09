"use client";

import { useRouter } from "next/navigation";
import { useRef, useState, useTransition } from "react";
import { createProjectAction } from "@/app/projects/actions";
import { describeCreateError, focusFirstInvalid } from "@/components/records/describe-error";
import { SelectField, TextField } from "@/components/records/fields";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { PROJECT_KINDS, type ProjectKind } from "@/lib/domain/projects";
import { text } from "@/lib/text";

interface Props {
  users: { id: number; name: string }[];
  currentUserId: number;
  companies: { id: number; name: string; website: string | null }[];
}

/** The New project button and its form: an internal project, or an external one for a company with no opportunity (spec/11 rules 3 and 4). */
export function NewProjectDialog({ users, currentUserId, companies }: Props) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button onClick={() => setOpen(true)}>{text.project.create.button}</Button>
      {open && <ProjectForm users={users} currentUserId={currentUserId} companies={companies} onClose={() => setOpen(false)} />}
    </>
  );
}

function ProjectForm({ users, currentUserId, companies, onClose }: Props & { onClose: () => void }) {
  const router = useRouter();
  const t = text.project.create;
  const [values, setValues] = useState({ kind: "internal", name: "", company: "", lead: String(currentUserId), start: "", end: "" });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [general, setGeneral] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const formRef = useRef<HTMLFormElement>(null);
  const set = (key: keyof typeof values) => (value: string) => setValues((v) => ({ ...v, [key]: value }));
  const external = values.kind === "external";

  function submit(event: React.FormEvent) {
    event.preventDefault();
    setErrors({});
    setGeneral(null);
    startTransition(async () => {
      const result = await createProjectAction({
        kind: values.kind,
        name: values.name,
        companyId: external && values.company ? Number(values.company) : null,
        leadId: Number(values.lead),
        startDate: values.start,
        endDate: values.end,
      });
      if (result.status === "ok") {
        onClose();
        router.push(`/projects/${result.id}`);
        return;
      }
      const described = describeCreateError(result);
      setErrors(described.byField);
      setGeneral(described.general);
      focusFirstInvalid(formRef.current);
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
          <SelectField
            id="new-project-kind"
            label={t.kind}
            value={values.kind}
            options={PROJECT_KINDS.map((k: ProjectKind) => ({ value: k, label: text.project.kind[k] }))}
            onChange={set("kind")}
            error={errors.kind}
          />
          <TextField id="new-project-name" label={t.name} value={values.name} onChange={set("name")} error={errors.name} required />
          {external && (
            <SelectField
              id="new-project-company"
              label={t.company}
              value={values.company || null}
              options={companies.map((c) => ({ value: String(c.id), label: c.name, website: c.website }))}
              onChange={set("company")}
              error={errors.company_id}
              placeholder={t.choose}
            />
          )}
          <SelectField
            id="new-project-lead"
            label={t.lead}
            value={values.lead}
            options={users.map((u) => ({ value: String(u.id), label: u.name }))}
            onChange={set("lead")}
            error={errors.lead_id}
          />
          <div className="grid gap-4 sm:grid-cols-2">
            <TextField id="new-project-start" label={t.start} type="date" value={values.start} onChange={set("start")} error={errors.start_date} required />
            <TextField id="new-project-end" label={t.end} type="date" value={values.end} onChange={set("end")} error={errors.end_date} required />
          </div>
          {general && (
            <p role="alert" className="text-sm text-destructive">
              {general}
            </p>
          )}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose} disabled={pending}>
              {text.project.cancel}
            </Button>
            <Button type="submit" disabled={pending}>
              {pending ? text.project.saving : t.submit}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
