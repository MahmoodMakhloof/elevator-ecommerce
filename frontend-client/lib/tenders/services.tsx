"use client";

/**
 * Tender «services wanted» = the admin-managed service category slugs
 * (GET /service-categories?countryCode, grouped) + two tender-only values:
 * SUPPLY (parts supply: traders may bid) and OTHER. Old tenders may still
 * carry INSTALLATION/MAINTENANCE/REPAIR/MODERNIZATION: the backend maps them
 * to slugs on read; `canonicalService` does the same for pre-fills.
 */

import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { useMarket } from "@/components/market/shared";
import { CATEGORY_GROUPS, servicesApi, type ServiceCategory } from "@/app/technicians/_lib/api";
import { GROUP_LABEL } from "@/app/technicians/_lib/labels";

export const TENDER_ONLY_SERVICES = ["SUPPLY", "OTHER"] as const;
const LEGACY: Record<string, string> = { INSTALLATION: "installation", MAINTENANCE: "maintenance", REPAIR: "repair", MODERNIZATION: "modernization" };
const FALLBACK: Record<string, [string, string]> = {
  SUPPLY: ["توريد قطع", "Parts supply"],
  OTHER: ["أخرى", "Other"],
  installation: ["تركيب", "Installation"],
  maintenance: ["صيانة", "Maintenance"],
  repair: ["إصلاح", "Repair"],
  modernization: ["تحديث", "Modernization"],
};

export function canonicalService(v: string): string | null {
  const raw = String(v ?? "").trim();
  if (!/^[A-Za-z0-9]+(?:-[A-Za-z0-9]+)*$/.test(raw)) return null;
  const up = raw.toUpperCase();
  if ((TENDER_ONLY_SERVICES as readonly string[]).includes(up)) return up;
  return LEGACY[up] ?? raw.toLowerCase();
}

const cache = new Map<string, Promise<ServiceCategory[]>>();
function load(countryCode?: string | null): Promise<ServiceCategory[]> {
  const key = countryCode || "*";
  let p = cache.get(key);
  if (!p) {
    p = servicesApi.categories(countryCode || undefined).catch(() => {
      cache.delete(key);
      return [] as ServiceCategory[];
    });
    cache.set(key, p);
  }
  return p;
}

/** Active categories (offered in the country when given). Cached per country for the page's life. */
export function useServiceCategories(countryCode?: string | null) {
  const [list, setList] = useState<ServiceCategory[]>([]);
  useEffect(() => {
    let off = false;
    void load(countryCode).then((r) => !off && setList(r));
    return () => {
      off = true;
    };
  }, [countryCode]);
  return list;
}

/** Label for any stored tender service: category name, SUPPLY/OTHER, legacy value, else the slug. */
export function useServiceLabel() {
  const { L, name } = useMarket();
  const all = useServiceCategories(null);
  return (s: string) => {
    const c = canonicalService(s) ?? s;
    const cat = all.find((x) => x.slug === c);
    if (cat) return name(cat);
    const f = FALLBACK[c];
    return f ? L(f[0], f[1]) : c;
  };
}

/** Grouped multi-select: categories of the country, then the tender-only values. */
export function TenderServicePicker({
  countryCode,
  value,
  onChange,
}: {
  countryCode: string | null | undefined;
  value: string[];
  onChange: (next: string[]) => void;
}) {
  const { L, name } = useMarket();
  const list = useServiceCategories(countryCode);
  const toggle = (s: string) => onChange(value.includes(s) ? value.filter((x) => x !== s) : [...value, s]);
  const btn = (key: string, label: string) => (
    <Button key={key} type="button" size="sm" variant={value.includes(key) ? "default" : "outline"} aria-pressed={value.includes(key)} onClick={() => toggle(key)}>
      {label}
    </Button>
  );
  return (
    <div className="space-y-3">
      {CATEGORY_GROUPS.map((g) => {
        const items = list.filter((c) => c.group === g);
        if (!items.length) return null;
        return (
          <div key={g} className="space-y-1">
            <p className="text-xs text-muted-foreground">{L(...GROUP_LABEL[g])}</p>
            <div className="flex flex-wrap gap-2">{items.map((c) => btn(c.slug, name(c)))}</div>
          </div>
        );
      })}
      <div className="space-y-1">
        <p className="text-xs text-muted-foreground">{L("أخرى", "Other")}</p>
        <div className="flex flex-wrap gap-2">
          {btn("SUPPLY", L(...FALLBACK.SUPPLY))}
          {btn("OTHER", L(...FALLBACK.OTHER))}
        </div>
      </div>
    </div>
  );
}

/** <option>s for a filter <select>: grouped categories + SUPPLY / OTHER. */
export function TenderServiceOptions({ countryCode }: { countryCode?: string | null }) {
  const { L, name } = useMarket();
  const list = useServiceCategories(countryCode);
  return (
    <>
      {CATEGORY_GROUPS.map((g) => {
        const items = list.filter((c) => c.group === g);
        if (!items.length) return null;
        return (
          <optgroup key={g} label={L(...GROUP_LABEL[g])}>
            {items.map((c) => (
              <option key={c.slug} value={c.slug}>
                {name(c)}
              </option>
            ))}
          </optgroup>
        );
      })}
      <option value="SUPPLY">{L(...FALLBACK.SUPPLY)}</option>
      <option value="OTHER">{L(...FALLBACK.OTHER)}</option>
    </>
  );
}
