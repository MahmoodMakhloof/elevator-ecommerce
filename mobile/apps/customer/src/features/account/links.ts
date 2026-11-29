/**
 * Outbound links from the account tab. Web pages open in an in-app browser
 * tab (expo-web-browser) so the user comes straight back to the app.
 */

import * as WebBrowser from 'expo-web-browser';
import { config, getT, toast } from '@montra/core';
import { openWhatsApp } from '../market/contactLinks';

export async function openWebPage(path: string): Promise<void> {
  try {
    await WebBrowser.openBrowserAsync(`${config.webUrl}${path}`);
  } catch {
    toast.error(getT()('account.openFailed'));
  }
}

/**
 * Support WhatsApp number (E.164 digits), if the build config provides one.
 * Core's config has no such field yet (see CHANGE_REQUESTS.md); until it does
 * the help entry is simply not shown.
 */
export function supportWhatsapp(): string | null {
  const raw = (config as { supportWhatsapp?: string | null }).supportWhatsapp;
  const digits = typeof raw === 'string' ? raw.replace(/[^0-9]/g, '') : '';
  return digits.length >= 8 ? digits : null;
}

export function openSupport(): void {
  const digits = supportWhatsapp();
  if (digits) void openWhatsApp(`https://wa.me/${digits}`, getT()('account.helpMessage'));
}
