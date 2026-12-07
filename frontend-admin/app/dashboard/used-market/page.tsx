"use client";

/**
 * USED-MARKET — admin of سوق المستعمل: safety approvals queue, listings
 * moderation (hide, fraud, featured flag), reports, wanted ads, reviews, muted
 * sellers and KPIs. Settings live in /settings?tab=usedMarket.
 */
import { useState } from "react";
import Link from "next/link";
import { Recycle } from "lucide-react";
import { toast } from "react-hot-toast";

import { Button } from "@/components/ui/button";
import { DateText, EmptyState, ErrorState, FilterTabs, LoadingState, PageHeader, Pagination, StatCard, useConfirm, usePrompt } from "@/components/admin";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { CHART_COLORS } from "@/lib/chart-colors";
import { apiErrorText } from "@/lib/i18n";
import { useAsync } from "@/lib/use-async";
import {
  USED_CONDITION,
  USED_REPORT_TARGET,
  USED_SELLER_KIND,
  USED_STATUS,
  assetSrc,
  usedAdminApi,
  usedPrice,
  type UsedAdminListing,
  type UsedCategoryRow,
  type UsedSellerInfo,
} from "@/lib/used-market";
import { REPORT_REASON } from "@/lib/market";
import { RatingStars } from "@/components/ui/rating-stars";

type Tab = "pending" | "listings" | "categories" | "reports" | "wanted" | "reviews" | "muted" | "kpis";

export default function UsedMarketAdminPage() {
  const [tab, setTab] = useState<Tab>(() => {
    if (typeof window === "undefined") return "pending";
    const t = new URLSearchParams(window.location.search).get("tab");
    return (["pending", "listings", "categories", "reports", "wanted", "reviews", "muted", "kpis"] as Tab[]).includes(t as Tab) ? (t as Tab) : "pending";
  });
  return (
    <div className="space-y-5">
      <PageHeader
        title="سوق المستعمل"
        description="أي حساب يبيع ويشتري (مثل OLX) دون توثيق، ومونترا ليست طرفًا في البيع. دور الإدارة: الأقسام، واعتماد إعلانات أقسام الأمان، والإشراف، ومعالجة البلاغات."
        actions={
          <Button asChild variant="outline" size="sm">
            <Link href="/dashboard/settings?tab=usedMarket">الإعدادات</Link>
          </Button>
        }
      />
      <FilterTabs
        value={tab}
        onChange={setTab}
        options={[
          { value: "pending", label: "بانتظار الموافقة" },
          { value: "listings", label: "الإعلانات" },
          { value: "categories", label: "الأقسام" },
          { value: "reports", label: "البلاغات" },
          { value: "wanted", label: "مطلوب" },
          { value: "reviews", label: "التقييمات" },
          { value: "muted", label: "البائعون الموقوفون" },
          { value: "kpis", label: "المؤشرات" },
        ]}
      />
      {tab === "pending" ? <Listings fixedStatus="PENDING_REVIEW" /> : null}
      {tab === "listings" ? <Listings /> : null}
      {tab === "categories" ? <Categories /> : null}
      {tab === "reports" ? <Reports /> : null}
      {tab === "wanted" ? <WantedAds /> : null}
      {tab === "reviews" ? <Reviews /> : null}
      {tab === "muted" ? <Muted /> : null}
      {tab === "kpis" ? <Kpis /> : null}
    </div>
  );
}

function SellerText({ s }: { s: UsedSellerInfo | null }) {
  if (!s) return <span>—</span>;
  return (
    <span>
      {s.name} · {USED_SELLER_KIND[s.kind] ?? s.kind}
      {s.verified ? " · موثّق" : ""}
      {s.ratingCount ? <> · <RatingStars compact value={s.rating} count={s.ratingCount} /></> : null}
      {s.muted ? <span className="ms-1 text-destructive">· موقوف</span> : null}
    </span>
  );
}

