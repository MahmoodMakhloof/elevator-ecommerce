/**
 * An account opened by its number alone (a new sign-in, the WhatsApp bot, an admin on a call) is
 * called «عميل مونترا» until the person gives a name (backend users/phone-account.ts). To the site
 * that is no name: nobody is greeted by it, it fills no form, and the sign-in asks for a real one.
 */
import type { User } from "@/lib/types";

const PLACEHOLDERS: readonly string[] = ["عميل مونترا", "Montra customer"];

/** The person's own name: "" while there is none (or only the number an old account was opened with). */
export function realName(name: string | null | undefined): string {
  const n = (name ?? "").trim();
  return n.length >= 2 && !/^[+\d\s()-]+$/.test(n) && !PLACEHOLDERS.includes(n) ? n : "";
}

/** The account as every page reads it (auth store): `name` is the person's own, or "". */
export const withRealName = <T extends User | null | undefined>(user: T): T => (user ? { ...user, name: realName(user.name) } : user);

/**
 * What an avatar shows for a name: its first letter, without the article («الأفق للمصاعد» → «أ»).
 * A «و» alone is drawn like a 9, so «وليد» gets «ول».
 */
export function initialOf(name: string): string {
  const word = name.trim().replace(/^ال(?=[\u0600-\u06FF]{2})/, "");
  return word.slice(0, word.startsWith("و") ? 2 : 1).toUpperCase();
}
