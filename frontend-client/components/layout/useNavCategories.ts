"use client";

import { useEffect, useSyncExternalStore } from "react";
import { apiClient } from "@/lib/api/client";
import type { Category } from "@/lib/types";

/**
 * Top-level storefront categories for the header: the "all categories" mega
 * menu and the search scope selector both read from here.
 *
 * One fetch per page load, shared by every consumer through a module-level
 * cache, so opening the menu after the search box already loaded the list
 * costs nothing. `load()` is idempotent: call it on mount, on hover, on
 * focus; only the first call goes to the network, and a failed attempt can
 * be retried by calling it again.
 */
interface NavCategoriesState {
  status: "idle" | "loading" | "ready" | "error";
  parents: Category[];
}

let cache: NavCategoriesState = { status: "idle", parents: [] };
let inflight: Promise<void> | null = null;
const listeners = new Set<(s: NavCategoriesState) => void>();

function publish(next: NavCategoriesState) {
  cache = next;
  listeners.forEach((fn) => fn(next));
}

function subscribe(fn: (s: NavCategoriesState) => void) {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}

const getSnapshot = () => cache;
const EMPTY: NavCategoriesState = { status: "idle", parents: [] };
const getServerSnapshot = () => EMPTY;

export function loadNavCategories(): Promise<void> {
  if (cache.status === "ready" || inflight) return inflight ?? Promise.resolve();
  publish({ ...cache, status: "loading" });
  inflight = apiClient
    .getCategories()
    .then((data: unknown) => {
      const all: Category[] = Array.isArray(data) ? data : [];
      // The API returns every active category with `children` attached to
      // the parents; only the roots belong in the menu.
      const parents = all.filter((c) => !c.parentId);
      publish({ status: "ready", parents });
    })
    .catch((error) => {
      console.error("[header] failed to load categories:", error);
      publish({ status: "error", parents: [] });
    })
    .finally(() => {
      inflight = null;
    });
  return inflight;
}

export function useNavCategories(options: { eager?: boolean } = {}) {
  const state = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);

  // `eager` consumers (the search scope) want the list before the visitor
  // interacts, but not before the page is usable: wait for an idle moment.
  useEffect(() => {
    if (!options.eager || cache.status !== "idle") return;
    const w = window as Window & {
      requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number;
      cancelIdleCallback?: (id: number) => void;
    };
    if (w.requestIdleCallback) {
      const id = w.requestIdleCallback(() => void loadNavCategories(), { timeout: 2000 });
      return () => w.cancelIdleCallback?.(id);
    }
    const id = setTimeout(() => void loadNavCategories(), 1200);
    return () => clearTimeout(id);
  }, [options.eager]);

  return { ...state, load: loadNavCategories };
}
