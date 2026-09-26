"use client";
import { useEffect, useState } from "react";
import { apiClient } from "@/lib/api/client";
import { toast } from "react-hot-toast";
import { Button } from "@/components/ui/button";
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
export function ShippingTab() {
  const [rates, setRates] = useState<Rates>({ defaults, governorates: {} });
  const [sections, setSections] = useState<any[]>([]);
  const [destination, setDestination] = useState("DEFAULT");
  const [busy, setBusy] = useState(true);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    Promise.all([apiClient.getSystemSettings(), apiClient.getSections()])
      .then(([settings, sections]) => {
        const raw = (Object.values(settings).flat() as any[]).find(
          (setting: any) => setting.key === "shipping_class_rates",
        )?.value;
        if (raw) {
          const parsed = JSON.parse(typeof raw === "string" ? raw : raw.value);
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
      .catch(() => toast.error("تعذر تحميل أسعار الشحن"))
      .finally(() => setBusy(false));
  }, []);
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
        { key: "shipping_class_rates", value: JSON.stringify(rates) },
      ]);
      toast.success("تم حفظ أسعار الشحن");
    } catch {
      toast.error("تعذر حفظ الأسعار");
    } finally {
      setBusy(false);
    }
  };
  return (
    <div dir="rtl" className="space-y-4 max-w-3xl">
      <p className="text-sm text-muted-foreground">
        يختار التاجر حجم الشحنة. السعر بين الحدين حسب المسافة، ويضاف للطلب
        والفاتورة.
      </p>
      <select
        className="border rounded p-2 bg-background"
        aria-label="المحافظة"
        value={destination}
        onChange={(e) => setDestination(e.target.value)}
      >
        <option value="DEFAULT">الأسعار الافتراضية لكل المحافظات</option>
        {sections.map((s) => (
          <option key={s.id} value={s.id}>
            {s.nameAr || s.name}
          </option>
        ))}
      </select>
      <table className="w-full">
        <thead>
          <tr>
            <th>حجم الشحنة</th>
            <th>الحد الأدنى (ج)</th>
            <th>الحد الأقصى (ج)</th>
          </tr>
        </thead>
        <tbody>
          {Object.entries(labels).map(([key, label]) => (
            <tr key={key}>
              <td className="p-3">{label}</td>
              {[0, 1].map((index) => (
                <td key={index} className="p-2">
                  <input
                    type="number"
                    min="0"
                    aria-label={`${label} ${index === 0 ? "الحد الأدنى" : "الحد الأقصى"}`}
                    className="w-full border rounded p-2 bg-background"
                    value={current[key][index]}
                    onChange={(e) => change(key, index, e.target.value)}
                  />
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      <Button disabled={busy || !ready} onClick={save}>
        حفظ الأسعار
      </Button>

      <div className="space-y-3 border-t pt-6">
        <h3 className="text-base font-semibold">معادلة الشحن التقديرية لطلبات الموردين</h3>
        <p className="text-sm text-muted-foreground">
          بتتحسب بيها تكلفة الشحن لما الطلب يتسند لمورد: مبلغ أساسي + لكل كيلو
          متر + حسب الوزن والحجم، بحد أقصى.
        </p>
        <SystemSettingsGroups includeCategory={isShippingCategory} />
      </div>
    </div>
  );
}
