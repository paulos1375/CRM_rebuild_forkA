import { ApplyAppearance } from "@/components/settings/apply-appearance";
import { getAppearanceSetting } from "@/lib/data/app-settings";
import { logActionError } from "@/lib/log-error";

/**
 * Hands the shared look from the database to the page (spec/05, Appearance). The page already shows the look of the
 * cookie copy, so this only corrects it when the database says something else, for example at an address where the
 * look was never chosen, or after it was changed on another device. A failure to read changes nothing.
 */
export async function AppearanceSync() {
  let saved = null;
  try {
    saved = await getAppearanceSetting();
  } catch (error) {
    logActionError("appearanceSync", error);
  }
  return saved ? <ApplyAppearance appearance={saved.appearance} rev={saved.rev} /> : null;
}
