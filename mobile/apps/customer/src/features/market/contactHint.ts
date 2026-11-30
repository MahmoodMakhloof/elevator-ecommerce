/**
 * Rough client twin of the server masking (backend/src/open-market/contact-mask.ts):
 * 9+ digits (Western or Arabic-Indic, spaces/hyphens allowed), an e-mail, or a WhatsApp/Telegram link.
 * The server masks; this only decides whether to show a gentle hint under a composer.
 */
export function looksLikeContact(text: string | null | undefined): boolean {
  if (!text) return false;
  if (/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/.test(text)) return true;
  if (/wa\.me|whatsapp\.com|t\.me\/|tel:/i.test(text)) return true;
  return /(?:\+|00)?[0-9٠-٩۰-۹](?:[\s()-]{0,3}[0-9٠-٩۰-۹]){8,}/.test(text);
}
