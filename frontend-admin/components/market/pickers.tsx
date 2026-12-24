"use client";

import { useEffect, useMemo, useState } from "react";

import { apiClient } from "@/lib/api/client";
import { toggleIn } from "@/lib/market";
import { cn } from "@/lib/utils";

export interface AdminCountry {
  code: string;
  nameAr: string;
  nameEn: string;
  dialCode: string;
  currency: string;
  currencyDecimals: number;
  timezone: string;
  vatRate: number;
  weekendDays: number[];
  isEnabled: boolean;
  sortOrder?: number;
  proDocs?: Record<string, string[]>;
  /** Commercial config (backend geo/commerce.ts, docs/GEOGRAPHY.md). */
  storeEnabled?: boolean;
  mobilePattern?: string | null;
  phoneMinLength?: number | null;
  phoneMaxLength?: number | null;
  paymentMethods?: string[];
  defaultLocale?: string;
}

export interface FlatCategory {
  id: string;
  name: string;
  nameAr?: string | null;
  parentId?: string | null;
}

let countriesPromise: Promise<AdminCountry[]> | null = null;
let categoriesPromise: Promise<FlatCategory[]> | null = null;

/** All countries (enabled or not), loaded once per page session. */
export function useCountries(): AdminCountry[] {
  const [list, setList] = useState<AdminCountry[]>([]);
  useEffect(() => {
    countriesPromise ??= (apiClient.getAdminCountries() as Promise<AdminCountry[]>).catch((e) => {
      countriesPromise = null;
      throw e;
    });
    let alive = true;
    countriesPromise.then((c) => alive && setList(c)).catch(() => undefined);
    return () => {
      alive = false;
    };
  }, []);
  return list;
}

/** Active categories as a flat list (sub-categories included). */
export function useFlatCategories(): FlatCategory[] {
  const [list, setList] = useState<FlatCategory[]>([]);
  useEffect(() => {
    categoriesPromise ??= (apiClient.getCategories(false) as Promise<FlatCategory[]>).catch((e) => {
      categoriesPromise = null;
      throw e;
    });
    let alive = true;
    categoriesPromise.then((c) => alive && setList(Array.isArray(c) ? c : [])).catch(() => undefined);
    return () => {
      alive = false;
    };
  }, []);
  return list;
}

const SELECT_CLASS =
  "flex h-10 w-full rounded border border-input bg-card px-3 text-sm text-foreground shadow-xs outline-none focus-visible:border-electric/50 focus-visible:ring-2 focus-visible:ring-ring/40";

export function CountrySelect({
  id,
  value,
  onChange,
  countries,
  emptyLabel,
  className,
}: {
  id?: string;
  value: string;
  onChange: (code: string) => void;
  countries: AdminCountry[];
  className?: string;
  /** Adds a first "all / none" option with this label. */
  emptyLabel?: string;
}) {
  return (
    <select id={id} value={value} onChange={(e) => onChange(e.target.value)} className={cn(SELECT_CLASS, className)}>
      {emptyLabel !== undefined && <option value="">{emptyLabel}</option>}
      {countries.map((c) => (
        <option key={c.code} value={c.code}>
          {c.nameAr}
          {c.isEnabled ? "" : " (غير مفعّلة)"}
        </option>
      ))}
    </select>
  );
}

function Chip({ active, onClick, children }: { active: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={cn(
        "rounded-full border px-3 py-1 text-xs font-medium transition-colors",
        active ? "border-primary bg-primary text-primary-foreground" : "border-border bg-card text-foreground hover:bg-muted",
      )}
    >
      {children}
    </button>
  );
}

/** Export countries as toggle chips; `exclude` (the home country) is hidden. */
export function CountryChips({
  value,
  onChange,
  countries,
  exclude,
}: {
  value: string[];
  onChange: (codes: string[]) => void;
  countries: AdminCountry[];
  exclude?: string;
}) {
  return (
    <div className="flex flex-wrap gap-2">
      {countries
        .filter((c) => c.code !== exclude)
        .map((c) => (
          <Chip key={c.code} active={value.includes(c.code)} onClick={() => onChange(toggleIn(value, c.code))}>
            {c.nameAr}
          </Chip>
        ))}
    </div>
  );
}

/** Categories as toggle chips with a filter box; main categories first. */
export function CategoryChips({
  value,
  onChange,
  categories,
}: {
  value: string[];
  onChange: (ids: string[]) => void;
  categories: FlatCategory[];
}) {
  const [q, setQ] = useState("");
  const sorted = useMemo(() => {
    const term = q.trim().toLowerCase();
    return [...categories]
      .filter((c) => !term || (c.nameAr ?? "").toLowerCase().includes(term) || c.name.toLowerCase().includes(term) || value.includes(c.id))
      .sort((a, b) => Number(!!a.parentId) - Number(!!b.parentId) || (a.nameAr || a.name).localeCompare(b.nameAr || b.name, "ar"));
  }, [categories, q, value]);
  return (
    <div className="space-y-2">
      <input
        value={q}
        onChange={(e) => setQ(e.target.value)}
        placeholder="ابحث عن قسم…"
        className={cn(SELECT_CLASS, "h-9")}
        aria-label="ابحث عن قسم"
      />
      <div className="flex max-h-56 flex-wrap gap-2 overflow-y-auto">
        {sorted.map((c) => (
          <Chip key={c.id} active={value.includes(c.id)} onClick={() => onChange(toggleIn(value, c.id))}>
            {c.parentId ? "↳ " : ""}
            {c.nameAr || c.name}
          </Chip>
        ))}
        {!sorted.length && <p className="text-xs text-muted-foreground">لا توجد أقسام مطابقة.</p>}
      </div>
      <p className="text-xs text-muted-foreground">
        المختار: {value.length} — اختيار القسم الرئيسي يشمل أقسامه الفرعية.
      </p>
    </div>
  );
}
