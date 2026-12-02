"use client";

import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import { MapPinned, Settings2 } from "lucide-react";
import { toast } from "react-hot-toast";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ButtonLoading } from "@/components/ui/loading";
import { ErrorState, LoadingState, PageHeader, Section, useConfirm } from "@/components/admin";
import type { AdminCountry } from "@/components/market/pickers";
import { apiClient } from "@/lib/api/client";
import { apiErrorText } from "@/lib/i18n";
import { DOC_KIND, flag, PRO_TYPE, toggleIn, WEEKDAYS } from "@/lib/market";
import { useAsync } from "@/lib/use-async";

interface Region {
  id: string;
  nameAr: string;
  nameEn: string;
  sortOrder: number;
  isActive: boolean;
  requestsCount: number;
}

const PRO_TYPES = ["TECHNICIAN", "COMPANY"] as const;

/** One country's settings (VAT, weekend, currency decimals, order, documents) and its regions. */
export default function CountrySettingsPage() {
  const { code } = useParams<{ code: string }>();
  const country = useAsync(
    async () => ((await apiClient.getAdminCountries()) as AdminCountry[]).find((c) => c.code === code.toUpperCase()) ?? null,
    [code],
  );
  const c = country.data;

  if (country.error) return <ErrorState error={country.error} onRetry={country.reload} />;
  if (country.loading && !c) return <LoadingState variant="detail" />;
  if (!c) return <ErrorState error={new Error("دولة غير معروفة")} />;

  return (
    <div className="space-y-5">
      <PageHeader
        title={`${flag(c.code)} ${c.nameAr}`}
        description={`${c.nameEn} · ${c.currency} · +${c.dialCode} · ${c.isEnabled ? "مفعّلة" : "غير مفعّلة"}`}
        backHref="/dashboard/countries"
      />
      <SettingsForm country={c} onSaved={country.reload} />
      <RegionsSection code={c.code} />
    </div>
  );
}

function SettingsForm({ country, onSaved }: { country: AdminCountry; onSaved: () => void }) {
  const [vatRate, setVatRate] = useState(String(country.vatRate));
  const [decimals, setDecimals] = useState(String(country.currencyDecimals));
  const [sortOrder, setSortOrder] = useState(String(country.sortOrder ?? 0));
  const [weekend, setWeekend] = useState<number[]>(country.weekendDays ?? []);
  const [docs, setDocs] = useState<Record<string, string[]>>(country.proDocs ?? { TECHNICIAN: [], COMPANY: [] });
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setVatRate(String(country.vatRate));
    setDecimals(String(country.currencyDecimals));
    setSortOrder(String(country.sortOrder ?? 0));
    setWeekend(country.weekendDays ?? []);
    setDocs(country.proDocs ?? { TECHNICIAN: [], COMPANY: [] });
  }, [country]);

  const save = async () => {
    const vat = Number(vatRate);
    const dec = Number(decimals);
    const order = Number(sortOrder);
    if (!Number.isFinite(vat) || vat < 0 || vat > 100) return toast.error("نسبة الضريبة بين 0 و100");
    if (!Number.isInteger(dec) || dec < 0 || dec > 3) return toast.error("الخانات العشرية من 0 إلى 3");
    if (!Number.isInteger(order) || order < 0) return toast.error("الترتيب رقم صحيح موجب");
    if (PRO_TYPES.some((t) => !(docs[t] ?? []).length)) return toast.error("اختر مستندًا واحدًا على الأقل لكل نوع توثيق");
    setSaving(true);
    try {
      await apiClient.updateCountry(country.code, {
        vatRate: vat,
        currencyDecimals: dec,
        sortOrder: order,
        weekendDays: [...weekend].sort(),
        proDocs: { TECHNICIAN: docs.TECHNICIAN ?? [], COMPANY: docs.COMPANY ?? [] },
      });
      toast.success("تم حفظ إعدادات الدولة");
      onSaved();
    } catch (e) {
      toast.error(`تعذّر الحفظ: ${apiErrorText(e)}`);
    } finally {
      setSaving(false);
    }
  };

  return (
    <Section title="الإعدادات" icon={<Settings2 />} description="تُطبَّق خلال دقيقة على كل الخوادم.">
      <div className="space-y-5">
        <div className="grid gap-4 md:grid-cols-3">
          <div className="space-y-2">
            <Label htmlFor="vat">ضريبة القيمة المضافة (%)</Label>
            <Input id="vat" type="number" dir="ltr" min={0} max={100} step="0.01" value={vatRate} onChange={(e) => setVatRate(e.target.value)} />
          </div>
          <div className="space-y-2">
            <Label htmlFor="decimals">الخانات العشرية للعملة ({country.currency})</Label>
            <Input id="decimals" type="number" dir="ltr" min={0} max={3} step={1} value={decimals} onChange={(e) => setDecimals(e.target.value)} />
            <p className="text-xs text-muted-foreground">تُقرَّب أسعار العروض إليها (الدينار الكويتي 3، الدينار العراقي 0).</p>
          </div>
          <div className="space-y-2">
            <Label htmlFor="sort">الترتيب في القوائم</Label>
            <Input id="sort" type="number" dir="ltr" min={0} step={1} value={sortOrder} onChange={(e) => setSortOrder(e.target.value)} />
          </div>
        </div>

        <fieldset className="space-y-2">
          <legend className="text-sm font-medium">أيام العطلة الأسبوعية</legend>
          <div className="flex flex-wrap gap-3">
            {WEEKDAYS.map((name, i) => (
              <label key={i} className="flex items-center gap-1.5 text-sm">
                <input type="checkbox" className="size-4" checked={weekend.includes(i)} onChange={() => setWeekend((w) => toggleIn(w, i))} />
                {name}
              </label>
            ))}
          </div>
        </fieldset>

        {PRO_TYPES.map((type) => (
          <fieldset key={type} className="space-y-2">
            <legend className="text-sm font-medium">مستندات توثيق {PRO_TYPE[type]}</legend>
            <div className="flex flex-wrap gap-3">
              {Object.entries(DOC_KIND).map(([kind, label]) => (
                <label key={kind} className="flex items-center gap-1.5 text-sm">
                  <input
                    type="checkbox"
                    className="size-4"
                    checked={(docs[type] ?? []).includes(kind)}
                    onChange={() => setDocs((d) => ({ ...d, [type]: toggleIn(d[type] ?? [], kind) }))}
                  />
                  {label}
                </label>
              ))}
            </div>
          </fieldset>
        ))}

        <div className="flex justify-end">
          <Button onClick={() => void save()} disabled={saving}>
            {saving ? <ButtonLoading /> : "حفظ الإعدادات"}
          </Button>
        </div>
      </div>
    </Section>
  );
}

