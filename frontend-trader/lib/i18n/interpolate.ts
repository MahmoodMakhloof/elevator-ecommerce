/**
 * Fill `{placeholders}` in a message.
 *
 *   interpolate(t.dashboard.welcomeBack, { name: user.name })
 *   // "أهلاً بيك يا أحمد"
 *
 * Unknown placeholders are left as-is so a typo is visible rather than
 * silently blank. `null`/`undefined` values render as an empty string.
 */
export function interpolate(
  message: string,
  vars: Record<string, string | number | null | undefined> = {},
): string {
  return message.replace(/\{(\w+)\}/g, (match, key: string) => {
    if (!Object.prototype.hasOwnProperty.call(vars, key)) return match;
    const value = vars[key];
    return value === null || value === undefined ? "" : String(value);
  });
}
