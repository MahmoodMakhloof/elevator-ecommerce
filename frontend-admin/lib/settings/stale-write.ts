/**
 * Lost-update protection, UI side (backend: settings-write-guard.ts).
 *
 * The API answers 409 `{ code: "SETTINGS_STALE", keys, message }` when a
 * setting changed after the editor loaded it. The server message already holds
 * the Arabic (MSA) and English text; this file only recognises the case and
 * extracts a message to show, so every editor reports it the same way.
 */
export const STALE_SETTINGS_CODE = "SETTINGS_STALE";

/** Shown when the server body carries no message (should not happen). */
export const STALE_SETTINGS_FALLBACK =
  "تم تعديل هذه الإعدادات بعد تحميل الصفحة. أعد تحميل الصفحة ثم أعد إدخال التعديل. " +
  "Settings changed since you loaded this page. Reload and re-apply your change.";

interface ErrorLike {
  response?: { status?: number; data?: { code?: string; message?: string | string[] } };
}

export function isStaleSettingsError(error: unknown): boolean {
  const response = (error as ErrorLike | null)?.response;
  return response?.status === 409 && response?.data?.code === STALE_SETTINGS_CODE;
}

/**
 * Message to toast for a failed settings save: the server's message when it
 * sent one (400 validation names the key; 409 is bilingual), else `fallback`.
 */
export function settingsSaveErrorMessage(error: unknown, fallback: string): string {
  const data = (error as ErrorLike | null)?.response?.data;
  const message = data?.message;
  const text = Array.isArray(message) ? message.join(" — ") : message;
  if (text) return text;
  return isStaleSettingsError(error) ? STALE_SETTINGS_FALLBACK : fallback;
}
