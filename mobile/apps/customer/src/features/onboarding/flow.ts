/**
 * Onboarding navigation. Every step REPLACES the previous one inside the
 * (auth) modal, so the modal always holds one screen and `finishSignIn` can
 * close it (back) or swap it for `returnTo`. `returnTo` / `from` (set by
 * requireAuth) and the chosen `role` travel along as params.
 */

import { Linking } from 'react-native';
import { router, type Href } from 'expo-router';
import { config } from '@montra/core';
import { finishSignIn } from '../../lib/auth';
import type { AppRole } from './role';

export interface FlowParams {
  returnTo?: string;
  from?: string;
  role?: string;
}

function clean(p: FlowParams): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(p)) if (typeof v === 'string' && v) out[k] = v;
  return out;
}

export function goStep(step: 'welcome' | 'sign-in' | 'sign-in-email' | 'profile' | 'verify' | 'status', p: FlowParams, role?: AppRole | null): void {
  router.replace({ pathname: `/(auth)/${step}`, params: clean({ ...p, ...(role ? { role } : {}) }) } as Href);
}

/** Leave the onboarding: back to where sign-in was asked, or to `target`. */
export function finish(p: FlowParams, target?: string): void {
  finishSignIn(target ?? p.returnTo, target ? undefined : p.from);
}

/** «أنا تاجر أو مصنع كبائن»: the business app if installed, else the trader portal. */
export async function openBusinessApp(): Promise<void> {
  const app = 'montra-business://';
  try {
    if (await Linking.canOpenURL(app)) {
      await Linking.openURL(app);
      return;
    }
  } catch {
    // Fall through to the web portal.
  }
  await Linking.openURL(config.traderWebUrl).catch(() => undefined);
}
