"use client";

import { useState } from "react";
import { toast } from "react-hot-toast";

import { apiClient } from "@/lib/api/client";
import { apiErrorText } from "@/lib/i18n";
import { useAsync } from "@/lib/use-async";
import { flag } from "@/lib/market";
import { ErrorState, LoadingState, PageHeader, useConfirm } from "@/components/admin";

interface Country {
  code: string;
  nameAr: string;
  nameEn: string;
  dialCode: string;
  currency: string;
  currencyDecimals: number;
  timezone: string;
  vatRate: number;
  isEnabled: boolean;
}

/** The Arab countries Montra can run in. Enabling one opens the open market there. */
export default function CountriesPage() {
  const { data, error, loading, reload, setData } = useAsync(() => apiClient.getAdminCountries() as Promise<Country[]>, []);
  const { confirm, confirmDialog } = useConfirm();
  const [saving, setSaving] = useState<string | null>(null);

  const toggle = async (c: Country) => {
    const r = await confirm({
      title: c.isEnabled ? `إيقاف مونترا في ${c.nameAr}؟` : `تفعيل مونترا في ${c.nameAr}؟`,
      description: c.isEnabled
        ? "لن يستطيع العملاء إرسال طلبات جديدة لهذه الدولة. الطلبات الحالية تبقى كما هي."
        : `سيستطيع العملاء إرسال طلبات لتجار ${c.nameAr}، والأسعار بالـ ${c.currency}. تأكد أن هناك تجاراً مسجلين فيها.`,
      confirmLabel: c.isEnabled ? "إيقاف" : "تفعيل",
      tone: c.isEnabled ? "destructive" : "default",
    });
    if (!r.confirmed) return;
    setSaving(c.code);
    try {
      await apiClient.updateCountry(c.code, { isEnabled: !c.isEnabled });
      setData((list) => list?.map((x) => (x.code === c.code ? { ...x, isEnabled: !c.isEnabled } : x)));
      toast.success(c.isEnabled ? "تم الإيقاف" : "تم التفعيل");
    } catch (err) {
      toast.error(apiErrorText(err));
    } finally {
      setSaving(null);
    }
  };

  if (error) return <ErrorState error={error} onRetry={reload} />;
  if (loading || !data) return <LoadingState variant="table" />;

  return (
    <div className="space-y-5">
      {confirmDialog}
      <PageHeader title="الدول" description="الدول العربية المسجلة في مونترا. فعّل الدولة عندما يكون فيها تجار جاهزون لاستقبال الطلبات." />
      <div className="overflow-x-auto rounded-lg border">
        <table className="w-full text-sm">
          <thead className="bg-muted/50 text-xs text-muted-foreground">
            <tr>
              <th className="p-3 text-start">الدولة</th>
              <th className="p-3 text-start">العملة</th>
              <th className="p-3 text-start">مفتاح الاتصال</th>
              <th className="p-3 text-start">الضريبة</th>
              <th className="p-3 text-start">التوقيت</th>
              <th className="p-3 text-start">الحالة</th>
            </tr>
          </thead>
          <tbody>
            {data.map((c) => (
              <tr key={c.code} className="border-t">
                <td className="p-3 font-medium">
                  {flag(c.code)} {c.nameAr} <span className="text-xs text-muted-foreground">{c.nameEn}</span>
                </td>
                <td className="p-3">
                  {c.currency} <span className="text-xs text-muted-foreground">({c.currencyDecimals} خانات عشرية)</span>
                </td>
                <td className="p-3" dir="ltr">+{c.dialCode}</td>
                <td className="p-3">{c.vatRate}%</td>
                <td className="p-3 text-xs" dir="ltr">{c.timezone}</td>
                <td className="p-3">
                  <button
                    type="button"
                    disabled={saving === c.code}
                    onClick={() => void toggle(c)}
                    className={`rounded-full px-3 py-1 text-xs font-semibold ${
                      c.isEnabled ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300" : "bg-muted text-muted-foreground"
                    }`}
                  >
                    {c.isEnabled ? "مفعّلة" : "غير مفعّلة"}
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
