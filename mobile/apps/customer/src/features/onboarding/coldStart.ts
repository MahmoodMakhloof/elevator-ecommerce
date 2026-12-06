/**
 * Did this app launch come from a link or a notification tap? Then the person is on their way
 * somewhere specific, and the first-launch «من أنت؟» (A-Welcome) must not cover it. Checked once
 * per process (the answer cannot change); any failure counts as a plain launch.
 */

import * as Linking from 'expo-linking';
import * as Notifications from 'expo-notifications';

/** A launch URL that only opens the app (scheme root / dev-client URL), not a screen. */
function opensAScreen(url: string | null): boolean {
  if (!url) return false;
  if (/^exps?:\/\//i.test(url)) return false;
  const path = url.replace(/^[a-z][a-z0-9+.-]*:\/\/[^/?#]*/i, '').replace(/[?#].*$/, '');
  return path.replace(/\//g, '').length > 0;
}

let answer: Promise<boolean> | null = null;

export function launchedFromLink(): Promise<boolean> {
  if (!answer) {
    answer = Promise.all([
      Linking.getInitialURL().catch(() => null),
      Notifications.getLastNotificationResponseAsync().catch(() => null),
    ])
      .then(([url, response]) => opensAScreen(url) || !!response)
      .catch(() => false);
  }
  return answer;
}
