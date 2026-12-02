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

/** Support WhatsApp number (E.164 digits) from EXPO_PUBLIC_SUPPORT_WHATSAPP, or null: the help entry is then hidden. */
export function supportWhatsapp(): string | null {
  return config.supportWhatsapp;
}

export function openSupport(): void {
  const digits = supportWhatsapp();
  if (digits) void openWhatsApp(`https://wa.me/${digits}`, getT()('account.helpMessage'));
}
