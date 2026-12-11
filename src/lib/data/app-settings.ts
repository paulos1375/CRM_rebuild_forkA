import "server-only";
import { APPEARANCE_SETTING, validateAppearance, type Appearance } from "../appearance";
import { supabaseServer } from "../supabase/server";

// The settings of the whole application (spec/05, Appearance), one row per setting in app_settings.

/** The saved look with its version (the time of the last save), or null when nobody has chosen one yet or the saved value is not a complete, known look. */
export async function getAppearanceSetting(): Promise<{ appearance: Appearance; rev: string } | null> {
  const { data, error } = await supabaseServer().from("app_settings").select("value, updated_at").eq("key", APPEARANCE_SETTING).maybeSingle();
  if (error) throw new Error(error.message);
  const appearance = data ? validateAppearance(data.value) : null;
  return data && appearance ? { appearance, rev: data.updated_at as string } : null;
}

/** Saves the look and returns its new version. */
export async function saveAppearanceSetting(appearance: Appearance): Promise<string> {
  const { data, error } = await supabaseServer()
    .from("app_settings")
    .upsert({ key: APPEARANCE_SETTING, value: appearance }, { onConflict: "key" })
    .select("updated_at")
    .single();
  if (error) throw new Error(error.message);
  return data.updated_at as string;
}
