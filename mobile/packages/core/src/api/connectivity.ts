/**
 * Connectivity signal derived from the API client itself (no NetInfo
 * dependency): a request that fails with a network error or timeout flips
 * `offline` on; the next response of any kind (even a 4xx) flips it off.
 */

import { create } from 'zustand';

interface ConnectivityState {
  offline: boolean;
  set: (offline: boolean) => void;
}

export const useConnectivity = create<ConnectivityState>()((set, get) => ({
  offline: false,
  set: (offline) => {
    if (get().offline !== offline) set({ offline });
  },
}));

/** True while the last API request failed for lack of connection. */
export function useIsOffline(): boolean {
  return useConnectivity((s) => s.offline);
}

export function markOffline(offline: boolean): void {
  useConnectivity.getState().set(offline);
}