function ListingRow({ l }: { l: UsedAdminListing }) {
  return (
    <li className="flex gap-3 rounded-lg border p-3 text-sm">
      {l.images[0] ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={assetSrc(l.images[0])} alt="" className="h-16 w-16 rounded object-cover" />
      ) : null}
      <div className="min-w-0 flex-1 space-y-1">
        <Link href={`/dashboard/used-market/${l.id}`} className="font-semibold hover:underline">
          {l.reference} — {l.title}
        </Link>
        <p className="text-xs text-muted-foreground">
          {l.category?.nameAr ?? "—"}
          {l.condition ? ` · ${USED_CONDITION[l.condition] ?? l.condition}` : ""} · {usedPrice(l)} · {l.countryCode}
        </p>
        <p className="text-xs">
          <SellerText s={l.seller} /> · <DateText value={l.createdAt} relative />
        </p>
      </div>
      <div className="flex flex-col items-end gap-1 text-xs">
        <span className="rounded bg-muted px-2 py-0.5">{USED_STATUS[l.status] ?? l.status}</span>
        {l.safetyCritical ? <span className="rounded bg-warning-soft px-2 py-0.5 text-warning-text">قسم أمان · {l.documents.length} مستند</span> : null}
        {l.safetyFlag ? <span className="rounded bg-warning-soft px-2 py-0.5 text-warning-text">كلمات أمان في النص</span> : null}
        {l.duplicateFlag ? <span className="rounded bg-warning-soft px-2 py-0.5 text-warning-text">صورة مكررة</span> : null}
        {l.hiddenAt ? <span className="rounded bg-destructive-soft px-2 py-0.5 text-destructive">{l.fraudAt ? "احتيال" : "مخفي"}</span> : null}
        {l.featured ? <span className="rounded bg-info-soft px-2 py-0.5 text-info">مميز</span> : null}
      </div>
    </li>
  );
}

