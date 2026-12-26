/**
 * Outbound links from the account tab. Web pages open in an in-app browser
 * tab (expo-web-browser) so the user comes straight back to the app.
 */

import * as WebBrowser from 'expo-web-browser';
import { config, getT, toast, useSupportWhatsapp } from '@montra/core';
import { openWhatsApp } from '../market/contactLinks';

export async function openWebPage(path: string): Promise<void> {
  try {
    await WebBrowser.openBrowserAsync(`${config.webUrl}${path}`);
  } catch {
    toast.error(getT()('account.openFailed'));
  }
}

/**
 * Writes to Montra on WhatsApp, at the number the admin set for the website: the given first message, else «أحتاج
 * مساعدة». Null while there is no number: the entry is then hidden.
 */
export function useSupportChat(): ((message?: string) => void) | null {
  const digits = useSupportWhatsapp();
  if (!digits) return null;
  return (message) => void openWhatsApp(`https://wa.me/${digits}`, message ?? getT()('account.helpMessage'));
}
