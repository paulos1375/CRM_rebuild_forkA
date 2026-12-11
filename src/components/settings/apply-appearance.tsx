"use client";

import { useEffect } from "react";
import { saveAppearanceAction } from "@/app/settings/appearance-actions";
import {
  appearanceKeys,
  COOKIE_MAX_AGE_SECONDS,
  COOKIE_NAME,
  parseAppearance,
  PENDING_COOKIE,
  REV_COOKIE,
  serializeAppearance,
  syncAction,
  type Appearance,
} from "@/lib/appearance";

/** The event the Appearance settings listen to, so their choice follows what the database says. */
export const APPEARANCE_EVENT = "crm-appearance-change";

export function readCookie(name: string): string | null {
  const match = document.cookie.match(new RegExp(`(?:^|; )${name}=([^;]*)`));
  return match ? match[1] : null;
}

export function writeCookie(name: string, value: string) {
  document.cookie = `${name}=${value}; path=/; max-age=${COOKIE_MAX_AGE_SECONDS}; samesite=lax`;
}

export function clearCookie(name: string) {
  document.cookie = `${name}=; path=/; max-age=0; samesite=lax`;
}

/** Puts a look on the page and in the cookie copy, and tells the Appearance settings. */
export function showAppearance(next: Appearance) {
  for (const key of appearanceKeys) document.documentElement.dataset[key] = next[key];
  writeCookie(COOKIE_NAME, serializeAppearance(next));
  window.dispatchEvent(new Event(APPEARANCE_EVENT));
}

/**
 * Saves a look for everybody. The change is marked as waiting until the database confirms it, so a page that loads in
 * between, with the older shared look, does not flip it back (see syncAction). Returns whether it was saved.
 */
export async function saveShared(next: Appearance): Promise<boolean> {
  writeCookie(PENDING_COOKIE, "1");
  try {
    const result = await saveAppearanceAction(next);
    if (result.status !== "ok") return false;
    writeCookie(REV_COOKIE, encodeURIComponent(result.rev));
    clearCookie(PENDING_COOKIE);
    return true;
  } catch {
    return false;
  }
}

/**
 * Makes the page show the shared look, unless a change made in this browser is still waiting to be saved: then that
 * change is saved (a save that was cut short by leaving the page is finished here). Renders nothing.
 */
export function ApplyAppearance({ appearance, rev }: { appearance: Appearance; rev: string }) {
  useEffect(() => {
    const action = syncAction({
      pending: readCookie(PENDING_COOKIE) !== null,
      seenRev: readCookie(REV_COOKIE) === null ? null : decodeURIComponent(readCookie(REV_COOKIE) as string),
      savedRev: rev,
    });
    if (action === "save_local") {
      const local = parseAppearance(readCookie(COOKIE_NAME));
      void saveShared(local);
    } else if (action === "take_shared") {
      showAppearance(appearance);
      writeCookie(REV_COOKIE, encodeURIComponent(rev));
    }
  }, [appearance, rev]);
  return null;
}
