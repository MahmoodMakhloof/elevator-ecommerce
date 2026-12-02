"use client";

import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useState } from "react";
import Link from "next/link";
import { Flag } from "lucide-react";
import { toast } from "react-hot-toast";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { DateText, EmptyState, ErrorState, FilterTabs, LoadingState, PageHeader, Pagination, useConfirm } from "@/components/admin";
import { CountrySelect, useCountries } from "@/components/market/pickers";
import { apiClient } from "@/lib/api/client";
import { apiErrorText } from "@/lib/i18n";
import { flag, money, REPORT_ACTION, REPORT_REASON, REPORT_STATUS, REPORT_TARGET } from "@/lib/market";
import { useAsync } from "@/lib/use-async";

type Tab = "OPEN" | "RESOLVED" | "DISMISSED" | "MUTED";

interface Report {
  id: string;
  reporterSide: "CUSTOMER" | "TRADER";
  targetType: string;
  reason: string;
  note: string | null;
  status: string;
  action: string | null;
  resolutionNote: string | null;
  resolvedAt: string | null;
  countryCode: string | null;
  createdAt: string;
  reporter: { id: string; name: string; loginPhone: string | null; phone: string | null; traderProfile: { id: string; companyName: string } | null } | null;
  request: { id: string; reference: string; title: string; status: string; hiddenAt: string | null } | null;
  offer: { id: string; minPrice: string | number; currency: string; status: string; note: string | null; hiddenAt: string | null } | null;
  trader: { id: string; companyName: string; countryCode: string; rating: number; mutedNow: boolean; reportsCount: number } | null;
  targetUser: { id: string; name: string; loginPhone: string | null } | null;
  reviews: Array<{ id: string; rating: number; comment: string | null; isPublic: boolean }>;
}

interface MutedTrader {
  id: string;
  companyName: string;
  countryCode: string;
  marketMutedAt: string;
  marketMutedUntil: string | null;
  marketMuteReason: string | null;
  user: { name: string; loginPhone: string | null } | null;
}

