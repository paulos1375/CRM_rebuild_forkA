// The look of the app (spec/05, "Appearance"): a theme plus five options. The choice is one setting for the whole
// application, saved in the database; the browser keeps a copy in a cookie so the first paint is right, and it is
// applied as data attributes on <html>, so every value here must match a selector in src/app/themes.css and
// src/app/globals.css.

/** The key of the setting in the app_settings table. */
export const APPEARANCE_SETTING = "appearance";

export const COOKIE_NAME = "crm_appearance";
/** The version of the shared look this browser last saw, and a mark that a change made here is not saved yet. */
export const REV_COOKIE = "crm_appearance_rev";
export const PENDING_COOKIE = "crm_appearance_pending";
export const COOKIE_MAX_AGE_SECONDS = 60 * 60 * 24 * 365;

export const appearanceOptions = {
  theme: ["mono", "mono-contrast", "slate", "ocean", "teal", "forest", "sunset", "plum"],
  radius: ["square", "standard", "round"],
  density: ["compact", "standard", "comfortable"],
  bg: ["plain", "tint"],
  table: ["plain", "striped"],
  font: ["geist", "inter", "serif"],
} as const;

export type AppearanceKey = keyof typeof appearanceOptions;
export type Appearance = { [K in AppearanceKey]: (typeof appearanceOptions)[K][number] };

export const appearanceKeys = Object.keys(appearanceOptions) as AppearanceKey[];

/** Mono with standard options is the look the app always had. */
export const defaultAppearance: Appearance = {
  theme: "mono",
  radius: "standard",
  density: "standard",
  bg: "plain",
  table: "plain",
  font: "geist",
};

/** Reads a cookie value. Anything that is not a known value falls back to the default, so a damaged cookie never breaks the page. */
export function parseAppearance(raw: string | null | undefined): Appearance {
  const result: Appearance = { ...defaultAppearance };
  if (!raw) return result;
  let data: unknown;
  try {
    data = JSON.parse(decodeURIComponent(raw));
  } catch {
    return result;
  }
  if (typeof data !== "object" || data === null) return result;
  for (const key of appearanceKeys) {
    const value = (data as Record<string, unknown>)[key];
    if (typeof value === "string" && (appearanceOptions[key] as readonly string[]).includes(value)) {
      (result as Record<string, string>)[key] = value;
    }
  }
  return result;
}

/**
 * A look that must be complete and right: every option present and a known value. What the database holds and what a
 * save sends has to pass this, because there is no cookie to fall back on. Null when it does not.
 */
export function validateAppearance(data: unknown): Appearance | null {
  if (typeof data !== "object" || data === null || Array.isArray(data)) return null;
  const result = {} as Record<string, string>;
  for (const key of appearanceKeys) {
    const value = (data as Record<string, unknown>)[key];
    if (typeof value !== "string" || !(appearanceOptions[key] as readonly string[]).includes(value)) return null;
    result[key] = value;
  }
  return result as Appearance;
}

/**
 * What the page does with the shared look from the database when it loads: keep the look of this browser while a change
 * made here is still waiting to be saved (and save it), take the shared look when it is another version than the one this
 * browser last saw, and do nothing otherwise. A change made here never loses to an older version of the shared look.
 */
export function syncAction(input: { pending: boolean; seenRev: string | null; savedRev: string }): "save_local" | "take_shared" | "nothing" {
  if (input.pending) return "save_local";
  return input.seenRev === input.savedRev ? "nothing" : "take_shared";
}

export function sameAppearance(a: Appearance, b: Appearance): boolean {
  return appearanceKeys.every((key) => a[key] === b[key]);
}

export function serializeAppearance(appearance: Appearance): string {
  return encodeURIComponent(JSON.stringify(appearance));
}

/**
 * Runs in the <head> before the first paint, so the page never flashes the default look. It must
 * stay self-contained: it is inlined as text. It only copies values that are in the list of known
 * values, so a damaged or tampered cookie changes nothing.
 */
export const initScript = `(function(){try{var m=document.cookie.match(/(?:^|; )${COOKIE_NAME}=([^;]*)/);if(!m)return;var o=JSON.parse(decodeURIComponent(m[1]));var A=${JSON.stringify(
  appearanceOptions,
)};var d=document.documentElement;for(var k in A){if(Object.prototype.hasOwnProperty.call(A,k)&&typeof o[k]==="string"&&A[k].indexOf(o[k])>-1)d.dataset[k]=o[k]}}catch(e){}})();`;
