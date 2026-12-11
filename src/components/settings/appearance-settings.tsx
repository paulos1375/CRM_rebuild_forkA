"use client";

import { useState, useSyncExternalStore, useTransition } from "react";
import { APPEARANCE_EVENT, saveShared, showAppearance } from "./apply-appearance";
import { Button } from "@/components/ui/button";
import {
  appearanceKeys,
  appearanceOptions,
  defaultAppearance,
  parseAppearance,
  type Appearance,
  type AppearanceKey,
} from "@/lib/appearance";
import { text } from "@/lib/text";
import { cn } from "@/lib/utils";

const t = text.settings.appearance;
const EVENT = APPEARANCE_EVENT;

// The choice is the data attributes on <html>, put there by the init script and by this component.
function read(): string {
  const d = document.documentElement.dataset;
  return JSON.stringify(Object.fromEntries(appearanceKeys.map((key) => [key, d[key]])));
}
function subscribe(callback: () => void) {
  window.addEventListener(EVENT, callback);
  return () => window.removeEventListener(EVENT, callback);
}
const serverSnapshot = () => JSON.stringify(defaultAppearance);

export function AppearanceSettings() {
  const [saveState, setSaveState] = useState<"idle" | "saved" | "failed">("idle");
  const [, startTransition] = useTransition();
  // Server and first client render both use the default, then the real choice replaces it without a mismatch.
  const current = parseAppearance(encodeURIComponent(useSyncExternalStore(subscribe, read, serverSnapshot)));
  // The choice applies at once on this page, and is then saved for everybody (spec/05, Appearance).
  const commit = (next: Appearance) => {
    showAppearance(next);
    setSaveState("idle");
    startTransition(async () => setSaveState((await saveShared(next)) ? "saved" : "failed"));
  };
  const choose = <K extends AppearanceKey>(key: K, value: Appearance[K]) => commit({ ...current, [key]: value });

  return (
    <section aria-labelledby="appearance-title" className="space-y-4">
      <div>
        <h2 id="appearance-title" className="text-base font-semibold">
          {t.title}
        </h2>
        <p className="text-sm text-muted-foreground">{t.description}</p>
        <p role="status" aria-live="polite" className={cn("min-h-5 text-sm", saveState === "failed" ? "text-destructive" : "text-muted-foreground")}>
          {saveState === "saved" ? t.saved : saveState === "failed" ? t.saveFailed : ""}
        </p>
      </div>

      <fieldset>
        <legend className="mb-2 text-sm font-medium">{t.theme}</legend>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {appearanceOptions.theme.map((id) => (
            <label
              key={id}
              className="group block cursor-pointer rounded-lg border-2 border-transparent p-1 has-checked:border-foreground has-focus-visible:ring-2 has-focus-visible:ring-ring"
            >
              <input
                type="radio"
                name="appearance-theme"
                value={id}
                checked={current.theme === id}
                onChange={() => choose("theme", id)}
                className="sr-only"
              />
              <ThemePreview id={id} />
              <span className="mt-1.5 block px-1 text-sm font-medium">{t.themes[id].label}</span>
              <span className="block px-1 text-xs text-muted-foreground">{t.themes[id].description}</span>
            </label>
          ))}
        </div>
      </fieldset>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {(Object.keys(t.options) as (keyof typeof t.options)[]).map((key) => (
          <fieldset key={key}>
            <legend className="mb-1.5 text-sm font-medium">{t.options[key].label}</legend>
            <div className="inline-flex overflow-hidden rounded-md border">
              {appearanceOptions[key].map((value) => (
                <label
                  key={value}
                  className={cn(
                    "cursor-pointer border-l px-3 py-1.5 text-sm first:border-l-0 has-focus-visible:ring-2 has-focus-visible:ring-ring has-focus-visible:ring-inset",
                    current[key] === value ? "bg-primary text-primary-foreground" : "hover:bg-accent",
                  )}
                >
                  <input
                    type="radio"
                    name={`appearance-${key}`}
                    value={value}
                    checked={current[key] === value}
                    onChange={() => choose(key, value as never)}
                    className="sr-only"
                  />
                  {(t.options[key].values as Record<string, string>)[value]}
                </label>
              ))}
            </div>
          </fieldset>
        ))}
      </div>

      <Button type="button" variant="outline" size="sm" onClick={() => commit(defaultAppearance)}>
        {t.reset}
      </Button>
    </section>
  );
}

/** A small picture of a theme. It carries the theme's own data-theme, so it takes that theme's colours whatever the page uses. */
function ThemePreview({ id }: { id: Appearance["theme"] }) {
  const dark = id === "mono-contrast";
  return (
    <div data-theme={id} aria-hidden className="overflow-hidden rounded-md border bg-page text-foreground">
      <div
        className={cn("flex h-5 items-center gap-1.5 px-2", dark ? "bg-[oklch(0.145_0_0)]" : "bg-background border-b")}
        style={{ borderTop: "var(--strip) solid var(--brand)" }}
      >
        <span className={cn("h-1.5 w-6 rounded-full", dark ? "bg-white" : "bg-foreground")} />
        <span className={cn("h-1 w-4 rounded-full", dark ? "bg-white/60" : "bg-muted-foreground/60")} />
        <span className={cn("h-1 w-4 rounded-full", dark ? "bg-white/60" : "bg-muted-foreground/60")} />
      </div>
      <div className="space-y-1.5 p-2">
        <div>
          <p className="text-[10px] font-semibold leading-none">{t.previewTitle}</p>
          <span className="mt-1 block h-[2px] w-4 rounded-full bg-brand" />
        </div>
        <div className="space-y-1 rounded-md bg-card p-1.5 shadow-xs ring-1 ring-foreground/10">
          <div className="flex items-center justify-between">
            <span className="text-[9px]">{t.previewRow}</span>
            <span className="rounded-sm bg-primary px-1.5 py-0.5 text-[8px] text-primary-foreground">{t.previewButton}</span>
          </div>
          <span className="block h-1 w-10 rounded-full bg-muted" />
        </div>
      </div>
    </div>
  );
}
