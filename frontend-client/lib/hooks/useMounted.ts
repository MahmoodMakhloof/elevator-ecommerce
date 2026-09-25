"use client";

import { useSyncExternalStore } from "react";

const subscribe = () => () => {};

/**
 * `false` during SSR and hydration, `true` afterwards, with no effect and no
 * extra render: the client snapshot is simply "mounted".
 *
 * For values that only exist in the browser (cart count from localStorage,
 * the current theme) and would otherwise mismatch the server HTML.
 */
export function useMounted(): boolean {
  return useSyncExternalStore(
    subscribe,
    () => true,
    () => false,
  );
}
