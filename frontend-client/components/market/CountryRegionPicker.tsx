"use client";

import { useEffect, useState } from "react";
import { MapPin } from "lucide-react";
import { apiClient } from "@/lib/api/client";
import type { Country, Region } from "@/lib/market/types";
import { flag, useMarket } from "./shared";

const LAST_COUNTRY_KEY = "montra.market.country";

export interface PlaceValue {
  countryCode: string;
  regionId: string;
  city: string;
}

/**
 * Where the part will be delivered. Pre-selected from the last request or the
 * visitor's location, but always the customer's choice: an Egyptian working in
 * Riyadh can order for a building in Cairo. Shows a check when the choice
 * differs from where they seem to be.
 */
export function CountryRegionPicker({
  value,
  onChange,
  defaultCountry,
}: {
  value: PlaceValue;
  onChange: (v: PlaceValue) => void;
  defaultCountry?: string | null;
}) {
  const { L, name } = useMarket();
  const [countries, setCountries] = useState<Country[]>([]);
  const [regions, setRegions] = useState<Region[]>([]);
  const [detected, setDetected] = useState<string | null>(null);

  useEffect(() => {
    let off = false;
    Promise.all([apiClient.getCountries(), apiClient.detectCountry().catch(() => null)]).then(([list, geo]) => {
      if (off) return;
      setCountries(list);
      setDetected(geo?.detected ?? null);
      if (!value.countryCode && list.length) {
        let remembered: string | null = null;
        try {
          remembered = localStorage.getItem(LAST_COUNTRY_KEY);
        } catch {
          /* storage unavailable */
        }
        const pick = [defaultCountry, remembered, geo?.suggested, list[0].code].find(
          (c) => c && list.some((x) => x.code === c),
        );
        if (pick) onChange({ countryCode: pick, regionId: "", city: value.city });
      }
    });
    return () => {
      off = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!value.countryCode) return;
    let off = false;
    try {
      localStorage.setItem(LAST_COUNTRY_KEY, value.countryCode);
    } catch {
      /* storage unavailable */
    }
    apiClient
      .getRegions(value.countryCode)
      .then((r) => !off && setRegions(r))
      .catch(() => !off && setRegions([]));
    return () => {
      off = true;
    };
  }, [value.countryCode]);

  const selected = countries.find((c) => c.code === value.countryCode);
  const elsewhere = detected && selected && detected !== selected.code;

  return (
    <div className="space-y-3">
      <div className="grid gap-3 sm:grid-cols-3">
        <label className="space-y-1.5 text-sm">
          <span className="font-medium">{L("الدولة", "Country")}</span>
          <select
            className="h-11 w-full rounded-md border border-input bg-background px-3 text-sm"
            value={value.countryCode}
            onChange={(e) => onChange({ countryCode: e.target.value, regionId: "", city: "" })}
          >
            {countries.map((c) => (
              <option key={c.code} value={c.code}>
                {flag(c.code)} {name(c)}
              </option>
            ))}
          </select>
        </label>
        {regions.length > 0 && (
          <label className="space-y-1.5 text-sm">
            <span className="font-medium">{L("المحافظة / المنطقة", "Region")}</span>
            <select
              className="h-11 w-full rounded-md border border-input bg-background px-3 text-sm"
              value={value.regionId}
              onChange={(e) => onChange({ ...value, regionId: e.target.value })}
            >
              <option value="">{L("اختر", "Select")}</option>
              {regions.map((r) => (
                <option key={r.id} value={r.id}>
                  {name(r)}
                </option>
              ))}
            </select>
          </label>
        )}
        <label className="space-y-1.5 text-sm">
          <span className="font-medium">{L("المدينة (اختياري)", "City (optional)")}</span>
          <input
            className="h-11 w-full rounded-md border border-input bg-background px-3 text-sm"
            value={value.city}
            maxLength={100}
            onChange={(e) => onChange({ ...value, city: e.target.value })}
          />
        </label>
      </div>
      {elsewhere && (
        <p className="flex items-center gap-1.5 text-xs text-warning">
          <MapPin className="size-3.5" />
          {L(
            `يبدو أنك خارج ${name(selected)} — الطلب سيُرسل لتجار ${name(selected)}. تأكد أن هذا مكان التسليم.`,
            `You seem to be outside ${name(selected)} — the request goes to traders in ${name(selected)}. Make sure that is where it will be delivered.`,
          )}
        </p>
      )}
    </div>
  );
}