/** Reports from customers and traders, oldest open first, with the actions that settle them. */
export default function MarketReportsPage() {
  const [tab, setTab] = useState<Tab>("OPEN");
  const [countryCode, setCountryCode] = useState("");
  const [targetType, setTargetType] = useState("");
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(30);
  const countries = useCountries();

  const reports = useAsync(
    () =>
      tab === "MUTED"
        ? Promise.resolve(null)
        : (apiClient.getMarketReports({ status: tab, countryCode: countryCode || undefined, targetType: targetType || undefined, page, limit }) as Promise<{
            items: Report[];
            total: number;
            counts: Record<string, number>;
          }>),
    [tab, countryCode, targetType, page, limit],
  );
  const muted = useAsync(
    () => (tab === "MUTED" ? (apiClient.getMutedTraders(countryCode || undefined) as Promise<MutedTrader[]>) : Promise.resolve(null)),
    [tab, countryCode],
  );
  const counts = reports.data?.counts;

  return (
    <div className="space-y-5">
      <PageHeader
        title="بلاغات السوق المفتوح"
        description="بلاغات العملاء عن العروض والتجار، وبلاغات التجار عن الطلبات والعملاء. عالج المفتوح منها أولًا بأول."
        actions={
          // USED-MARKET: the used market has its own queue (listings, sellers, wanted ads).
          <Button asChild variant="outline" size="sm">
            <Link href="/dashboard/used-market?tab=reports">بلاغات سوق المستعمل</Link>
          </Button>
        }
      />

      <div className="flex flex-wrap items-center justify-between gap-3">
        <FilterTabs
          value={tab}
          onChange={(v) => {
            setTab(v);
            setPage(1);
          }}
          options={[
            { value: "OPEN", label: `مفتوحة${counts ? ` (${counts.OPEN})` : ""}` },
            { value: "RESOLVED", label: "تمت معالجتها" },
            { value: "DISMISSED", label: "مرفوضة" },
            { value: "MUTED", label: "التجار الموقوفون" },
          ]}
        />
        <div className="flex flex-wrap gap-2">
          <div className="w-48">
            <CountrySelect value={countryCode} onChange={(v) => { setCountryCode(v); setPage(1); }} countries={countries} emptyLabel="كل الدول" />
          </div>
          {tab !== "MUTED" && (
            <select
              value={targetType}
              onChange={(e) => { setTargetType(e.target.value); setPage(1); }}
              aria-label="نوع البلاغ"
              className="h-10 rounded border border-input bg-card px-3 text-sm"
            >
              <option value="">كل الأنواع</option>
              {Object.entries(REPORT_TARGET).map(([k, v]) => (
                <option key={k} value={k}>{v}</option>
              ))}
            </select>
          )}
        </div>
      </div>

      {tab === "MUTED" ? (
        muted.error ? (
          <ErrorState error={muted.error} onRetry={muted.reload} />
        ) : !muted.data ? (
          <LoadingState variant="table" />
        ) : !muted.data.length ? (
          <EmptyState icon={<Flag className="size-6" />} title="لا يوجد تجار موقوفون" />
        ) : (
          <MutedList rows={muted.data} onChanged={muted.reload} />
        )
      ) : reports.error ? (
        <ErrorState error={reports.error} onRetry={reports.reload} />
      ) : reports.loading && !reports.data ? (
        <LoadingState variant="table" />
      ) : !reports.data?.items.length ? (
        <EmptyState icon={<Flag className="size-6" />} title={tab === "OPEN" ? "لا توجد بلاغات مفتوحة" : "لا توجد بلاغات"} />
      ) : (
        <>
          <ul className="space-y-3" aria-busy={reports.loading}>
            {reports.data.items.map((r) => (
              <ReportCard key={r.id} report={r} onChanged={reports.reload} />
            ))}
          </ul>
          <Pagination page={page} pageSize={limit} total={reports.data.total} onPageChange={setPage} onPageSizeChange={(s) => { setLimit(s); setPage(1); }} />
        </>
      )}
    </div>
  );
}

