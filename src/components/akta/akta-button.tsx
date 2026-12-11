"use client";

import { usePathname, useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { text } from "@/lib/text";
import { AktaDialog } from "./akta-dialog";

/**
 * The AKTA Profile button of the company page (spec/13 rule 2). `autoOpen` opens the dialog at once, for the company that
 * Create and get AKTA profile has just saved; closing it removes the address parameter, so a reload does not open it again.
 */
export function AktaButton({ companyId, companyName, autoOpen = false }: { companyId: number; companyName: string; autoOpen?: boolean }) {
  const [open, setOpen] = useState(autoOpen);
  const router = useRouter();
  const pathname = usePathname();
  return (
    <>
      <Button variant="outline" size="sm" onClick={() => setOpen(true)}>
        {text.akta.button}
      </Button>
      {open && (
        <AktaDialog
          companyId={companyId}
          companyName={companyName}
          onClose={() => {
            setOpen(false);
            if (autoOpen) router.replace(pathname);
          }}
        />
      )}
    </>
  );
}
