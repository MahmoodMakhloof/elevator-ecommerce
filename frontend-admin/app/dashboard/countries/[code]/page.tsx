"use client";

import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import { Link2, MapPinned, Settings2, Wallet } from "lucide-react";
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
  /** The parts store ships here (checkout lists it). */
  ordersEnabled?: boolean;
  latitude?: number | null;
  longitude?: number | null;
  /** Delivery zone (legacy section) used by shipping estimates and trader coverage. */
  sectionId?: string | null;
  addressesCount?: number;
  tradersCount?: number;
  coverageTradersCount?: number;
}

interface LegacySection {
  id: string;
  name: string;
  nameAr?: string | null;
  countryCode: string | null;
  tradersCount: number;
  ordersCount: number;
  suggestedRegionId: string | null;
}

const PAYMENT_METHODS: Record<string, string> = {
  BANK_TRANSFER: "تحويل بنكي / إنستاباي",
  CASH_ON_DELIVERY: "الدفع عند الاستلام",
};

const parseCoord = (v: string): number | null => {
  const t = v.trim();
  if (!t) return null;
  const n = Number(t);
  return Number.isFinite(n) ? n : NaN;
};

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
      <CommerceForm country={c} onSaved={country.reload} />
      <RegionsSection code={c.code} storeEnabled={!!c.storeEnabled} />
      <LegacySectionsSection code={c.code} />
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

