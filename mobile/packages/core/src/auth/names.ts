/**
 * An account opened by its number alone (a new sign-in, the WhatsApp bot, an admin on a call) is
 * called «عميل مونترا» until the person gives a name (backend users/phone-account.ts). To the apps
 * that is no name: nobody is greeted by it, it fills no form, and the sign-in asks for a real one.
 */
const PLACEHOLDERS: readonly string[] = ['عميل مونترا', 'Montra customer']; // i18n-ignore: the server's data, not copy

/** The person's own name, or '' while there is none. */
export function realName(name: string | null | undefined): string {
  const n = name?.trim() ?? '';
  return PLACEHOLDERS.includes(n) ? '' : n;
}
