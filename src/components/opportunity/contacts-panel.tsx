"use client";

import Link from "next/link";
import { useRef, useState, useTransition } from "react";
import { changeContactRole, createAndLinkContact, linkContact, unlinkContact } from "@/app/opportunities/[id]/contact-actions";
import { focusFirstInvalid } from "@/components/records/describe-error";
import { TextField } from "@/components/records/fields";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { contactIsElsewhere } from "@/lib/domain/relations";
import { CONTACT_ROLES, type ContactRole } from "@/lib/domain/types";
import type { LinkedContact } from "@/lib/data/opportunity-detail";
import { text } from "@/lib/text";
import { describeResult } from "./action-helpers";
import { ConfirmDialog } from "./confirm-dialog";

interface Props {
  opportunityId: number;
  companyId: number;
  contacts: LinkedContact[];
  eligible: { id: number; name: string }[];
}

export function ContactsPanel({ opportunityId, companyId, contacts, eligible }: Props) {
  const t = text.opportunity;
  const [linking, setLinking] = useState(false);
  const [unlinkTarget, setUnlinkTarget] = useState<LinkedContact | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function changeRole(linkId: number, role: ContactRole) {
    setError(null);
    startTransition(async () => {
      const result = await changeContactRole(linkId, role);
      if (result.status !== "ok") setError(describeResult(result).general);
    });
  }

  return (
    <div className="space-y-3">
      {contacts.length === 0 ? (
        <p className="text-sm text-muted-foreground">{t.noContacts}</p>
      ) : (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>{t.contactColumns.name}</TableHead>
              <TableHead>{t.contactColumns.role}</TableHead>
              <TableHead>{t.contactColumns.company}</TableHead>
              <TableHead className="w-0">
                <span className="sr-only">{text.opportunity.contactsEditor.unlink}</span>
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {contacts.map((c) => {
              const elsewhere = contactIsElsewhere(c.company_id, companyId);
              return (
                <TableRow key={c.link_id}>
                  <TableCell className="font-medium">
                    <Link href={`/contacts/${c.contact_id}`} className="rounded-sm hover:underline focus-visible:outline-2 focus-visible:outline-ring">
                      {c.name}
                    </Link>
                    {c.archived && (
                      <Badge variant="outline" className="ml-2">
                        {t.archivedContact}
                      </Badge>
                    )}
                  </TableCell>
                  <TableCell>
                    <Select
                      value={c.role}
                      items={text.contactRole}
                      disabled={pending}
                      onValueChange={(v) => v && v !== c.role && changeRole(c.link_id, v as ContactRole)}
                    >
                      <SelectTrigger size="sm" aria-label={t.contactsEditor.roleFor(c.name)} className="min-w-36">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {CONTACT_ROLES.map((role) => (
                          <SelectItem key={role} value={role}>
                            {text.contactRole[role]}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </TableCell>
                  <TableCell>
                    {elsewhere ? (
                      <span className="text-muted-foreground">{c.company_name ? t.nowAt(c.company_name) : t.noCompany}</span>
                    ) : (
                      c.company_name
                    )}
                  </TableCell>
                  <TableCell>
                    <Button variant="ghost" size="sm" aria-label={t.contactsEditor.unlinkTitle(c.name)} onClick={() => setUnlinkTarget(c)}>
                      {t.contactsEditor.unlink}
                    </Button>
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      )}

      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}

      <Button size="sm" variant="outline" onClick={() => setLinking(true)}>
        {t.contactsEditor.link}
      </Button>

      {linking && <LinkDialog opportunityId={opportunityId} eligible={eligible} onClose={() => setLinking(false)} />}
      {unlinkTarget && (
        <UnlinkDialog contact={unlinkTarget} onClose={() => setUnlinkTarget(null)} />
      )}
    </div>
  );
}

function LinkDialog({
  opportunityId,
  eligible,
  onClose,
}: {
  opportunityId: number;
  eligible: { id: number; name: string }[];
  onClose: () => void;
}) {
  const t = text.opportunity.contactsEditor;
  const create = text.create.linkNewContact;
  const [creating, setCreating] = useState(eligible.length === 0);
  const [contactId, setContactId] = useState<string | null>(null);
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [role, setRole] = useState<ContactRole | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [pending, startTransition] = useTransition();
  const formRef = useRef<HTMLFormElement>(null);

  function submit(event: React.FormEvent) {
    event.preventDefault();
    setError(null);
    setFieldErrors({});
    if (role === null || (!creating && contactId === null)) {
      setError(text.errors.required);
      return;
    }
    startTransition(async () => {
      const result = creating
        ? await createAndLinkContact(opportunityId, { first_name: firstName, last_name: lastName }, role)
        : await linkContact(opportunityId, Number(contactId), role);
      if (result.status === "ok") return onClose();
      const described = describeResult(result);
      setFieldErrors(described.byField);
      setError(described.general);
      focusFirstInvalid(formRef.current);
    });
  }

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent>
        <form ref={formRef} onSubmit={submit} className="space-y-4" noValidate>
          <DialogHeader>
            <DialogTitle>{t.dialogTitle}</DialogTitle>
            <DialogDescription>{creating ? create.hint : t.dialogDescription}</DialogDescription>
          </DialogHeader>

          {creating ? (
            <div className="grid gap-4 sm:grid-cols-2">
              <TextField id="link-new-first" label={text.contactPage.fields.first_name} value={firstName} onChange={setFirstName} error={fieldErrors.first_name} required autoFocus />
              <TextField id="link-new-last" label={text.contactPage.fields.last_name} value={lastName} onChange={setLastName} error={fieldErrors.last_name} required />
            </div>
          ) : (
            <div className="space-y-1.5">
              <Label id="link-contact-label">{t.contact}</Label>
              <Select
                value={contactId}
                items={Object.fromEntries(eligible.map((c) => [String(c.id), c.name]))}
                onValueChange={(v) => setContactId(v)}
              >
                <SelectTrigger aria-labelledby="link-contact-label" className="w-full">
                  <SelectValue placeholder={text.opportunity.edit.choose} />
                </SelectTrigger>
                <SelectContent>
                  {eligible.map((c) => (
                    <SelectItem key={c.id} value={String(c.id)}>
                      {c.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          )}

          <div className="space-y-1.5">
            <Label id="link-role-label">{t.role}</Label>
            <Select value={role} items={text.contactRole} onValueChange={(v) => v && setRole(v as ContactRole)}>
              <SelectTrigger aria-labelledby="link-role-label" className="w-full">
                <SelectValue placeholder={text.opportunity.edit.choose} />
              </SelectTrigger>
              <SelectContent>
                {CONTACT_ROLES.map((r) => (
                  <SelectItem key={r} value={r}>
                    {text.contactRole[r]}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          {eligible.length === 0 && <p className="text-sm text-muted-foreground">{t.noEligible}</p>}

          {error && (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          )}

          <DialogFooter className="sm:justify-between">
            {eligible.length > 0 ? (
              <Button type="button" variant="ghost" onClick={() => setCreating((c) => !c)} disabled={pending}>
                {creating ? create.back : create.toggle}
              </Button>
            ) : (
              <span />
            )}
            <div className="flex flex-col-reverse gap-2 sm:flex-row">
              <Button type="button" variant="outline" onClick={onClose} disabled={pending}>
                {text.opportunity.edit.cancel}
              </Button>
              <Button type="submit" disabled={pending}>
                {pending ? text.opportunity.edit.saving : creating ? create.submit : t.link}
              </Button>
            </div>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function UnlinkDialog({ contact, onClose }: { contact: LinkedContact; onClose: () => void }) {
  const t = text.opportunity.contactsEditor;
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  return (
    <ConfirmDialog
      open
      onOpenChange={(open) => !open && onClose()}
      title={t.unlinkTitle(contact.name)}
      description={t.unlinkDescription}
      confirmLabel={t.unlink}
      pending={pending}
      error={error}
      onConfirm={() =>
        startTransition(async () => {
          const result = await unlinkContact(contact.link_id);
          if (result.status === "ok") return onClose();
          setError(describeResult(result).general ?? text.errors.saveFailed);
        })
      }
    />
  );
}
