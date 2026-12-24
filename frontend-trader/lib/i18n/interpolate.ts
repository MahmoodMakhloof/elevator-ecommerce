import { counted } from "./nouns";

/**
 * Fill `{placeholders}` in a message.
 *
 *   interpolate(t.dashboard.welcomeBack, { name: user.name })
 *   // "أهلاً بيك يا أحمد"
 *
 * `{n#صنف}` is a count with its noun («3 أصناف»): see nouns.ts.
 *
 * Unknown placeholders are left as-is so a typo is visible rather than
 * silently blank. `null`/`undefined` values render as an empty string.
 */
export function interpolate(
  message: string,
  vars: Record<string, string | number | null | undefined> = {},
): string {
  return message.replace(/\{(\w+)(?:#([^{}]+))?\}/g, (match, key: string, noun?: string) => {
    if (!Object.prototype.hasOwnProperty.call(vars, key)) return match;
    const value = vars[key];
    if (value === null || value === undefined) return "";
    return noun ? counted(noun, String(value)) : String(value);
  });
}
