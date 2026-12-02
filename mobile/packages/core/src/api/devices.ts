/** Push devices of the signed-in user. Backend: DevicesController in open-market.controller.ts */

import { http } from './http';

export type DevicePlatform = 'ios' | 'android';

/** `token` must be an Expo push token ("ExponentPushToken[…]"). */
export function registerDevice(token: string, platform: DevicePlatform): Promise<unknown> {
  return http.post('/devices', { token, platform });
}

export function unregisterDevice(token: string): Promise<unknown> {
  return http.delete(`/devices/${encodeURIComponent(token)}`);
}