function ReportCard({ report: r, onChanged }: { report: Report; onChanged: () => void }) {
  const { confirm, confirmDialog } = useConfirm();
  const [busy, setBusy] = useState(false);
  const [muteUntil, setMuteUntil] = useState("");
  const [reviewId, setReviewId] = useState(r.reviews.find((v) => v.isPublic)?.id ?? "");

  const resolve = async (action: string, title: string, description: string, destructive = false) => {
    const c = await confirm({
      title,
      description,
      confirmLabel: "تأكيد",
      tone: destructive ? "destructive" : "default",
      withReason: true,
      reasonLabel: action === "HIDE_CONTENT" ? "السبب (يراه صاحب المحتوى)" : "ملاحظة (اختياري)",
    });
    if (!c.confirmed) return;
    const note = c.reason?.trim();
    if (note && note.length < 3) {
      toast.error("الملاحظة قصيرة جدًا");
      return;
    }
    setBusy(true);
    try {
      await apiClient.resolveMarketReport(r.id, {
        action,
        note: note || undefined,
        muteUntil: action === "MUTE_TRADER" && muteUntil ? new Date(`${muteUntil}T23:59:59`).toISOString() : undefined,
        reviewId: action === "HIDE_REVIEW" ? reviewId : undefined,
      });
      toast.success("تمت معالجة البلاغ");
      onChanged();
    } catch (e) {
      toast.error(apiErrorText(e));
    } finally {
      setBusy(false);
    }
  };

  const reporterName = r.reporterSide === "TRADER" ? r.reporter?.traderProfile?.companyName ?? r.reporter?.name : r.reporter?.name;
  const canHide = (r.targetType === "OFFER" || r.targetType === "TRADER") ? !!r.offer && !r.offer.hiddenAt : !!r.request && !r.request.hiddenAt;

  return (
    <li className="rounded-lg border p-4 text-sm">
      {confirmDialog}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-1">
          <p className="font-semibold">
            {REPORT_TARGET[r.targetType] ?? r.targetType} · <span className="text-destructive">{REPORT_REASON[r.reason] ?? r.reason}</span>
            {r.countryCode && <span className="ms-2">{flag(r.countryCode)}</span>}
          </p>
          <p className="text-xs text-muted-foreground">
            من {r.reporterSide === "TRADER" ? "التاجر" : "العميل"} {reporterName ?? "—"}{" "}
            <span dir="ltr">{r.reporter?.loginPhone ?? r.reporter?.phone ?? ""}</span> · <DateText value={r.createdAt} relative />
          </p>
          {r.note && <p className="whitespace-pre-line rounded bg-muted/50 p-2">{r.note}</p>}
        </div>
        <span className="rounded-full bg-muted px-3 py-1 text-xs">
          {REPORT_STATUS[r.status] ?? r.status}
          {r.action && r.status !== "OPEN" ? ` · ${REPORT_ACTION[r.action] ?? r.action}` : ""}
        </span>
      </div>

      <div className="mt-3 grid gap-2 md:grid-cols-2">
        {r.request && (
          <div>
            <span className="text-muted-foreground">الطلب: </span>
            <Link href={`/dashboard/part-requests/${r.request.id}`} className="font-medium hover:underline">
              {r.request.title}
            </Link>{" "}
            <span className="text-xs text-muted-foreground">{r.request.reference}</span>
            {r.request.hiddenAt && <span className="ms-2 text-xs text-destructive">مخفي</span>}
          </div>
        )}
        {r.offer && (
          <div>
            <span className="text-muted-foreground">العرض: </span>
            {money(r.offer.minPrice, r.offer.currency)}
            {r.offer.note && <span className="text-xs text-muted-foreground"> — {r.offer.note}</span>}
            {r.offer.hiddenAt && <span className="ms-2 text-xs text-destructive">مخفي</span>}
          </div>
        )}
        {r.trader && (
          <div>
            <span className="text-muted-foreground">التاجر: </span>
            <Link href={`/dashboard/traders/${r.trader.id}`} className="font-medium hover:underline">
              {r.trader.companyName}
            </Link>{" "}
            {flag(r.trader.countryCode)}
            <span className="ms-2 text-xs text-muted-foreground">
              {r.trader.reportsCount} بلاغ{r.trader.mutedNow ? " · موقوف" : ""}
            </span>
          </div>
        )}
        {r.targetUser && (
          <div>
            <span className="text-muted-foreground">العميل: </span>
            {r.targetUser.name} <span dir="ltr" className="text-xs">{r.targetUser.loginPhone ?? ""}</span>
          </div>
        )}
      </div>

      {r.status === "OPEN" ? (
        <div className="mt-4 space-y-3 border-t pt-3">
          <div className="flex flex-wrap gap-2">
            <Button size="sm" variant="outline" disabled={busy} onClick={() => void resolve("DISMISS", "رفض البلاغ؟", "يُغلق البلاغ دون أي إجراء.")}>
              رفض البلاغ
            </Button>
            <Button size="sm" variant="outline" disabled={busy} onClick={() => void resolve("NONE", "إغلاق البلاغ كمُعالج؟", "تمت المعالجة خارج المنصة (اتصال، تحذير…).")}>
              تمت المعالجة
            </Button>
            {canHide && (
              <Button
                size="sm"
                variant="destructive"
                disabled={busy}
                onClick={() =>
                  void resolve(
                    "HIDE_CONTENT",
                    r.targetType === "OFFER" || r.targetType === "TRADER" ? "إخفاء العرض عن العميل؟" : "إخفاء الطلب عن التجار؟",
                    "يبقى المحتوى ظاهرًا لصاحبه مع ملاحظة أنه مخفي بقرار الإشراف.",
                    true,
                  )
                }
              >
                {r.targetType === "OFFER" || r.targetType === "TRADER" ? "إخفاء العرض" : "إخفاء الطلب"}
              </Button>
            )}
          </div>
          {r.trader && !r.trader.mutedNow && (
            <div className="flex flex-wrap items-end gap-2">
              <div className="space-y-1">
                <Label htmlFor={`until-${r.id}`} className="text-xs">إيقاف حتى (اختياري)</Label>
                <Input id={`until-${r.id}`} type="date" dir="ltr" value={muteUntil} onChange={(e) => setMuteUntil(e.target.value)} className="h-9 w-40" />
              </div>
              <Button
                size="sm"
                variant="destructive"
                disabled={busy}
                onClick={() => void resolve("MUTE_TRADER", `إيقاف ${r.trader!.companyName} من السوق؟`, "لن تصله طلبات جديدة ولن يستطيع إرسال عروض.", true)}
              >
                إيقاف التاجر
              </Button>
            </div>
          )}
          {r.reviews.some((v) => v.isPublic) && (
            <div className="flex flex-wrap items-end gap-2">
              <select
                value={reviewId}
                onChange={(e) => setReviewId(e.target.value)}
                aria-label="التقييم"
                className="h-9 max-w-md rounded border border-input bg-card px-2 text-sm"
              >
                {r.reviews
                  .filter((v) => v.isPublic)
                  .map((v) => (
                    <option key={v.id} value={v.id}>
                      {"★".repeat(v.rating)} {v.comment ? `— ${v.comment.slice(0, 60)}` : ""}
                    </option>
                  ))}
              </select>
              <Button
                size="sm"
                variant="destructive"
                disabled={busy || !reviewId}
                onClick={() => void resolve("HIDE_REVIEW", "إخفاء التقييم؟", "لن يُحسب في تقييم التاجر ولن يظهر للعملاء.", true)}
              >
                إخفاء التقييم
              </Button>
            </div>
          )}
        </div>
      ) : (
        (r.resolutionNote || r.resolvedAt) && (
          <p className="mt-3 border-t pt-3 text-xs text-muted-foreground">
            {r.resolvedAt && <DateText value={r.resolvedAt} withTime />} {r.resolutionNote ? `— ${r.resolutionNote}` : ""}
          </p>
        )
      )}
    </li>
  );
}