/** Currency, phone format, payment methods and language of the country (docs/GEOGRAPHY.md). */
function CommerceForm({ country, onSaved }: { country: AdminCountry; onSaved: () => void }) {
  const init = () => ({
    currency: country.currency,
    mobilePattern: country.mobilePattern ?? "",
    phoneMin: country.phoneMinLength != null ? String(country.phoneMinLength) : "",
    phoneMax: country.phoneMaxLength != null ? String(country.phoneMaxLength) : "",
    methods: country.paymentMethods ?? [],
    locale: country.defaultLocale ?? "ar",
  });
  const [f, setF] = useState(init);
  const [saving, setSaving] = useState(false);
  useEffect(() => setF(init()), [country]); // eslint-disable-line react-hooks/exhaustive-deps

  const save = async () => {
    const currency = f.currency.trim().toUpperCase();
    if (!/^[A-Z]{3}$/.test(currency)) return toast.error("رمز العملة ثلاثة أحرف لاتينية (مثل EGP)");
    const pattern = f.mobilePattern.trim();
    if (pattern) {
      if (!pattern.startsWith("^") || !pattern.endsWith("$")) return toast.error("نمط الهاتف يجب أن يبدأ بـ ^ وينتهي بـ $");
      try {
        new RegExp(pattern);
      } catch {
        return toast.error("نمط الهاتف غير صالح");
      }
    }
    const min = f.phoneMin.trim() ? Number(f.phoneMin) : null;
    const max = f.phoneMax.trim() ? Number(f.phoneMax) : null;
    for (const v of [min, max]) if (v !== null && (!Number.isInteger(v) || v < 4 || v > 14)) return toast.error("طول الرقم بين 4 و14 رقمًا");
    if (min !== null && max !== null && min > max) return toast.error("الحد الأدنى للطول أكبر من الحد الأقصى");
    setSaving(true);
    try {
      await apiClient.updateCountry(country.code, {
        currency,
        mobilePattern: pattern || null,
        phoneMinLength: min,
        phoneMaxLength: max,
        paymentMethods: f.methods,
        defaultLocale: f.locale,
      });
      toast.success("تم حفظ الإعدادات التجارية");
      onSaved();
    } catch (e) {
      toast.error(`تعذّر الحفظ: ${apiErrorText(e)}`);
    } finally {
      setSaving(false);
    }
  };

  return (
    <Section
      title="الإعدادات التجارية"
      icon={<Wallet />}
      description={`العملة وصيغة الهاتف وطرق الدفع واللغة. المتجر في هذه الدولة: ${country.storeEnabled ? "مفتوح" : "مغلق"} (يُغيَّر من قائمة الدول).`}
    >
      <div className="space-y-5">
        <div className="grid gap-4 md:grid-cols-3">
          <div className="space-y-2">
            <Label htmlFor="currency">العملة (ISO 4217)</Label>
            <Input id="currency" dir="ltr" maxLength={3} value={f.currency} onChange={(e) => setF({ ...f, currency: e.target.value })} />
          </div>
          <div className="space-y-2">
            <Label htmlFor="locale">اللغة الافتراضية</Label>
            <select
              id="locale"
              className="h-10 w-full rounded-md border bg-background px-3 text-sm"
              value={f.locale}
              onChange={(e) => setF({ ...f, locale: e.target.value })}
            >
              <option value="ar">العربية</option>
              <option value="en">English</option>
            </select>
          </div>
          <div className="space-y-2">
            <Label>مفتاح الاتصال</Label>
            <p className="h-10 rounded-md border bg-muted/40 px-3 py-2 text-sm" dir="ltr">+{country.dialCode}</p>
          </div>
        </div>

        <div className="grid gap-4 md:grid-cols-3">
          <div className="space-y-2 md:col-span-1">
            <Label htmlFor="pattern">نمط رقم الجوال (بدون مفتاح الدولة والصفر)</Label>
            <Input id="pattern" dir="ltr" placeholder="^1[0125]\d{8}$" value={f.mobilePattern} onChange={(e) => setF({ ...f, mobilePattern: e.target.value })} />
            <p className="text-xs text-muted-foreground">اتركه فارغًا لاستخدام النمط الافتراضي.</p>
          </div>
          <div className="space-y-2">
            <Label htmlFor="pmin">أقل عدد أرقام</Label>
            <Input id="pmin" type="number" dir="ltr" min={4} max={14} value={f.phoneMin} onChange={(e) => setF({ ...f, phoneMin: e.target.value })} />
          </div>
          <div className="space-y-2">
            <Label htmlFor="pmax">أكبر عدد أرقام</Label>
            <Input id="pmax" type="number" dir="ltr" min={4} max={14} value={f.phoneMax} onChange={(e) => setF({ ...f, phoneMax: e.target.value })} />
          </div>
        </div>

        <fieldset className="space-y-2">
          <legend className="text-sm font-medium">طرق الدفع المتاحة في المتجر</legend>
          <div className="flex flex-wrap gap-3">
            {Object.entries(PAYMENT_METHODS).map(([m, label]) => (
              <label key={m} className="flex items-center gap-1.5 text-sm">
                <input type="checkbox" className="size-4" checked={f.methods.includes(m)} onChange={() => setF({ ...f, methods: toggleIn(f.methods, m) })} />
                {label}
              </label>
            ))}
          </div>
          <p className="text-xs text-muted-foreground">لا تظهر طريقة في صفحة الدفع إلا إذا كانت مفعّلة في المنصة أيضًا.</p>
        </fieldset>

        <div className="flex justify-end">
          <Button onClick={() => void save()} disabled={saving}>
            {saving ? <ButtonLoading /> : "حفظ الإعدادات التجارية"}
          </Button>
        </div>
      </div>
    </Section>
  );
}

