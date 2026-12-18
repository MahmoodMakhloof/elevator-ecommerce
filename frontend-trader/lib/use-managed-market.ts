"use client";

import { useEffect, useState } from "react";

import { apiClient } from "@/lib/api/client";
import { isManagedMarket } from "@/lib/market-mode";

let cached: boolean | null = null;
let inflight: Promise<boolean> | null = null;

function load(): Promise<boolean> {
  if (cached !== null) return Promise.resolve(cached);
  inflight ??= apiClient
    .getPublicSiteConfig()
    .then((c) => (cached = isManagedMarket(c)))
    .catch(() => false) // unreadable: keep the open-market wording, retry on the next mount
    .finally(() => {
      inflight = null;
    });
  return inflight;
}

/** True once the site config says managed. Starts false (open wording) until it answers. */
export function useManagedMarket(): boolean {
  const [managed, setManaged] = useState<boolean>(cached ?? false);
  useEffect(() => {
    let live = true;
    void load().then((v) => live && setManaged(v));
    return () => {
      live = false;
    };
  }, []);
  return managed;
}
