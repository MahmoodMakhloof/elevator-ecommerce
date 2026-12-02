"use client";

import { useEffect, useState } from "react";
import { apiClient } from "@/lib/api/client";
import { useAuthStore } from "@/lib/store/auth.store";
import type { Item } from "@/lib/types";
import { priceScopeOf, withoutPro } from "@/lib/catalog/pro-price";

/**
 * Pro prices on product cards.
 *
 * Catalogue grids are rendered anonymously on the server (ISR / Next fetch
 * cache), so the shared HTML only ever carries regular prices — a pro's
 * price must never be baked into it. For a signed-in verified pro each card
 * asks for its pro price here, on the client: cards that mount together are
 * batched into ONE `GET /client/items?ids=…` (≤ 50 ids, optional auth,
 * `Cache-Control: private`), the result kept for a minute.
 *
 * The cache is keyed by the account's price scope (user id + pro type) and
 * dropped when it changes, so prices never cross accounts; for a guest any
 * pro price left on an item (e.g. a list fetched before sign-out) is undone.
 */

type ProFields = Pick<Item, "finalPrice" | "regularPrice" | "proDiscountType">;

const TTL_MS = 60_000;
const MAX_IDS = 50;

let scopeOfCache: string | null = null;
const cache = new Map<string, { value: ProFields; at: number }>();
const queued = new Set<string>();
const inflight = new Set<string>();
const listeners = new Set<() => void>();
let timer: ReturnType<typeof setTimeout> | null = null;

function switchScope(scope: string) {
  if (scopeOfCache === scope) return;
  scopeOfCache = scope;
  cache.clear();
  queued.clear();
  inflight.clear();
}

function flush(scope: string) {
  timer = null;
  const ids = Array.from(queued);
  queued.clear();
  for (let i = 0; i < ids.length; i += MAX_IDS) {
    const chunk = ids.slice(i, i + MAX_IDS);
    chunk.forEach((id) => inflight.add(id));
    apiClient
      .getItems({ ids: chunk.join(","), limit: chunk.length })
      .then((res: { items?: Item[] }) => {
        if (scopeOfCache !== scope) return; // signed out / switched meanwhile
        const at = Date.now();
        for (const it of res.items ?? []) {
          cache.set(it.id, {
            value: { finalPrice: it.finalPrice, regularPrice: it.regularPrice, proDiscountType: it.proDiscountType },
            at,
          });
        }
      })
      .catch(() => undefined) // the regular price stays: never a wrong one
      .finally(() => {
        if (scopeOfCache !== scope) return;
        chunk.forEach((id) => inflight.delete(id));
        listeners.forEach((l) => l());
      });
  }
}

function request(scope: string, id: string) {
  switchScope(scope);
  const hit = cache.get(id);
  if ((hit && Date.now() - hit.at < TTL_MS) || inflight.has(id) || queued.has(id)) return;
  queued.add(id);
  if (!timer) timer = setTimeout(() => flush(scope), 0);
}

/** The item with the signed-in account's price (pro price for a verified pro). */
export function useProPricedItem<T extends Item>(item: T): T {
  const scope = useAuthStore((s) => priceScopeOf(s.user as { id?: string; proType?: string | null } | null));
  const [, rerender] = useState(0);
  const priced = (item.finalPrice || 0) > 0;

  useEffect(() => {
    if (!scope || !priced) return;
    const onChange = () => rerender((n) => n + 1);
    listeners.add(onChange);
    request(scope, item.id);
    return () => {
      listeners.delete(onChange);
    };
  }, [scope, item.id, priced]);

  if (!scope) return withoutPro(item);
  const hit = scopeOfCache === scope ? cache.get(item.id)?.value : undefined;
  if (!hit || !((hit.finalPrice || 0) > 0)) return item;
  return { ...item, finalPrice: hit.finalPrice, regularPrice: hit.regularPrice, proDiscountType: hit.proDiscountType };
}