/** Legacy sections the migration could not link to a region: link them by hand. */
function LegacySectionsSection({ code }: { code: string }) {
  const sections = useAsync(() => apiClient.getLegacySections() as Promise<LegacySection[]>, []);
  const regions = useAsync(() => apiClient.getCountryRegions(code) as Promise<Region[]>, [code]);
  const [choice, setChoice] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState<string | null>(null);
  const mine = (sections.data ?? []).filter((s) => (s.countryCode ?? "").toUpperCase() === code.toUpperCase());

  const link = async (s: LegacySection) => {
    const regionId = choice[s.id] ?? s.suggestedRegionId;
    if (!regionId) return toast.error("اختر المنطقة");
    setBusy(s.id);
    try {
      await apiClient.linkLegacySection(s.id, regionId);
      toast.success("تم ربط المنطقة");
      sections.reload();
    } catch (e) {
      toast.error(apiErrorText(e));
    } finally {
      setBusy(null);
    }
  };

  const backfill = async () => {
    setBusy("backfill");
    try {
      const report = (await apiClient.backfillRegions()) as { table: string; matched: number }[];
      const n = report.reduce((a, r) => a + r.matched, 0);
      toast.success(n ? `تم ربط ${n} سجلًا بمناطقها` : "لا توجد سجلات جديدة للربط");
    } catch (e) {
      toast.error(apiErrorText(e));
    } finally {
      setBusy(null);
    }
  };

  return (
    <Section
      title="ربط البيانات القديمة"
      icon={<Link2 />}
      description="مناطق التوصيل القديمة غير المرتبطة بمنطقة، وربط أسماء المحافظات المكتوبة في العناوين والتجار بمناطقها."
    >
      <div className="mb-4 flex justify-end">
        <Button variant="outline" disabled={busy === "backfill"} onClick={() => void backfill()}>
          {busy === "backfill" ? <ButtonLoading /> : "ربط أسماء المحافظات بالمناطق الآن"}
        </Button>
      </div>
      {sections.error ? (
        <ErrorState error={sections.error} onRetry={sections.reload} />
      ) : !sections.data ? (
        <LoadingState variant="table" />
      ) : !mine.length ? (
        <p className="text-sm text-muted-foreground">كل مناطق التوصيل مرتبطة بمناطقها.</p>
      ) : (
        <ul className="divide-y rounded-lg border">
          {mine.map((s) => (
            <li key={s.id} className="flex flex-wrap items-center gap-3 p-3 text-sm">
              <span className="min-w-40 font-medium">
                {s.nameAr || s.name} <span className="text-xs text-muted-foreground">{s.name}</span>
              </span>
              <span className="text-xs text-muted-foreground">
                {s.tradersCount} تاجر · {s.ordersCount} طلب
              </span>
              <select
                aria-label="المنطقة"
                className="h-9 rounded-md border bg-background px-2 text-sm"
                value={choice[s.id] ?? s.suggestedRegionId ?? ""}
                onChange={(e) => setChoice((c) => ({ ...c, [s.id]: e.target.value }))}
              >
                <option value="">— اختر المنطقة —</option>
                {(regions.data ?? [])
                  .filter((r) => !r.sectionId)
                  .map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.nameAr} ({r.nameEn})
                    </option>
                  ))}
              </select>
              <Button size="sm" disabled={busy === s.id} onClick={() => void link(s)}>
                ربط
              </Button>
            </li>
          ))}
        </ul>
      )}
    </Section>
  );
}

