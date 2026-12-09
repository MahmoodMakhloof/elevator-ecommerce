"use client";

/**
 * «ظهور مميز» (growth item 8) in the market settings page: the switch, the
 * per-category cap and the monthly prices (SettingsTab), and the placements
 * tab — receipts to approve or reject, active placements to end, and a manual
 * (free) placement. Off by default: while off, customers see no badge and no
 * ranking change, and traders cannot buy; manual placements still save so the
 * team can test them.
 */

import { useMemo, useState } from "react";
import Link from "next/link";
import { Star } from "lucide-react";
import { toast } from "react-hot-toast";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { DateText, EmptyState, ErrorState, FilterTabs, LoadingState, Pagination, Section, usePrompt } from "@/components/admin";
import { CountrySelect, useFlatCategories, type AdminCountry } from "@/components/market/pickers";
import { apiErrorText } from "@/lib/i18n";
import { money } from "@/lib/market";
import { marketCompleteAdmin, type MarketSettings } from "@/lib/market-complete";
import { useAsync } from "@/lib/use-async";

const STATUS_AR: Record<string, string> = {
  RECEIPT_SUBMITTED: "إيصالات بانتظار المراجعة",
  ACTIVE: "مفعّل",
  PENDING: "بانتظار التحويل",
  REJECTED: "مرفوض",
  CANCELLED: "ملغى / منتهٍ مبكرًا",
};
const METHOD_AR: Record<string, string> = { ADMIN: "يدوي من الإدارة", WALLET: "محفظة", BANK_TRANSFER: "تحويل بنكي" };
const ALL = "*";

const catLabel = (c: { name: string; nameAr?: string | null } | null | undefined) => c?.nameAr || c?.name || "";

