"use client";

import { useRef, useState, useTransition } from "react";
import { removeEmployeePictureAction, uploadEmployeePictureAction } from "@/app/employees/picture-actions";
import { Button } from "@/components/ui/button";
import { MAX_PICTURE_BYTES } from "@/lib/domain/pictures";
import { text } from "@/lib/text";
import { EmployeeAvatar } from "./employee-avatar";

/**
 * The picture of an employee on the employee page, with Upload, Replace and Remove (spec/14 rule 1 and Views).
 * Choosing a file saves it at once. A refused file shows its message next to the buttons and changes nothing.
 */
export function PictureControls({ employee }: { employee: { id: number; name: string; pictureKey: string | null } }) {
  const t = text.employeePage.picture;
  const input = useRef<HTMLInputElement>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function choose(file: File | undefined) {
    if (!file) return;
    setError(null);
    // The server checks again, this only saves sending a file that is certainly too large.
    if (file.size > MAX_PICTURE_BYTES) {
      setError(t.errors.too_large);
      return;
    }
    const data = new FormData();
    data.set("picture", file);
    startTransition(async () => {
      const result = await uploadEmployeePictureAction(employee.id, data);
      if (result.status !== "ok") setError(result.status === "error" ? (result.message ?? text.errors.saveFailed) : text.errors.saveFailed);
    });
  }

  function remove() {
    setError(null);
    startTransition(async () => {
      const result = await removeEmployeePictureAction(employee.id);
      if (result.status !== "ok") setError(result.status === "error" ? (result.message ?? text.errors.saveFailed) : text.errors.saveFailed);
    });
  }

  return (
    <div className="flex flex-wrap items-center gap-4">
      <EmployeeAvatar id={employee.id} name={employee.name} pictureKey={employee.pictureKey} size="xl" />
      <div className="space-y-2">
        <div className="flex flex-wrap items-center gap-2">
          <input
            ref={input}
            type="file"
            name="picture"
            accept="image/jpeg,image/png,image/webp"
            aria-label={t.choose}
            tabIndex={-1}
            className="sr-only"
            onChange={(e) => {
              choose(e.target.files?.[0]);
              e.target.value = "";
            }}
          />
          <Button type="button" size="sm" variant="outline" disabled={pending} onClick={() => input.current?.click()}>
            {pending ? t.uploading : employee.pictureKey ? t.replace : t.upload}
          </Button>
          {employee.pictureKey && (
            <Button type="button" size="sm" variant="outline" disabled={pending} onClick={remove}>
              {t.remove}
            </Button>
          )}
        </div>
        <p className="text-xs text-muted-foreground">{t.hint}</p>
        {error && (
          <p role="alert" className="text-xs text-destructive">
            {error}
          </p>
        )}
      </div>
    </div>
  );
}
