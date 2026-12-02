"use client";

import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useState } from "react";
import Link from "next/link";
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
  /** The parts store ships here (Egypt only for now); the open market does not depend on it. */
  storeEnabled?: boolean;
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

  const toggleStore = async (c: Country) => {
    const on = !!c.storeEnabled;
    const r = await confirm({
      title: on ? `إيقاف المتجر في ${c.nameAr}؟` : `تفعيل المتجر في ${c.nameAr}؟`,
      description: on
        ? "لن يستطيع العملاء في هذه الدولة إتمام شراء من المتجر، وسيُوجَّهون إلى السوق المفتوح."
        : `سيستطيع العملاء في ${c.nameAr} الشراء من المتجر والدفع عند الاستلام. تأكد من جاهزية الشحن والأسعار فيها.`,
      confirmLabel: on ? "إيقاف" : "تفعيل",
      tone: on ? "destructive" : "default",
    });
    if (!r.confirmed) return;
    setSaving(c.code);
    try {
      await apiClient.updateCountry(c.code, { storeEnabled: !on });
      setData((list) => list?.map((x) => (x.code === c.code ? { ...x, storeEnabled: !on } : x)));
      toast.success(on ? "تم إيقاف المتجر" : "تم تفعيل المتجر");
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
        <Table className="w-full text-sm">
          <TableHeader className="bg-muted/50 text-xs text-muted-foreground">
            <TableRow>
              <TableHead className="p-3 text-start">الدولة</TableHead>
              <TableHead className="p-3 text-start">العملة</TableHead>
              <TableHead className="p-3 text-start">مفتاح الاتصال</TableHead>
              <TableHead className="p-3 text-start">الضريبة</TableHead>
              <TableHead className="p-3 text-start">التوقيت</TableHead>
              <TableHead className="p-3 text-start">الحالة</TableHead>
              <TableHead className="p-3 text-start">المتجر</TableHead>
              <TableHead className="p-3" />
            </TableRow>
          </TableHeader>
          <TableBody>
            {data.map((c) => (
              <TableRow key={c.code} className="border-t">
                <TableCell className="p-3 font-medium">
                  {flag(c.code)} {c.nameAr} <span className="text-xs text-muted-foreground">{c.nameEn}</span>
                </TableCell>
                <TableCell className="p-3">
                  {c.currency} <span className="text-xs text-muted-foreground">({c.currencyDecimals} خانات عشرية)</span>
                </TableCell>
                <TableCell className="p-3" dir="ltr">+{c.dialCode}</TableCell>
                <TableCell className="p-3">{c.vatRate}%</TableCell>
                <TableCell className="p-3 text-xs" dir="ltr">{c.timezone}</TableCell>
                <TableCell className="p-3">
                  <button
                    type="button"
                    disabled={saving === c.code}
                    onClick={() => void toggle(c)}
                    className={`rounded-full px-3 py-1 text-xs font-semibold ${
                      c.isEnabled ? "bg-success-soft text-success" : "bg-muted text-muted-foreground"
                    }`}
                  >
                    {c.isEnabled ? "مفعّلة" : "غير مفعّلة"}
                  </button>
                </TableCell>
                <TableCell className="p-3">
                  <button
                    type="button"
                    disabled={saving === c.code}
                    onClick={() => void toggleStore(c)}
                    className={`rounded-full px-3 py-1 text-xs font-semibold ${
                      c.storeEnabled ? "bg-success-soft text-success" : "bg-muted text-muted-foreground"
                    }`}
                  >
                    {c.storeEnabled ? "يشحن" : "غير متاح"}
                  </button>
                </TableCell>
                <TableCell className="p-3 text-end">
                  <Link href={`/dashboard/countries/${c.code}`} className="text-sm font-medium text-primary hover:underline">
                    الإعدادات والمناطق
                  </Link>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
    </div>
  );
}
