/**
 * Server actions answer a failure with a friendly message, so the real cause would be lost.
 * This logs it on the server: the action name and the error message, on one line. It never
 * logs the input, because anything typed into the app may be real data.
 */
export function logActionError(action: string, error: unknown): void {
  const message = error instanceof Error ? error.message : typeof error === "string" ? error : "unknown error";
  console.error(`[action] ${action} failed: ${message.replace(/\s+/g, " ")}`);
}