function Listings({ fixedStatus }: { fixedStatus?: string }) {
  const [status, setStatus] = useState(fixedStatus ?? "");
  const [categoryId, setCategoryId] = useState("");
  const cats = useAsync(() => usedAdminApi.categories() as Promise<UsedCategoryRow[]>, []);
  const [countryCode, setCountryCode] = useState("");
  const [q, setQ] = useState("");
  const [safety, setSafety] = useState(false);
  const [duplicates, setDuplicates] = useState(false);
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(30);
  const data = useAsync(
    () =>
      usedAdminApi.listings({ status: fixedStatus ?? (status || undefined), categoryId: categoryId || undefined, countryCode: countryCode || undefined, q: q || undefined, safety: safety ? "1" : undefined, duplicates: duplicates ? "1" : undefined, page, limit }) as Promise<{
        items: UsedAdminListing[];
        total: number;
        counts: Record<string, number>;
      }>,
    [fixedStatus, status, categoryId, countryCode, q, safety, duplicates, page, limit],
  );
  const sel = "h-10 rounded border border-input bg-card px-3 text-sm";
  return (
    <div className="space-y-3">
      {!fixedStatus ? (
        <div className="flex flex-wrap gap-2">
          <Select value={status || "all"} onValueChange={(v) => { setStatus(v === "all" ? "" : v); setPage(1); }}>
            <SelectTrigger aria-label="الحالة" className="w-44"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">كل الحالات</SelectItem>
              {Object.entries(USED_STATUS).map(([k, v]) => (
                <SelectItem key={k} value={k}>{v}{data.data?.counts?.[k] != null ? ` (${data.data.counts[k]})` : ""}</SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Select value={categoryId || "all"} onValueChange={(v) => { setCategoryId(v === "all" ? "" : v); setPage(1); }}>
            <SelectTrigger aria-label="القسم" className="w-44"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">كل الأقسام</SelectItem>
              {(cats.data ?? []).map((c) => <SelectItem key={c.id} value={c.id}>{c.nameAr}</SelectItem>)}
            </SelectContent>
          </Select>
          <input className={sel} placeholder="الدولة (EG)" maxLength={2} value={countryCode} onChange={(e) => { setCountryCode(e.target.value.toUpperCase()); setPage(1); }} />
          <input className={sel} placeholder="بحث: عنوان، رقم، ماركة" value={q} onChange={(e) => { setQ(e.target.value); setPage(1); }} />
          <label className="flex items-center gap-1 text-sm">
            <input type="checkbox" checked={safety} onChange={(e) => setSafety(e.target.checked)} /> أقسام الأمان والمعلَّمة فقط
          </label>
          <label className="flex items-center gap-1 text-sm">
            <input type="checkbox" checked={duplicates} onChange={(e) => { setDuplicates(e.target.checked); setPage(1); }} /> صور مكررة من بائع آخر
          </label>
        </div>
      ) : (
        <p className="text-sm text-muted-foreground">إعلانات أقسام الأمان تنتظر هنا قبل النشر. افتح الإعلان (وشهادة الفحص إن وُجدت) ثم وافق أو ارفض.</p>
      )}
      {data.error ? (
        <ErrorState error={data.error} onRetry={data.reload} />
      ) : !data.data ? (
        <LoadingState variant="table" />
      ) : !data.data.items.length ? (
        <EmptyState icon={<Recycle className="size-6" />} title={fixedStatus ? "لا توجد إعلانات بانتظار المراجعة" : "لا توجد إعلانات"} />
      ) : (
        <>
          <ul className="space-y-2">{data.data.items.map((l) => <ListingRow key={l.id} l={l} />)}</ul>
          <Pagination page={page} pageSize={limit} total={data.data.total} onPageChange={setPage} onPageSizeChange={(s) => { setLimit(s); setPage(1); }} />
        </>
      )}
    </div>
  );
}

interface UsedReport {
  id: string;
  targetType: string;
  reason: string;
  note: string | null;
  status: string;
  action: string | null;
  resolutionNote: string | null;
  countryCode: string | null;
  createdAt: string;
  reporter: { name: string; loginPhone: string | null } | null;
  listing: { id: string; reference: string; title: string; hiddenAt: string | null; fraudAt: string | null } | null;
  wanted: { id: string; reference: string; title: string; hiddenAt: string | null } | null;
  seller: (UsedSellerInfo & { reportsCount: number }) | null;
  reviews: Array<{ id: string; rating: number; comment: string | null; isPublic: boolean }>;
}

function Reports() {
  const [status, setStatus] = useState("OPEN");
  const [page, setPage] = useState(1);
  const data = useAsync(() => usedAdminApi.reports({ status, page, limit: 30 }) as Promise<{ items: UsedReport[]; total: number; counts: Record<string, number> }>, [status, page]);
  return (
    <div className="space-y-3">
      <FilterTabs
        variant="segmented"
        value={status}
        onChange={(v) => { setStatus(v); setPage(1); }}
        options={[
          { value: "OPEN", label: `مفتوحة${data.data?.counts ? ` (${data.data.counts.OPEN})` : ""}` },
          { value: "RESOLVED", label: "تمت معالجتها" },
          { value: "DISMISSED", label: "مرفوضة" },
        ]}
      />
      {data.error ? (
        <ErrorState error={data.error} onRetry={data.reload} />
      ) : !data.data ? (
        <LoadingState variant="table" />
      ) : !data.data.items.length ? (
        <EmptyState title="لا توجد بلاغات" />
      ) : (
        <>
          <ul className="space-y-3">{data.data.items.map((r) => <ReportCard key={r.id} r={r} onChanged={data.reload} />)}</ul>
          <Pagination page={page} pageSize={30} total={data.data.total} onPageChange={setPage} />
        </>
      )}
    </div>
  );
}

function ReportCard({ r, onChanged }: { r: UsedReport; onChanged: () => void }) {
  const { confirm, confirmDialog } = useConfirm();
  const [busy, setBusy] = useState(false);
  const [reviewId, setReviewId] = useState(r.reviews.find((v) => v.isPublic)?.id ?? "");
  const resolve = async (action: string, title: string, destructive = false) => {
    const c = await confirm({ title, confirmLabel: "تأكيد", tone: destructive ? "destructive" : "default", withReason: true, reasonLabel: "ملاحظة / السبب" });
    if (!c.confirmed) return;
    const note = c.reason?.trim();
    if (note && note.length < 3) return void toast.error("الملاحظة قصيرة جدًا");
    setBusy(true);
    try {
      await usedAdminApi.resolve(r.id, { action, note: note || undefined, reviewId: action === "HIDE_REVIEW" ? reviewId : undefined });
      toast.success("تمت معالجة البلاغ");
      onChanged();
    } catch (e) {
      toast.error(apiErrorText(e));
    } finally {
      setBusy(false);
    }
  };
  return (
    <li className="space-y-2 rounded-lg border p-4 text-sm">
      {confirmDialog}
      <p className="font-semibold">
        {USED_REPORT_TARGET[r.targetType] ?? r.targetType} · <span className="text-destructive">{REPORT_REASON[r.reason] ?? r.reason}</span> {r.countryCode ? `· ${r.countryCode}` : ""}
      </p>
      <p className="text-xs text-muted-foreground">
        من {r.reporter?.name ?? "—"} <span dir="ltr">{r.reporter?.loginPhone ?? ""}</span> · <DateText value={r.createdAt} relative />
      </p>
      {r.note ? <p className="rounded bg-muted p-2">{r.note}</p> : null}
      {r.listing ? (
        <p>
          الإعلان: <Link className="underline" href={`/dashboard/used-market/${r.listing.id}`}>{r.listing.reference} — {r.listing.title}</Link>
          {r.listing.hiddenAt ? " (مخفي)" : ""}
        </p>
      ) : null}
      {r.wanted ? <p>إعلان مطلوب: {r.wanted.reference} — {r.wanted.title}{r.wanted.hiddenAt ? " (مخفي)" : ""}</p> : null}
      {r.seller ? (
        <p>
          البائع: <SellerText s={r.seller} /> · بلاغات سابقة: {r.seller.reportsCount}
        </p>
      ) : null}
      {r.status === "OPEN" ? (
        <div className="flex flex-wrap items-center gap-2">
          <Button size="sm" variant="outline" disabled={busy} onClick={() => void resolve("DISMISS", "رفض البلاغ")}>رفض</Button>
          <Button size="sm" variant="outline" disabled={busy} onClick={() => void resolve("NONE", "إغلاق دون إجراء")}>إغلاق دون إجراء</Button>
          {r.listing || r.wanted ? <Button size="sm" variant="destructive" disabled={busy} onClick={() => void resolve("HIDE_CONTENT", "إخفاء المحتوى", true)}>إخفاء المحتوى</Button> : null}
          {r.listing ? <Button size="sm" variant="destructive" disabled={busy} onClick={() => void resolve("MARK_FRAUD", "احتيال: إخفاء الإعلان وإيقاف البائع", true)}>احتيال</Button> : null}
          {r.seller ? <Button size="sm" variant="destructive" disabled={busy} onClick={() => void resolve("MUTE_SELLER", "إيقاف البائع عن النشر", true)}>إيقاف البائع</Button> : null}
          {r.reviews.length ? (
            <>
              <Select value={reviewId} onValueChange={setReviewId}>
                <SelectTrigger size="sm" aria-label="التقييم" className="max-w-56"><SelectValue placeholder="اختر التقييم" /></SelectTrigger>
                <SelectContent>
                  {r.reviews.map((v) => <SelectItem key={v.id} value={v.id}>{`${v.rating}/5`} {v.comment?.slice(0, 30) ?? ""}</SelectItem>)}
                </SelectContent>
              </Select>
              <Button size="sm" variant="outline" disabled={busy || !reviewId} onClick={() => void resolve("HIDE_REVIEW", "إخفاء التقييم")}>إخفاء التقييم</Button>
            </>
          ) : null}
        </div>
      ) : (
        <p className="text-xs text-muted-foreground">الإجراء: {r.action ?? "—"} {r.resolutionNote ? `· ${r.resolutionNote}` : ""}</p>
      )}
    </li>
  );
}

interface WantedRow {
  id: string;
  reference: string;
  title: string;
  description: string | null;
  category: { nameAr: string } | null;
  countryCode: string;
  status: string;
  hiddenAt: string | null;
  notifiedCount: number;
  repliesCount: number;
  createdAt: string;
}

function WantedAds() {
  const [page, setPage] = useState(1);
  const { confirm, confirmDialog } = useConfirm();
  const data = useAsync(() => usedAdminApi.wanted({ page, limit: 30 }) as Promise<{ items: WantedRow[]; total: number }>, [page]);
  const toggle = async (w: WantedRow) => {
    try {
      if (w.hiddenAt) await usedAdminApi.unhideWanted(w.id);
      else {
        const c = await confirm({ title: "إخفاء إعلان مطلوب", confirmLabel: "إخفاء", tone: "destructive", withReason: true, reasonLabel: "السبب" });
        if (!c.confirmed || !c.reason || c.reason.trim().length < 3) return;
        await usedAdminApi.hideWanted(w.id, c.reason.trim());
      }
      data.reload();
    } catch (e) {
      toast.error(apiErrorText(e));
    }
  };
  if (data.error) return <ErrorState error={data.error} onRetry={data.reload} />;
  if (!data.data) return <LoadingState variant="table" />;
  if (!data.data.items.length) return <EmptyState title="لا توجد إعلانات مطلوب" />;
  return (
    <>
      {confirmDialog}
      <ul className="space-y-2">
        {data.data.items.map((w) => (
          <li key={w.id} className="flex items-start justify-between gap-3 rounded-lg border p-3 text-sm">
            <div>
              <p className="font-semibold">{w.reference} — {w.title}</p>
              <p className="text-xs text-muted-foreground">
                {w.category?.nameAr ?? "أي قسم"} · {w.countryCode} · {w.status} · نُبّه {w.notifiedCount} بائعًا · {w.repliesCount} رد · <DateText value={w.createdAt} relative />
              </p>
              {w.description ? <p className="text-xs">{w.description}</p> : null}
            </div>
            <Button size="sm" variant={w.hiddenAt ? "outline" : "destructive"} onClick={() => void toggle(w)}>{w.hiddenAt ? "إظهار" : "إخفاء"}</Button>
          </li>
        ))}
      </ul>
      <Pagination page={page} pageSize={30} total={data.data.total} onPageChange={setPage} />
    </>
  );
}

interface ReviewRow {
  id: string;
  rating: number;
  comment: string | null;
  isPublic: boolean;
  excludedReason: string | null;
  createdAt: string;
  seller: UsedSellerInfo | null;
  buyerName: string | null;
}

function Reviews() {
  const [hidden, setHidden] = useState(false);
  const [page, setPage] = useState(1);
  const data = useAsync(() => usedAdminApi.reviews({ hidden: hidden ? "1" : undefined, page, limit: 30 }) as Promise<{ items: ReviewRow[]; total: number }>, [hidden, page]);
  const toggle = async (r: ReviewRow) => {
    try {
      await usedAdminApi.reviewVisibility(r.id, !r.isPublic);
      data.reload();
    } catch (e) {
      toast.error(apiErrorText(e));
    }
  };
  return (
    <div className="space-y-3">
      <label className="flex items-center gap-2 text-sm">
        <input type="checkbox" checked={hidden} onChange={(e) => { setHidden(e.target.checked); setPage(1); }} /> المخفية فقط
      </label>
      {data.error ? (
        <ErrorState error={data.error} onRetry={data.reload} />
      ) : !data.data ? (
        <LoadingState variant="table" />
      ) : !data.data.items.length ? (
        <EmptyState title="لا توجد تقييمات" />
      ) : (
        <>
          <ul className="space-y-2">
            {data.data.items.map((r) => (
              <li key={r.id} className="flex items-start justify-between gap-3 rounded-lg border p-3 text-sm">
                <div>
                  <p><RatingStars value={r.rating} /> — {r.comment ?? "بدون تعليق"}</p>
                  <p className="text-xs text-muted-foreground">
                    البائع: <SellerText s={r.seller} /> · من {r.buyerName ?? "—"} · <DateText value={r.createdAt} relative />
                    {r.excludedReason ? ` · غير محتسب (${r.excludedReason})` : ""}
                  </p>
                </div>
                <Button size="sm" variant="outline" onClick={() => void toggle(r)}>{r.isPublic ? "إخفاء" : "إظهار"}</Button>
              </li>
            ))}
          </ul>
          <Pagination page={page} pageSize={30} total={data.data.total} onPageChange={setPage} />
        </>
      )}
    </div>
  );
}

function Muted() {
  const data = useAsync(() => usedAdminApi.muted() as Promise<Array<{ userId: string; mutedAt: string; mutedUntil: string | null; muteReason: string | null; seller: UsedSellerInfo | null }>>, []);
  if (data.error) return <ErrorState error={data.error} onRetry={data.reload} />;
  if (!data.data) return <LoadingState variant="table" />;
  if (!data.data.length) return <EmptyState title="لا يوجد بائعون موقوفون" />;
  return (
    <ul className="space-y-2">
      {data.data.map((m) => (
        <li key={m.userId} className="flex items-start justify-between gap-3 rounded-lg border p-3 text-sm">
          <div>
            <p className="font-semibold"><SellerText s={m.seller} /></p>
            <p className="text-xs text-muted-foreground">
              منذ <DateText value={m.mutedAt} /> {m.mutedUntil ? <>حتى <DateText value={m.mutedUntil} /></> : "· دون موعد"} · {m.muteReason ?? ""}
            </p>
          </div>
          <Button
            size="sm"
            variant="outline"
            onClick={() =>
              void usedAdminApi
                .unmute(m.userId)
                .then(() => { toast.success("أُلغي الإيقاف"); data.reload(); })
                .catch((e) => toast.error(apiErrorText(e)))
            }
          >
            إلغاء الإيقاف
          </Button>
        </li>
      ))}
    </ul>
  );
}

interface KpiData {
  newListings: number;
  reveals: number;
  listingsWithReveal: number;
  sold: number;
  soldRate: number | null;
  pendingReview: number;
  openReports: number;
  wantedAds: number;
  wantedReplies: number;
  mutedSellers: number;
  ratings: { count: number; average: number | null };
  byCategory: Array<{ categoryId: string; name: string; count: number }>;
  byCountry: Array<{ countryCode: string; count: number }>;
  byStatus: Record<string, number>;
  perDay: Array<{ date: string; listings: number; reveals: number }>;
}

function Kpis() {
  const [countryCode, setCountryCode] = useState("");
  const [days, setDays] = useState(30);
  const from = new Date(Date.now() - days * 86_400_000).toISOString().slice(0, 10);
  const data = useAsync(() => usedAdminApi.kpis({ from, countryCode: countryCode || undefined }) as Promise<KpiData>, [from, countryCode]);
  const k = data.data;
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2">
        <Select value={String(days)} onValueChange={(v) => setDays(Number(v))}>
          <SelectTrigger aria-label="الفترة" className="w-40"><SelectValue /></SelectTrigger>
          <SelectContent>
            {[7, 30, 90, 365].map((d) => <SelectItem key={d} value={String(d)}>آخر {d} يومًا</SelectItem>)}
          </SelectContent>
        </Select>
        <input className="h-10 rounded border px-3 text-sm" placeholder="الدولة (EG)" maxLength={2} value={countryCode} onChange={(e) => setCountryCode(e.target.value.toUpperCase())} />
      </div>
      {data.error ? <ErrorState error={data.error} onRetry={data.reload} /> : null}
      {!k ? (
        <LoadingState />
      ) : (
        <>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <StatCard label="إعلانات جديدة" value={k.newListings} />
            <StatCard label="مرات كشف الرقم (تواصل)" value={k.reveals} hint={`${k.listingsWithReveal} إعلانًا تلقّى تواصلًا`} />
            <StatCard label="نسبة البيع" value={k.soldRate == null ? "—" : `${k.soldRate}%`} hint={`${k.sold} مُباع`} />
            <StatCard label="بانتظار المراجعة" value={k.pendingReview} />
            <StatCard label="بلاغات مفتوحة" value={k.openReports} />
            <StatCard label="إعلانات مطلوب" value={k.wantedAds} hint={`${k.wantedReplies} رد`} />
            <StatCard label="بائعون موقوفون" value={k.mutedSellers} />
            <StatCard label="التقييمات" value={k.ratings.count} hint={k.ratings.average ? `المتوسط ${k.ratings.average}` : undefined} />
          </div>
          <div className="grid gap-4 md:grid-cols-3">
            <Breakdown title="حسب القسم" rows={k.byCategory.map((r) => [r.name, r.count])} />
            <Breakdown title="حسب الدولة" rows={k.byCountry.map((r) => [r.countryCode, r.count])} />
            <Breakdown title="حسب الحالة (الآن)" rows={Object.entries(k.byStatus).map(([s, n]) => [USED_STATUS[s] ?? s, n])} />
          </div>
          <div className="overflow-x-auto rounded-lg border p-3">
            <p className="mb-2 text-sm font-semibold">يوميًا (إعلانات / تواصل)</p>
            <div className="flex h-32 items-end gap-0.5">
              {k.perDay.map((d) => {
                const max = Math.max(1, ...k.perDay.map((x) => Math.max(x.listings, x.reveals)));
                return (
                  <div key={d.date} className="flex flex-1 items-end gap-px" title={`${d.date}: ${d.listings} / ${d.reveals}`}>
                    <div className="flex-1" style={{ height: `${(d.listings / max) * 100}%`, background: CHART_COLORS[0] }} />
                    <div className="flex-1" style={{ height: `${(d.reveals / max) * 100}%`, background: CHART_COLORS[2] }} />
                  </div>
                );
              })}
            </div>
          </div>
        </>
      )}
    </div>
  );
}

/** OLX-style categories: add, rename, reorder, disable; safety categories hold listings for review. */
function Categories() {
  const data = useAsync(() => usedAdminApi.categories() as Promise<UsedCategoryRow[]>, []);
  const { prompt, dialog: promptDialog } = usePrompt();
  const { confirm, confirmDialog } = useConfirm();
  const [form, setForm] = useState({ slug: "", nameAr: "", nameEn: "", icon: "", safetyCritical: false });
  const [busy, setBusy] = useState(false);
  const act = async (fn: () => Promise<unknown>, done: string) => {
    setBusy(true);
    try {
      await fn();
      toast.success(done);
      data.reload();
    } catch (e) {
      toast.error(apiErrorText(e));
    } finally {
      setBusy(false);
    }
  };
  const rows = data.data ?? [];
  const move = (i: number, d: -1 | 1) => {
    const ids = rows.map((r) => r.id);
    const j = i + d;
    if (j < 0 || j >= ids.length) return;
    [ids[i], ids[j]] = [ids[j], ids[i]];
    void act(() => usedAdminApi.reorderCategories(ids), "حُفظ الترتيب");
  };
  const rename = async (c: UsedCategoryRow) => {
    const nameAr = await prompt({ title: "تعديل اسم القسم", label: "الاسم بالعربية", defaultValue: c.nameAr, required: true, requiredMessage: "الاسم بالعربية مطلوب" });
    if (nameAr === null) return;
    const nameEn = await prompt({ title: "تعديل اسم القسم", label: "الاسم بالإنجليزية", defaultValue: c.nameEn, dir: "ltr" });
    if (nameEn === null) return;
    void act(() => usedAdminApi.updateCategory(c.id, { nameAr, nameEn: nameEn || c.nameEn }), "حُفظ القسم");
  };
  const remove = async (c: UsedCategoryRow) => {
    const { confirmed } = await confirm({ title: `حذف القسم «${c.nameAr}»؟`, description: "لا يمكن التراجع عن هذا الإجراء.", confirmLabel: "حذف", tone: "destructive" });
    if (confirmed) void act(() => usedAdminApi.deleteCategory(c.id), "حُذف القسم");
  };
  if (data.error) return <ErrorState error={data.error} onRetry={data.reload} />;
  if (!data.data) return <LoadingState variant="table" />;
  const inp = "h-10 rounded border border-input bg-card px-3 text-sm";
  return (
    <div className="space-y-4">
      {promptDialog}
      {confirmDialog}
      <p className="text-sm text-muted-foreground">
        أقسام سوق المستعمل كما تظهر للبائع والمشتري (بهذا الترتيب). القسم المعلَّم «قطع أمان» تنتظر إعلاناته موافقة الإدارة قبل النشر (أو تُمنع إذا كانت سياسة الأمان BLOCK). القسم الذي فيه إعلانات لا يُحذف؛ أوقفه بدلًا من ذلك.
      </p>
      <ul className="space-y-2">
        {rows.map((c, i) => (
          <li key={c.id} className={`flex flex-wrap items-center gap-2 rounded-lg border p-3 text-sm ${c.isActive ? "" : "opacity-60"}`}>
            <span className="w-8 text-muted-foreground">{i + 1}</span>
            <span className="min-w-40 flex-1 font-semibold">
              {c.nameAr} <span className="font-normal text-muted-foreground">/ {c.nameEn} · {c.slug} · {c.listingsCount ?? 0} إعلان</span>
            </span>
            <label className="flex items-center gap-1">
              <input type="checkbox" checked={c.safetyCritical} disabled={busy} onChange={(e) => void act(() => usedAdminApi.updateCategory(c.id, { safetyCritical: e.target.checked }), "حُفظ القسم")} />
              قطع أمان
            </label>
            <Button size="sm" variant="outline" disabled={busy || i === 0} onClick={() => move(i, -1)} aria-label="لأعلى">↑</Button>
            <Button size="sm" variant="outline" disabled={busy || i === rows.length - 1} onClick={() => move(i, 1)} aria-label="لأسفل">↓</Button>
            <Button size="sm" variant="outline" disabled={busy} onClick={() => void rename(c)}>تعديل الاسم</Button>
            <Button size="sm" variant="outline" disabled={busy} onClick={() => void act(() => usedAdminApi.updateCategory(c.id, { isActive: !c.isActive }), c.isActive ? "أُوقف القسم" : "فُعّل القسم")}>
              {c.isActive ? "إيقاف" : "تفعيل"}
            </Button>
            {!c.listingsCount ? (
              <Button size="sm" variant="destructive" disabled={busy} onClick={() => void remove(c)}>حذف</Button>
            ) : null}
          </li>
        ))}
      </ul>
      <form
        className="flex flex-wrap items-end gap-2 rounded-lg border p-3"
        onSubmit={(e) => {
          e.preventDefault();
          void act(async () => {
            await usedAdminApi.createCategory({ ...form, icon: form.icon || undefined } as Partial<UsedCategoryRow>);
            setForm({ slug: "", nameAr: "", nameEn: "", icon: "", safetyCritical: false });
          }, "أُضيف القسم");
        }}
      >
        <input className={inp} required placeholder="الاسم بالعربية" value={form.nameAr} onChange={(e) => setForm({ ...form, nameAr: e.target.value })} />
        <input className={inp} required placeholder="Name in English" value={form.nameEn} onChange={(e) => setForm({ ...form, nameEn: e.target.value })} />
        <input className={inp} required dir="ltr" placeholder="slug (machines-motors)" pattern="[a-z0-9]+(-[a-z0-9]+)*" value={form.slug} onChange={(e) => setForm({ ...form, slug: e.target.value.toLowerCase() })} />
        <input className={inp} dir="ltr" placeholder="icon (Ionicons, اختياري)" value={form.icon} onChange={(e) => setForm({ ...form, icon: e.target.value })} />
        <label className="flex items-center gap-1 text-sm">
          <input type="checkbox" checked={form.safetyCritical} onChange={(e) => setForm({ ...form, safetyCritical: e.target.checked })} /> قطع أمان
        </label>
        <Button type="submit" disabled={busy}>إضافة قسم</Button>
      </form>
    </div>
  );
}

function Breakdown({ title, rows }: { title: string; rows: Array<[string, number]> }) {
  return (
    <div className="rounded-lg border p-3 text-sm">
      <p className="mb-2 font-semibold">{title}</p>
      {rows.length ? (
        <ul className="space-y-1">
          {rows.map(([k, v]) => (
            <li key={k} className="flex justify-between"><span>{k}</span><span>{v}</span></li>
          ))}
        </ul>
      ) : (
        <p className="text-muted-foreground">—</p>
      )}
    </div>
  );
}
