/**
 * OWNER: agent "customer-store".
 * Sharing a product: WhatsApp is how parts are passed between technicians, so
 * it is tried first with the storefront URL; the system share sheet is the
 * fallback when WhatsApp is not installed.
 */

import { Linking, Share } from 'react-native';
import { config } from '@montra/core';

export function itemWebUrl(item: { id: string; slug?: string | null }): string {
  // The web resolves /items/<slug>; the id is a safe fallback for unslugged rows.
  return `${config.webUrl}/items/${encodeURIComponent(item.slug || item.id)}`;
}

export async function shareViaWhatsApp(message: string): Promise<void> {
  const wa = `whatsapp://send?text=${encodeURIComponent(message)}`;
  try {
    if (await Linking.canOpenURL(wa)) {
      await Linking.openURL(wa);
      return;
    }
  } catch {
    // fall through to the share sheet
  }
  try {
    await Share.share({ message });
  } catch {
    // user dismissed or no share target: nothing to report
  }
}