function MutedList({ rows, onChanged }: { rows: MutedTrader[]; onChanged: () => void }) {
  const [busy, setBusy] = useState<string | null>(null);
  const unmute = async (id: string) => {
    setBusy(id);
    try {
      await apiClient.unmuteTrader(id);
      toast.success("عاد التاجر إلى السوق");
      onChanged();
    } catch (e) {
      toast.error(apiErrorText(e));
    } finally {
      setBusy(null);
    }
  };
  return (
    <div className="overflow-x-auto rounded-lg border">
      <Table className="w-full text-sm">
        <TableHeader className="bg-muted/50 text-xs text-muted-foreground">
          <TableRow>
            <TableHead className="p-3 text-start">التاجر</TableHead>
            <TableHead className="p-3 text-start">منذ</TableHead>
            <TableHead className="p-3 text-start">حتى</TableHead>
            <TableHead className="p-3 text-start">السبب</TableHead>
            <TableHead className="p-3" />
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.map((t) => (
            <TableRow key={t.id} className="border-t">
              <TableCell className="p-3">
                <Link href={`/dashboard/traders/${t.id}`} className="font-semibold hover:underline">{t.companyName}</Link> {flag(t.countryCode)}
                <div className="text-xs text-muted-foreground" dir="ltr">{t.user?.loginPhone ?? ""}</div>
              </TableCell>
              <TableCell className="p-3"><DateText value={t.marketMutedAt} /></TableCell>
              <TableCell className="p-3">{t.marketMutedUntil ? <DateText value={t.marketMutedUntil} /> : "بدون موعد"}</TableCell>
              <TableCell className="p-3">{t.marketMuteReason ?? "—"}</TableCell>
              <TableCell className="p-3 text-end">
                <Button size="sm" variant="outline" disabled={busy === t.id} onClick={() => void unmute(t.id)}>إلغاء الإيقاف</Button>
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}