function RegionsSection({ code, storeEnabled }: { code: string; storeEnabled: boolean }) {
  const { data, error, loading, reload } = useAsync(() => apiClient.getCountryRegions(code) as Promise<Region[]>, [code]);
  const { confirm, confirmDialog } = useConfirm();
  const [nameAr, setNameAr] = useState("");
  const [nameEn, setNameEn] = useState("");
  const [lat, setLat] = useState("");
  const [lng, setLng] = useState("");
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
    const la = parseCoord(lat);
    const lo = parseCoord(lng);
    if (Number.isNaN(la) || Number.isNaN(lo) || (la === null) !== (lo === null)) return toast.error("أدخل خط العرض وخط الطول معًا بأرقام صحيحة");
    const coords = la !== null && lo !== null ? { latitude: la, longitude: lo } : {};
    if (await act("add", () => apiClient.addRegion(code, { nameAr: nameAr.trim(), nameEn: nameEn.trim(), ...coords }), "تمت إضافة المنطقة")) {
      setNameAr("");
      setNameEn("");
      setLat("");
      setLng("");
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
        <div className="space-y-1">
          <Label htmlFor="r-lat">خط العرض</Label>
          <Input id="r-lat" dir="ltr" inputMode="decimal" value={lat} onChange={(e) => setLat(e.target.value)} className="w-28" />
        </div>
        <div className="space-y-1">
          <Label htmlFor="r-lng">خط الطول</Label>
          <Input id="r-lng" dir="ltr" inputMode="decimal" value={lng} onChange={(e) => setLng(e.target.value)} className="w-28" />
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
                <TableHead className="p-3 text-start">شحن المتجر</TableHead>
                <TableHead className="p-3 text-start">منطقة التوصيل</TableHead>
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
                    <TableCell className="p-2" colSpan={2}>
                      <div className="flex gap-2">
                        <Input aria-label="خط العرض" dir="ltr" inputMode="decimal" placeholder="lat" value={editing.latitude ?? ""} onChange={(e) => setEditing({ ...editing, latitude: (e.target.value as unknown) as number })} className="h-9 w-24" />
                        <Input aria-label="خط الطول" dir="ltr" inputMode="decimal" placeholder="lng" value={editing.longitude ?? ""} onChange={(e) => setEditing({ ...editing, longitude: (e.target.value as unknown) as number })} className="h-9 w-24" />
                      </div>
                    </TableCell>
                    <TableCell className="p-2" />
                    <TableCell className="p-2 text-end">
                      <div className="flex justify-end gap-1">
                        <Button
                          size="sm"
                          disabled={busy === r.id}
                          onClick={async () => {
                            const la = parseCoord(String(editing.latitude ?? ""));
                            const lo = parseCoord(String(editing.longitude ?? ""));
                            if (Number.isNaN(la) || Number.isNaN(lo)) {
                              toast.error("الإحداثيات أرقام فقط");
                              return;
                            }
                            const ok = await act(
                              r.id,
                              () =>
                                apiClient.updateRegion(r.id, {
                                  nameAr: editing.nameAr.trim(),
                                  nameEn: editing.nameEn.trim(),
                                  sortOrder: editing.sortOrder,
                                  latitude: la,
                                  longitude: lo,
                                }),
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
                    <TableCell className="p-3">
                      <button
                        type="button"
                        disabled={busy === r.id}
                        onClick={() =>
                          void act(
                            r.id,
                            () => apiClient.updateRegion(r.id, { ordersEnabled: r.ordersEnabled === false }),
                            r.ordersEnabled === false ? "صار المتجر يشحن إلى هذه المنطقة" : "أُوقف شحن المتجر إلى هذه المنطقة",
                          )
                        }
                        className={`rounded-full px-3 py-1 text-xs font-semibold ${r.ordersEnabled !== false ? "bg-success-soft text-success" : "bg-muted text-muted-foreground"}`}
                      >
                        {r.ordersEnabled !== false ? "يشحن" : "لا يشحن"}
                      </button>
                    </TableCell>
                    <TableCell className="p-3 text-xs">
                      {r.sectionId ? (
                        <span title={`${r.coverageTradersCount ?? 0} تاجر يغطيها`}>مرتبطة · {r.coverageTradersCount ?? 0} تاجر</span>
                      ) : storeEnabled ? (
                        <Button
                          size="sm"
                          variant="outline"
                          disabled={busy === r.id || r.latitude == null}
                          title={r.latitude == null ? "أدخل الإحداثيات أولًا" : undefined}
                          onClick={() => void act(r.id, () => apiClient.ensureRegionZone(r.id), "أُنشئت منطقة التوصيل")}
                        >
                          إنشاء منطقة توصيل
                        </Button>
                      ) : (
                        <span className="text-muted-foreground">—</span>
                      )}
                    </TableCell>
                    <TableCell className="p-3 text-end">
                      <div className="flex justify-end gap-1">
                        <Button size="sm" variant="ghost" onClick={() => setEditing(r)}>تعديل</Button>
                        {r.requestsCount === 0 && !r.sectionId && !r.addressesCount && !r.tradersCount && (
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