/** The featured block of the settings form (saved with the rest of the market settings). */
export function FeaturedSettings({
  form,
  setForm,
  countries,
}: {
  form: MarketSettings;
  setForm: (f: MarketSettings) => void;
  countries: AdminCountry[];
}) {
  const categories = useFlatCategories();
  const [country, setCountry] = useState("EG");
  const [category, setCategory] = useState(ALL);
  const prices = form.featuredPrices ?? {};
  const current = prices[country]?.[category];
  const setPrice = (raw: string) => {
    const v = Number(raw);
    const byCat = { ...(prices[country] ?? {}) };
    if (raw.trim() && Number.isFinite(v) && v > 0) byCat[category] = v;
    else delete byCat[category];
    const next = { ...prices };
    if (Object.keys(byCat).length) next[country] = byCat;
    else delete next[country];
    setForm({ ...form, featuredPrices: next });
  };
  const byId = useMemo(() => new Map(categories.map((c) => [c.id, c])), [categories]);
  const summary = Object.entries(prices)
    .flatMap(([c, byCat]) => Object.entries(byCat).map(([k, v]) => `${c} · ${k === ALL ? "كل الأقسام" : catLabel(byId.get(k)) || k}: ${v}`))
    .join(" · ");

  return (
    <div className="space-y-4 sm:col-span-2">
      <div className="space-y-2">
        <p className="text-sm font-semibold">الظهور المميز للتجار</p>
        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            data-testid="featured-enabled"
            checked={!!form.featuredEnabled}
            onChange={(e) => setForm({ ...form, featuredEnabled: e.target.checked })}
          />
          تفعيل الظهور المميز (شراء التاجر، شارة «مميز»، وترتيب أعلى في القسم)
        </label>
        <p className="text-xs text-muted-foreground">
          مغلق افتراضيًا. الترتيب لا يخفي الأرخص أبدًا: أرخص عرض نشط يبقى أولًا، ثم عروض التجار المميزين، ثم الباقي.
        </p>
      </div>
      <div className="space-y-2">
        <Label htmlFor="featured-max">أقصى عدد تجار مميزين في القسم الواحد لكل دولة</Label>
        <Input
          id="featured-max"
          className="w-40"
          dir="ltr"
          inputMode="numeric"
          value={String(form.featuredMaxPerCategory ?? 3)}
          onChange={(e) => {
            const n = Math.floor(Number(e.target.value.replace(/\D/g, "")) || 1);
            setForm({ ...form, featuredMaxPerCategory: Math.min(50, Math.max(1, n)) });
          }}
        />
      </div>
      <div className="space-y-2">
        <Label>سعر الظهور الشهري (بعملة الدولة)</Label>
        <div className="flex flex-wrap items-center gap-2">
          <div className="w-48">
            <CountrySelect value={country} onChange={setCountry} countries={countries} />
          </div>
          <div className="w-56">
            <Select value={category} onValueChange={setCategory}>
              <SelectTrigger className="w-full" aria-label="القسم">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={ALL}>كل الأقسام</SelectItem>
                {categories.map((c) => (
                  <SelectItem key={c.id} value={c.id}>
                    {catLabel(c)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <Input
            className="w-40"
            dir="ltr"
            inputMode="decimal"
            placeholder="غير متاح"
            value={current != null ? String(current) : ""}
            onChange={(e) => setPrice(e.target.value)}
          />
        </div>
        <p className="text-xs text-muted-foreground">
          {summary || "لا توجد أسعار: لا يمكن الشراء في أي دولة."} سعر القسم يغلب سعر «كل الأقسام». الدفع من المحفظة بالجنيه المصري فقط؛ غيرها بالتحويل البنكي.
        </p>
      </div>
    </div>
  );
}

/** Placements: review receipts, end active ones, add one by hand. */
export function FeaturedTab() {
  const [status, setStatus] = useState("RECEIPT_SUBMITTED");
  const [page, setPage] = useState(1);
  const list = useAsync(() => marketCompleteAdmin.featured({ status, page, limit: 30 }), [status, page]);
  const { prompt, dialog } = usePrompt();
  const run = async (fn: () => Promise<unknown>, ok: string) => {
    try {
      await fn();
      toast.success(ok);
      list.reload();
    } catch (e) {
      toast.error(apiErrorText(e));
    }
  };
  return (
    <div className="space-y-4">
      {list.data && !list.data.enabled ? (
        <p className="rounded-md border bg-muted px-3 py-2 text-sm text-muted-foreground">
          الظهور المميز مغلق: لا شراء ولا شارة ولا أثر على ترتيب العروض. يمكنك إضافة ظهور يدوي للتجربة.
        </p>
      ) : null}
      <ManualPlacement onDone={list.reload} />
      <FilterTabs
        value={status}
        onChange={(v) => {
          setStatus(v);
          setPage(1);
        }}
        options={Object.entries(STATUS_AR).map(([value, label]) => ({ value, label }))}
      />
      {list.error ? (
        <ErrorState error={list.error} onRetry={list.reload} />
      ) : !list.data ? (
        <LoadingState variant="table" />
      ) : !list.data.items.length ? (
        <EmptyState icon={<Star className="size-6" />} title="لا يوجد ظهور هنا" />
      ) : (
        <>
          <ul className="space-y-3">
            {list.data.items.map((p) => (
              <li key={p.id} className="flex flex-wrap items-start justify-between gap-3 rounded-lg border bg-card p-4">
                <div className="space-y-1 text-sm">
                  <p className="font-semibold">
                    {p.referenceCode} · {catLabel(p.category) || p.categoryId} · {p.countryCode} · {p.months} شهر ·{" "}
                    {p.method === "ADMIN" ? METHOD_AR.ADMIN : `${money(p.amount, p.currency)} · ${METHOD_AR[p.method] ?? p.method}`}
                  </p>
                  <p className="text-muted-foreground">
                    <Link className="hover:underline" href={`/dashboard/traders/${p.trader?.id ?? p.traderId}`}>
                      {p.trader?.companyName ?? p.traderId}
                    </Link>{" "}
                    · {p.trader?.user?.name} · <span dir="ltr">{p.trader?.user?.loginPhone ?? ""}</span> · <DateText value={p.createdAt} withTime />
                  </p>
                  {p.startsAt && p.endsAt ? (
                    <p>
                      من <DateText value={p.startsAt} /> إلى <DateText value={p.endsAt} /> {p.live ? "· ساري الآن" : ""}
                    </p>
                  ) : null}
                  {p.note ? <p className="text-muted-foreground">{p.note}</p> : null}
                  {p.proofImageUrl ? (
                    <a className="text-primary underline" href={p.proofImageUrl} target="_blank" rel="noopener noreferrer">
                      عرض الإيصال
                    </a>
                  ) : null}
                  {p.rejectionReason ? <p className="text-destructive">سبب الرفض: {p.rejectionReason}</p> : null}
                </div>
                <div className="flex flex-wrap gap-2">
                  {p.status === "RECEIPT_SUBMITTED" ? (
                    <>
                      <Button size="sm" onClick={() => run(() => marketCompleteAdmin.approveFeatured(p.id), "تم تفعيل الظهور")}>
                        تأكيد وتفعيل
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={async () => {
                          const r = await prompt({ title: "رفض الإيصال", label: "السبب (يقرؤه التاجر)", required: true, requiredMessage: "السبب مطلوب", multiline: true });
                          if (r) await run(() => marketCompleteAdmin.rejectFeatured(p.id, r), "تم الرفض");
                        }}
                      >
                        رفض
                      </Button>
                    </>
                  ) : null}
                  {p.status === "ACTIVE" || p.status === "PENDING" ? (
                    <Button size="sm" variant="ghost" onClick={() => run(() => marketCompleteAdmin.endFeatured(p.id), "انتهى الظهور")}>
                      إنهاء الآن
                    </Button>
                  ) : null}
                </div>
              </li>
            ))}
          </ul>
          <Pagination page={page} pageSize={30} total={list.data.total} onPageChange={setPage} />
        </>
      )}
      {dialog}
    </div>
  );
}

function ManualPlacement({ onDone }: { onDone: () => void }) {
  const categories = useFlatCategories();
  const [traderId, setTraderId] = useState("");
  const [categoryId, setCategoryId] = useState("");
  const [months, setMonths] = useState(1);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const submit = async () => {
    setBusy(true);
    try {
      await marketCompleteAdmin.createFeatured({ traderId, categoryId, months, note: note.trim() || undefined });
      toast.success("تمت إضافة الظهور");
      setTraderId("");
      setNote("");
      onDone();
    } catch (e) {
      toast.error(apiErrorText(e));
    } finally {
      setBusy(false);
    }
  };
  return (
    <Section title="إضافة ظهور يدوي (مجاني)" description="يبدأ فورًا، أو بعد ظهور التاجر الحالي في نفس القسم. لا يدفع التاجر شيئًا.">
      <div className="flex flex-wrap items-end gap-2">
        <div className="space-y-1">
          <Label htmlFor="feat-trader">معرّف التاجر</Label>
          <Input id="feat-trader" dir="ltr" className="w-80" value={traderId} onChange={(e) => setTraderId(e.target.value.trim())} placeholder="uuid" />
        </div>
        <div className="w-56 space-y-1">
          <Label>القسم</Label>
          <Select value={categoryId} onValueChange={setCategoryId}>
            <SelectTrigger className="w-full" aria-label="القسم">
              <SelectValue placeholder="اختر القسم" />
            </SelectTrigger>
            <SelectContent>
              {categories.map((c) => (
                <SelectItem key={c.id} value={c.id}>
                  {catLabel(c)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="space-y-1">
          <Label htmlFor="feat-months">الأشهر</Label>
          <Input
            id="feat-months"
            dir="ltr"
            className="w-24"
            inputMode="numeric"
            value={String(months)}
            onChange={(e) => setMonths(Math.min(12, Math.max(1, Number(e.target.value.replace(/\D/g, "")) || 1)))}
          />
        </div>
        <div className="space-y-1">
          <Label htmlFor="feat-note">ملاحظة</Label>
          <Input id="feat-note" className="w-64" value={note} maxLength={300} onChange={(e) => setNote(e.target.value)} />
        </div>
        <Button disabled={busy || !traderId || !categoryId} onClick={() => void submit()}>
          إضافة
        </Button>
      </div>
    </Section>
  );
}
