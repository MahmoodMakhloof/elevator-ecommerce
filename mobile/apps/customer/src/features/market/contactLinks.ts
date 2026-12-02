/** Opening WhatsApp / the dialer, with a localized, prefilled first message that names the request. */

import { Linking } from 'react-native';
import { getT, toast } from '@montra/core';

/** The API gives `https://wa.me/<digits>`; keep any query it may add later. */
export function whatsappWithText(url: string, text: string): string {
  return `${url}${url.includes('?') ? '&' : '?'}text=${encodeURIComponent(text)}`;
}

export async function openUrl(url: string): Promise<boolean> {
  try {
    await Linking.openURL(url);
    return true;
  } catch {
    toast.error(getT()('market.contact.openFailed'));
    return false;
  }
}

export function openWhatsApp(url: string, text: string): Promise<boolean> {
  return openUrl(whatsappWithText(url, text));
}

export function callPhone(e164: string): Promise<boolean> {
  return openUrl(`tel:${e164.replace(/[^0-9+]/g, '')}`);
}
