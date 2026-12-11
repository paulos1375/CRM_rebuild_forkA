"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import { updateCompanyField } from "@/app/companies/[id]/actions";
import { aktaFetchAction, aktaLookupAction, type LookupResult } from "@/app/companies/akta-actions";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { PROFILE_CREDITS, withinLimit, type AktaCandidate, type AktaUsage } from "@/lib/domain/akta";
import { formatDate } from "@/lib/format";
import { text } from "@/lib/text";

type State =
  | { step: "loading" }
  | { step: "failed"; message: string }
  | { step: "website"; usage: AktaUsage }
  | { step: "choose"; kind: "domain" | "name"; query: string; candidates: AktaCandidate[]; usage: AktaUsage }
  | { step: "fetching"; chosen: string; usage: AktaUsage; name: string };

const t = text.akta.dialog;

/**
 * The AKTA Profile dialog (spec/13 rules 3 and 4): it runs the free lookup when it opens, shows what akta.pro found,
 * and only after the user confirms the match does it send the request that costs credits.
 */
export function AktaDialog({ companyId, companyName, onClose }: { companyId: number; companyName: string; onClose: () => void }) {
  const router = useRouter();
  const [state, setState] = useState<State>({ step: "loading" });
  const [picked, setPicked] = useState<string | null>(null);
  const [website, setWebsite] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const started = useRef(false);

  function apply(result: LookupResult) {
    if (result.status === "error") return setState({ step: "failed", message: result.message });
    const usage = result.usage;
    setPicked(result.candidates.length === 1 ? result.candidates[0].uuid : null);
    setState(result.needsWebsite ? { step: "website", usage } : { step: "choose", kind: result.kind, query: result.query, candidates: result.candidates, usage });
  }

  function lookUp(byName: boolean) {
    setError(null);
    setState({ step: "loading" });
    startTransition(async () => apply(await aktaLookupAction(companyId, byName)));
  }

  // The lookup is free, so it runs as soon as the dialog opens.
  useEffect(() => {
    if (started.current) return;
    started.current = true;
    lookUp(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function saveWebsite(event: React.FormEvent) {
    event.preventDefault();
    setError(null);
    startTransition(async () => {
      const saved = await updateCompanyField(companyId, { website });
      if (saved.status !== "ok") {
        setError(saved.status === "error" ? (saved.message ?? text.errors.saveFailed) : text.errors.saveFailed);
        return;
      }
      setState({ step: "loading" });
      apply(await aktaLookupAction(companyId, false));
    });
  }

  function fetchProfile(chosen: string, usage: AktaUsage) {
    setError(null);
    setState({ step: "fetching", chosen, usage, name: companyName });
    startTransition(async () => {
      const result = await aktaFetchAction(companyId, chosen);
      if (result.status === "ok") {
        onClose();
        router.refresh();
        return;
      }
      setError(result.message);
      // Back to the lookup, so the user can try again or give up; nothing was stored.
      setState({ step: "loading" });
      apply(await aktaLookupAction(companyId, false));
    });
  }

  return (
    <Dialog open onOpenChange={(open) => !open && !pending && onClose()}>
      <DialogContent className="max-w-xl overscroll-contain">
        <DialogHeader>
          <DialogTitle className="break-words">{t.title(companyName)}</DialogTitle>
          <DialogDescription>{state.step === "loading" ? t.lookingUp : state.step === "fetching" ? t.fetching : ""}</DialogDescription>
        </DialogHeader>

        {error && (
          <p role="alert" className="rounded-md border border-destructive/40 bg-destructive/5 p-3 text-sm text-destructive">
            {error}
          </p>
        )}

        {state.step === "failed" && <p role="alert" className="text-sm">{state.message}</p>}

        {state.step === "website" && (
          <form onSubmit={saveWebsite} className="space-y-3">
            <p className="text-sm">{t.needWebsite}</p>
            <div className="space-y-1.5">
              <Label htmlFor="akta-website">{t.websiteLabel}</Label>
              <Input id="akta-website" name="akta-website" autoComplete="off" spellCheck={false} value={website} onChange={(e) => setWebsite(e.target.value)} disabled={pending} />
            </div>
            <div className="flex flex-wrap gap-2">
              <Button type="submit" disabled={pending || website.trim() === ""}>
                {t.saveAndLookUp}
              </Button>
              <Button type="button" variant="outline" disabled={pending} onClick={() => lookUp(true)}>
                {t.searchByName}
              </Button>
            </div>
          </form>
        )}

        {state.step === "choose" && <Choose state={state} picked={picked} setPicked={setPicked} />}

        {state.step === "fetching" && <p role="status" className="text-sm text-muted-foreground">{t.fetching}</p>}

        <DialogFooter className="sm:flex-wrap">
          {state.step === "choose" && state.candidates.length > 0 && (
            <>
              <Button type="button" variant="outline" disabled={pending} onClick={onClose}>
                {state.candidates.length === 1 ? t.no : t.noneOfThese}
              </Button>
              <Button
                type="button"
                disabled={pending || picked === null || !withinLimit(state.usage.used, PROFILE_CREDITS, state.usage.limit)}
                onClick={() => picked && fetchProfile(picked, state.usage)}
              >
                {t.yes}
              </Button>
            </>
          )}
          {state.step === "choose" && state.candidates.length === 0 && (
            <>
              {state.kind === "domain" && (
                <Button type="button" variant="outline" disabled={pending} onClick={() => lookUp(true)}>
                  {t.searchByName}
                </Button>
              )}
              <Button type="button" variant="outline" onClick={onClose}>
                {t.close}
              </Button>
            </>
          )}
          {(state.step === "failed" || state.step === "website") && (
            <Button type="button" variant="outline" disabled={pending} onClick={onClose}>
              {state.step === "failed" ? t.close : t.cancel}
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function Choose({ state, picked, setPicked }: { state: Extract<State, { step: "choose" }>; picked: string | null; setPicked: (id: string) => void }) {
  const { candidates, usage } = state;
  const limitReached = !withinLimit(usage.used, PROFILE_CREDITS, usage.limit);
  if (candidates.length === 0) return <p className="text-sm">{text.akta.errors.not_found}</p>;
  return (
    <div className="space-y-3">
      <p className="text-xs text-muted-foreground">{t.searchedBy(state.kind, state.query)}</p>
      <fieldset className="space-y-2">
        <legend className="text-sm font-medium">{candidates.length === 1 ? t.isThis : t.pickOne}</legend>
        {candidates.map((c) => (
          <label key={c.uuid} className="flex cursor-pointer items-start gap-3 rounded-lg border p-3 text-sm has-[:checked]:border-foreground">
            <input type="radio" name="akta-candidate" value={c.uuid} checked={picked === c.uuid} onChange={() => setPicked(c.uuid)} className="mt-1" />
            <span className="min-w-0 space-y-0.5">
              <span className="block break-words font-medium">{c.name}</span>
              {c.website && <span className="block break-all text-muted-foreground">{c.website}</span>}
              <span className="block text-muted-foreground">
                {[c.productCategory && `${t.category}: ${c.productCategory}`, c.status && `${t.status}: ${c.status}`].filter(Boolean).join(" · ")}
              </span>
            </span>
          </label>
        ))}
      </fieldset>
      <p className="text-sm">{t.cost}</p>
      <p className={limitReached ? "text-sm text-destructive" : "text-sm text-muted-foreground"} role={limitReached ? "alert" : undefined}>
        {limitReached ? text.akta.limitReached(usage.used, usage.limit, formatDate(usage.resetsOn)) : t.usage(usage.used, usage.limit)}
      </p>
    </div>
  );
}
