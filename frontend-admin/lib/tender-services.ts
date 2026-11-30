"use client";

/**
 * Tender «services wanted» labels: service category slugs (admin-managed,
 * /dashboard/providers/categories) + the tender-only SUPPLY / OTHER. Legacy
 * rows (INSTALLATION…) are mapped to slugs by the API on read; the fixed
 * labels below are the fallback.
 */
import { useEffect, useState } from "react";
import { providersAdmin, type AdminServiceCategory } from "@/lib/providers";
import { TENDER_SERVICE_LABELS } from "@/lib/tenders";

let cache: Promise<AdminServiceCategory[]> | null = null;

export function useTenderServiceLabel() {
  const [cats, setCats] = useState<AdminServiceCategory[]>([]);
  useEffect(() => {
    let off = false;
    cache ??= providersAdmin.categories().catch(() => {
      cache = null;
      return [] as AdminServiceCategory[];
    });
    void cache.then((r) => !off && setCats(r));
    return () => {
      off = true;
    };
  }, []);
  return (s: string) => cats.find((c) => c.slug === s)?.nameAr ?? TENDER_SERVICE_LABELS[s] ?? TENDER_SERVICE_LABELS[s.toUpperCase()] ?? s;
}
