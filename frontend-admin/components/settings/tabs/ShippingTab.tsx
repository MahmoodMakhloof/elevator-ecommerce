"use client";
import { settingsSaveErrorMessage } from "@/lib/settings/stale-write";
import { useCallback, useEffect, useRef, useState } from "react";
import { apiClient } from "@/lib/api/client";
import { toast } from "react-hot-toast";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { ErrorState, LoadingState, ResponsiveTable } from "@/components/admin";
import { SystemSettingsGroups } from "@/components/settings/SystemSettingsGroups";

const isShippingCategory = (category: string) => category === "shipping";
const labels: Record<string, string> = {
  SMALL: "صغيرة",
  MEDIUM: "متوسطة (تروسيكل)",
  LARGE: "كبيرة",
  VERY_LARGE: "كبيرة جدًا",
};
const defaults: Record<string, [number, number]> = {
  SMALL: [100, 200],
  MEDIUM: [500, 1000],
  LARGE: [1500, 3000],
  VERY_LARGE: [3500, 5000],
};
type Rates = {
  defaults: typeof defaults;
  governorates: Record<string, typeof defaults>;
};
const RATES_KEY = "shipping_class_rates";
export function ShippingTab() {
  // Version the rates were loaded at (lost-update protection).
  const ratesVersion = useRef<string | null>(null);
  const [rates, setRates] = useState<Rates>({ defaults, governorates: {} });
  const [sections, setSections] = useState<Array<{ id: string | number; name?: string; nameAr?: string }>>([]);
  const [destination, setDestination] = useState("DEFAULT");
  const [busy, setBusy] = useState(true);
  const [ready, setReady] = useState(false);
  const [loadError, setLoadError] = useState<unknown>(null);
  const load = useCallback(() => {
    setBusy(true);
    setLoadError(null);
    return Promise.all([apiClient.getRegistryValues([RATES_KEY]), apiClient.getSections()])
      .then(([{ values, versions }, sections]) => {
        const raw = values[RATES_KEY];
        ratesVersion.current = versions[RATES_KEY] ?? null;
        if (raw) {
          const parsed = JSON.parse(raw);
          if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) throw new Error("Invalid shipping rates");
          const mergedDefaults = { ...defaults, ...parsed.defaults };
          const governorates = Object.fromEntries(Object.entries(parsed.governorates ?? {}).map(([id, overrides]) => [id, { ...mergedDefaults, ...(overrides as typeof defaults) }]));
          setRates({ defaults: mergedDefaults, governorates });
        }
        setSections(
          Array.isArray(sections)
            ? sections
            : (sections.data ?? sections.sections ?? []),
        );
        setReady(true);
      })
      // No placeholder defaults on screen (they could be saved over the real
      // rates): show the failure with a retry instead.
      .catch((error) => setLoadError(error))
      .finally(() => setBusy(false));
  }, []);
  useEffect(() => {
    void load();
  }, [load]);
  const current =
    destination === "DEFAULT"
      ? rates.defaults
      : (rates.governorates[destination] ?? rates.defaults);
  const change = (key: string, index: number, value: string) => {
    const next = {
      ...current,
      [key]: current[key].map((amount, i) =>
        i === index ? Number(value) : amount,
      ) as [number, number],
    };
    setRates((r) =>
      destination === "DEFAULT"
        ? { ...r, defaults: next }
        : { ...r, governorates: { ...r.governorates, [destination]: next } },
    );
  };
  const save = async () => {
    if (
      ![rates.defaults, ...Object.values(rates.governorates)].every((group) =>
        Object.keys(defaults).every(
          (key) =>
            group[key]?.length === 2 &&
            group[key].every((v) => Number.isFinite(v) && v >= 0) &&
            group[key][1] >= group[key][0],
        ),
      )
    ) {
      toast.error("الحد الأقصى يجب أن يكون أكبر من أو يساوي الحد الأدنى");
      return;
    }
    setBusy(true);
    try {
      await apiClient.updateSystemSettings([
        { key: RATES_KEY, value: JSON.stringify(rates), expectedUpdatedAt: ratesVersion.current },
      ]);
      ratesVersion.current = (await apiClient.getRegistryValues([RATES_KEY])).versions[RATES_KEY] ?? null;
      toast.success("تم حفظ أسعار الشحن");
    } catch (error) {
      toast.error(settingsSaveErrorMessage(error, "تعذّر حفظ الأسعار"));
    } finally {
      setBusy(false);
    }
  };
  const rows = Object.entries(labels).map(([key, label]) => ({ key, label }));
  return (
    <div className="max-w-3xl space-y-4">
      <p className="text-sm text-muted-foreground">
        يختار التاجر حجم الشحنة. السعر بين الحدين حسب المسافة، ويضاف للطلب
        والفاتورة.
      </p>
      {busy && !ready ? (
        <LoadingState variant="table" count={4} />
      ) : loadError ? (
        <ErrorState error={loadError} onRetry={() => void load()} />
      ) : (
        <>
          <Select value={destination} onValueChange={setDestination}>
            <SelectTrigger className="w-full sm:w-80" aria-label="المحافظة">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="DEFAULT">الأسعار الافتراضية لكل المحافظات</SelectItem>
              {sections.map((s) => (
                <SelectItem key={s.id} value={String(s.id)}>
                  {s.nameAr || s.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <ResponsiveTable
            data={rows}
            getRowKey={(r) => r.key}
            columns={[
              { key: "size", header: "حجم الشحنة", cell: (r) => r.label, mobile: "title" },
              ...[0, 1].map((index) => ({
                key: `bound-${index}`,
                header: index === 0 ? "الحد الأدنى (ج.م)" : "الحد الأقصى (ج.م)",
                cell: (r: { key: string; label: string }) => (
                  <Input
                    type="number"
                    min="0"
                    inputMode="decimal"
                    dir="ltr"
                    aria-label={`${r.label} ${index === 0 ? "الحد الأدنى" : "الحد الأقصى"}`}
                    className="w-full min-w-[7rem] tabular-nums"
                    value={current[r.key][index]}
                    onChange={(e) => change(r.key, index, e.target.value)}
                  />
                ),
              })),
            ]}
          />
          <Button disabled={busy || !ready} onClick={save}>
            حفظ الأسعار
          </Button>
        </>
      )}

      <div className="space-y-3 border-t pt-6">
        <h3 className="text-base font-semibold">معادلة الشحن التقديرية لطلبات الموردين</h3>
        <p className="text-sm text-muted-foreground">
          تُحسب بها تكلفة الشحن عند إسناد الطلب إلى مورد: مبلغ أساسي + مبلغ لكل
          كيلومتر + حسب الوزن والحجم، بحد أقصى.
        </p>
        <SystemSettingsGroups includeCategory={isShippingCategory} />
      </div>
    </div>
  );
}
