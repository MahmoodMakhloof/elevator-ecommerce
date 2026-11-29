"use client";

import * as React from "react";
import { toast } from "react-hot-toast";
import { Save } from "lucide-react";

import { RoleGate } from "@/components/RoleGate";
import { ErrorState, LoadingState, PageHeader, Section } from "@/components/portal";
import { Button } from "@/components/ui/button";
import { apiClient } from "@/lib/api/client";
import { getErrorMessage } from "@/lib/api/errors";
import { interpolate, useI18n } from "@/lib/i18n";
import { flag, localName } from "@/lib/market";

interface Category {
  id: string;
  name: string;
  nameAr?: string | null;
  children?: Category[];
}

interface Country {
  code: string;
  nameAr: string;
  nameEn: string;
}

/** Which categories reach this trader, and which countries beyond its own. */
export default function MarketSettingsPage() {
  return (
    <RoleGate allow={["TRADER"]}>
      <MarketSettings />
    </RoleGate>
  );
}

function MarketSettings() {
  const { t, locale } = useI18n();
  const m = t.market;
  const [categories, setCategories] = React.useState<Category[] | null>(null);
  const [countries, setCountries] = React.useState<Country[]>([]);
  const [selected, setSelected] = React.useState<Set<string>>(new Set());
  const [home, setHome] = React.useState<string | null>(null);
  const [exportsTo, setExportsTo] = React.useState<Set<string>>(new Set());
  const [error, setError] = React.useState<unknown>(null);
  const [saving, setSaving] = React.useState(false);

  React.useEffect(() => {
    Promise.all([
      apiClient.getCategories(true),
      apiClient.getMarketCategories(),
      apiClient.getGeoCountries(true),
      apiClient.getMarketCountries(),
    ])
      .then(([cats, mine, geo, served]) => {
        setCategories(Array.isArray(cats) ? cats : cats?.items ?? []);
        setSelected(new Set(mine.map((c) => c.id)));
        setCountries(geo);
        setHome(served.home);
        setExportsTo(new Set(served.exportsTo));
      })
      .catch(setError);
  }, []);

  const toggle = (set: Set<string>, id: string) => {
    const next = new Set(set);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    return next;
  };

  const save = async () => {
    setSaving(true);
    try {
      await apiClient.setMarketCategories([...selected]);
      await apiClient.setMarketCountries([...exportsTo].filter((c) => c !== home));
      toast.success(m.saved);
    } catch (err) {
      toast.error(getErrorMessage(err, t));
    } finally {
      setSaving(false);
    }
  };

  if (error) return <ErrorState error={error} />;
  if (!categories) return <LoadingState variant="page" />;

  const name = (c: Category) => localName({ nameAr: c.nameAr, nameEn: c.name }, locale);
  const homeCountry = countries.find((c) => c.code === home);

  return (
    <div className="space-y-5">
      <PageHeader
        title={m.settings}
        backHref="/dashboard/market"
        backLabel={m.title}
        actions={
          <Button variant="electric" disabled={saving} onClick={() => void save()}>
            <Save className="size-4" />
            {m.save}
          </Button>
        }
      />

      <Section title={m.categoriesTitle} description={m.categoriesHint}>
        <div className="grid gap-4 sm:grid-cols-2">
          {categories.map((c) => (
            <div key={c.id} className="rounded-md border p-3">
              <label className="flex cursor-pointer items-center gap-2 font-semibold">
                <input type="checkbox" className="size-4" checked={selected.has(c.id)} onChange={() => setSelected((s) => toggle(s, c.id))} />
                {name(c)}
              </label>
              {!!c.children?.length && (
                <div className="mt-2 space-y-1.5 ps-6">
                  {c.children.map((ch) => (
                    <label key={ch.id} className="flex cursor-pointer items-center gap-2 text-sm">
                      <input
                        type="checkbox"
                        className="size-4"
                        disabled={selected.has(c.id)}
                        checked={selected.has(c.id) || selected.has(ch.id)}
                        onChange={() => setSelected((s) => toggle(s, ch.id))}
                      />
                      {name(ch)}
                    </label>
                  ))}
                </div>
              )}
            </div>
          ))}
        </div>
      </Section>

      <Section title={m.countriesTitle} description={m.countriesHint}>
        {homeCountry && (
          <p className="mb-3 text-sm font-medium">
            {interpolate(m.homeCountry, { country: `${flag(homeCountry.code)} ${localName(homeCountry, locale)}` })}
          </p>
        )}
        <div className="grid gap-2 sm:grid-cols-3">
          {countries
            .filter((c) => c.code !== home)
            .map((c) => (
              <label key={c.code} className="flex cursor-pointer items-center gap-2 rounded-md border p-2 text-sm">
                <input type="checkbox" className="size-4" checked={exportsTo.has(c.code)} onChange={() => setExportsTo((s) => toggle(s, c.code))} />
                {flag(c.code)} {localName(c, locale)}
              </label>
            ))}
        </div>
      </Section>
    </div>
  );
}