function RegionsSection({ code }: { code: string }) {
  const { data, error, loading, reload } = useAsync(() => apiClient.getCountryRegions(code) as Promise<Region[]>, [code]);
  const { confirm, confirmDialog } = useConfirm();
  const [nameAr, setNameAr] = useState("");
  const [nameEn, setNameEn] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [editing, setEditing] = useState<Region | null>(null);

  const act = async (key: string, fn: () => Promise<unknown>, ok: string) => {
    setBusy(key);
    try {
      await fn();
      toast.success(ok);
      reload();
      return true;
    } catch (e) {
      toast.error(apiErrorText(e));
      return false;
    } finally {
      setBusy(null);
    }
  };

  const add = async (e: React.FormEvent) => {
    e.preventDefault();
    if (nameAr.trim().length < 2 || nameEn.trim().length < 2) return toast.error("أدخل الاسم بالعربية والإنجليزية");
    if (await act("add", () => apiClient.addRegion(code, { nameAr: nameAr.trim(), nameEn: nameEn.trim() }), "تمت إضافة المنطقة")) {
      setNameAr("");
      setNameEn("");
    }
  };

  const remove = async (r: Region) => {
    const c = await confirm({ title: `حذف ${r.nameAr}؟`, description: "لا يمكن التراجع عن الحذف.", confirmLabel: "حذف", tone: "destructive" });
    if (c.confirmed) await act(r.id, () => apiClient.deleteRegion(r.id), "تم حذف المنطقة");
  };

  return (
    <Section title="المناطق" icon={<MapPinned />} description="المحافظات أو الإمارات أو المناطق التي يختارها العميل عند الطلب.">
      {confirmDialog}
      <form onSubmit={(e) => void add(e)} className="mb-4 flex flex-wrap items-end gap-2">
        <div className="space-y-1">
          <Label htmlFor="r-ar">الاسم بالعربية</Label>
          <Input id="r-ar" value={nameAr} onChange={(e) => setNameAr(e.target.value)} className="w-48" />
        </div>
        <div className="space-y-1">
          <Label htmlFor="r-en">الاسم بالإنجليزية</Label>
          <Input id="r-en" dir="ltr" value={nameEn} onChange={(e) => setNameEn(e.target.value)} className="w-48" />
        </div>
        <Button type="submit" disabled={busy === "add"}>{busy === "add" ? <ButtonLoading /> : "إضافة منطقة"}</Button>
      </form>

      {error ? (
        <ErrorState error={error} onRetry={reload} />
      ) : !data ? (
        <LoadingState variant="table" />
      ) : !data.length ? (
        <p className="text-sm text-muted-foreground">لا توجد مناطق لهذه الدولة بعد.</p>
      ) : (
        <div className="overflow-x-auto rounded-lg border" aria-busy={loading}>
          <Table className="w-full text-sm">
            <TableHeader className="bg-muted/50 text-xs text-muted-foreground">
              <TableRow>
                <TableHead className="p-3 text-start">الاسم</TableHead>
                <TableHead className="p-3 text-start">الترتيب</TableHead>
                <TableHead className="p-3 text-start">الطلبات</TableHead>
                <TableHead className="p-3 text-start">الحالة</TableHead>
                <TableHead className="p-3" />
              </TableRow>
            </TableHeader>
            <TableBody>
              {data.map((r) =>
                editing?.id === r.id ? (
                  <TableRow key={r.id} className="border-t bg-muted/30">
                    <TableCell className="p-2">
                      <div className="flex gap-2">
                        <Input aria-label="الاسم بالعربية" value={editing.nameAr} onChange={(e) => setEditing({ ...editing, nameAr: e.target.value })} className="h-9" />
                        <Input aria-label="الاسم بالإنجليزية" dir="ltr" value={editing.nameEn} onChange={(e) => setEditing({ ...editing, nameEn: e.target.value })} className="h-9" />
                      </div>
                    </TableCell>
                    <TableCell className="p-2">
                      <Input aria-label="الترتيب" type="number" dir="ltr" min={0} value={editing.sortOrder} onChange={(e) => setEditing({ ...editing, sortOrder: Number(e.target.value) || 0 })} className="h-9 w-20" />
                    </TableCell>
                    <TableCell className="p-2">{r.requestsCount}</TableCell>
                    <TableCell className="p-2" />
                    <TableCell className="p-2 text-end">
                      <div className="flex justify-end gap-1">
                        <Button
                          size="sm"
                          disabled={busy === r.id}
                          onClick={async () => {
                            const ok = await act(
                              r.id,
                              () => apiClient.updateRegion(r.id, { nameAr: editing.nameAr.trim(), nameEn: editing.nameEn.trim(), sortOrder: editing.sortOrder }),
                              "تم حفظ المنطقة",
                            );
                            if (ok) setEditing(null);
                          }}
                        >
                          حفظ
                        </Button>
                        <Button size="sm" variant="ghost" onClick={() => setEditing(null)}>إلغاء</Button>
                      </div>
                    </TableCell>
                  </TableRow>
                ) : (
                  <TableRow key={r.id} className={`border-t ${r.isActive ? "" : "text-muted-foreground"}`}>
                    <TableCell className="p-3">
                      {r.nameAr} <span className="text-xs text-muted-foreground">{r.nameEn}</span>
                    </TableCell>
                    <TableCell className="p-3">{r.sortOrder}</TableCell>
                    <TableCell className="p-3">{r.requestsCount}</TableCell>
                    <TableCell className="p-3">
                      <button
                        type="button"
                        disabled={busy === r.id}
                        onClick={() => void act(r.id, () => apiClient.updateRegion(r.id, { isActive: !r.isActive }), r.isActive ? "تم إيقاف المنطقة" : "تم تفعيل المنطقة")}
                        className={`rounded-full px-3 py-1 text-xs font-semibold ${r.isActive ? "bg-success-soft text-success" : "bg-muted text-muted-foreground"}`}
                      >
                        {r.isActive ? "مفعّلة" : "موقوفة"}
                      </button>
                    </TableCell>
                    <TableCell className="p-3 text-end">
                      <div className="flex justify-end gap-1">
                        <Button size="sm" variant="ghost" onClick={() => setEditing(r)}>تعديل</Button>
                        {r.requestsCount === 0 && (
                          <Button size="sm" variant="ghost" className="text-destructive" disabled={busy === r.id} onClick={() => void remove(r)}>
                            حذف
                          </Button>
                        )}
                      </div>
                    </TableCell>
                  </TableRow>
                ),
              )}
            </TableBody>
          </Table>
        </div>
      )}
    </Section>
  );
}
