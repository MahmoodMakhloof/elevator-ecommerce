"use client";

import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useState } from "react";
import { FileText, Loader2 } from "lucide-react";

import { apiClient } from "@/lib/api/client";
import { useAsync } from "@/lib/use-async";
import { usedAdminApi } from "@/lib/used-market";
import { flag, money, PART_REQUEST_STATUS, place, PRO_TYPE } from "@/lib/market";
import { DateText, ErrorState, LoadingState, PageHeader, Section } from "@/components/admin";
import { DEAL_OUTCOME_AR } from "@/lib/market-complete";
import { HiddenBanner, OfferModerationButton, RequestModerationBar } from "@/components/market/request-moderation";
import { fullImageUrl } from "@/lib/content";
import { TRADER_DEAL_AR, declineReasonText, reportsDisagree, traderReportOf, type RevealWithReport, type TraderDealReport } from "@/lib/seller-ops";

interface Detail {
  id: string;
  reference: string;
  title: string;
  description: string | null;
  images: string[] | null;
  voiceNoteUrl: string | null;
  brand: string | null;
  quantity: number;
  status: string;
  countryCode: string;
  categoryId: string | null;
  city: string | null;
  createdAt: string;
  expiresAt: string;
  hiddenAt: string | null;
  hiddenReason: string | null;
  redispatchedAt: string | null;
  /** Auto-widening (open-market scheduler): how many steps ran and when the last one did. */
  widenSteps?: number;
  widenedAt?: string | null;
  region: { nameAr: string } | null;
  country: { nameAr: string; currency: string; currencyDecimals: number };
  category: { name: string; nameAr: string | null } | null;
  /** Always set (a request from before lines reads as one line). */
  lines: RequestLine[];
  lineCount: number;
  attachments: MarketFile[];
  user: { name: string; loginPhone: string | null; phone: string | null; proType: string | null; proCompanyName: string | null };
  /** «هل اشتريت؟» answer (deal confirmation), and when the no-response rescue ran. */
  deal?: { outcome: string; traderId: string | null; amount: number | null; currency: string | null; answeredAt: string; sellerName?: string | null } | null;
  rescueAt?: string | null;
  acceptUsed?: boolean;
  /** Quote cart (v11): requests sent together share a batch; the other requests of it. */
  batchId?: string | null;
  batchSize?: number;
  batchSiblings?: Array<{ id: string; reference: string; title: string; quantity: number; status: string; offersCount: number; storeItemId: string | null; hiddenAt: string | null }>;
  /** The store catalog item the request came from (title, description and catalog photos are locked to it). */
  storeItemId?: string | null;
  catalogItem?: { id: string; name: string; image: string | null } | null;
  /** The customer's own note on a catalog-linked request. */
  customerNote?: string | null;
  offers: Array<{
    id: string;
    options: Array<{ label: string; price: number }>;
    lineItems: OfferLine[] | null;
    attachment: MarketFile | null;
    total: number;
    linesSum: number | null;
    discount: number;
    coverage: { priced: number; of: number; full: boolean };
    currency: string;
    status: string;
    createdAt: string;
    hiddenAt: string | null;
    hiddenReason: string | null;
    trader: { id: string; companyName: string; countryCode: string };
    reveals: RevealWithReport[];
    reviews: Array<{ rating: number; comment: string | null }>;
  }>;
  dispatches: Array<{
    id: string;
    createdAt: string;
    pushSentAt: string | null;
    seenAt: string | null;
    whatsappAt: string | null;
    declinedAt: string | null;
    /** OUT_OF_STOCK | NOT_MY_CATEGORY | PRICE_UNKNOWN | OTHER (null: declined without a reason). */
    declineReason?: string | null;
    declineNote?: string | null;
    invitedById?: string | null;
    trader: { id: string; companyName: string };
  }>;
}

interface MarketFile {
  url: string;
  name: string;
  size: number;
  mime: string;
}
interface RequestLine {
  no: number;
  kind: "PART" | "SERVICE";
  name: string;
  quantity: number;
  unit: string | null;
  brand: string | null;
  partNumber: string | null;
  notes: string | null;
  images: string[];
}
interface OfferLine {
  line: number;
  unitPrice: number;
  quantity: number;
  subtotal: number;
  alternative: boolean;
  note: string | null;
  leadTimeDays: number | null;
}

/** The trader's own «هل تمت الصفقة؟» answer, beside the customer's. */
function TraderReport({ report, currency, dec, disagree }: { report: TraderDealReport; currency: string; dec: number; disagree?: boolean }) {
  if (!report.outcome) {
    return <span className="text-muted-foreground">{report.asked ? "سُئل التاجر عن الصفقة ولم يُجب بعد" : "لم يُسأل التاجر عن الصفقة بعد"}</span>;
  }
  return (
    <span className={report.outcome === "SOLD" ? "font-semibold text-success" : "font-semibold text-muted-foreground"}>
      تقرير التاجر: {TRADER_DEAL_AR[report.outcome] ?? report.outcome}
      {report.amount != null ? ` · ${money(report.amount, currency, dec)}` : ""}
      {report.reportedAt && (
        <span className="font-normal text-muted-foreground">
          {" "}
          (<DateText value={report.reportedAt} relative />)
        </span>
      )}
      {disagree && <span className="ms-2 rounded-full bg-warning-soft px-2 py-0.5 text-xs text-warning-text">يخالف إجابة العميل</span>}
    </span>
  );
}

/** Private market files (Excel/PDF/…): each click asks for a 5-minute link. */
function Files({ files }: { files: MarketFile[] }) {
  const [busy, setBusy] = useState<string | null>(null);
  if (!files.length) return null;
  return (
    <ul className="space-y-1">
      {files.map((f) => (
        <li key={f.url}>
          <button
            type="button"
            className="flex items-center gap-2 text-sm text-primary hover:underline"
            onClick={async () => {
              setBusy(f.url);
              try {
                window.open(await usedAdminApi.fileLink(f.url), "_blank", "noopener");
              } finally {
                setBusy(null);
              }
            }}
          >
            {busy === f.url ? <Loader2 className="size-4 animate-spin" /> : <FileText className="size-4" />}
            <span className="truncate">{f.name}</span>
            <span className="text-xs text-muted-foreground" dir="ltr">{Math.max(1, Math.round(f.size / 1024))} KB</span>
          </button>
        </li>
      ))}
    </ul>
  );
}

/** One request: who it reached, who saw it, who answered and who was contacted. */
export default function PartRequestDetailPage() {
  const { id } = useParams<{ id: string }>();
  const { data, error, loading, reload } = useAsync(() => apiClient.getPartRequest(id) as Promise<Detail>, [id]);
  // ?invite=1 (no-response rescue alert): open the invite dialog right away.
  const [openInvite, setOpenInvite] = useState(false);
  useEffect(() => {
    setOpenInvite(new URLSearchParams(window.location.search).get("invite") === "1");
  }, []);

  if (error) return <ErrorState error={error} onRetry={reload} />;
  if (loading || !data) return <LoadingState variant="detail" />;
  const r = data;
  const dec = r.country.currencyDecimals;
  // The trader the customer named (BOUGHT) and that trader's own report.
  const namedOffer = r.deal?.traderId ? r.offers.find((o) => o.trader.id === r.deal!.traderId) : undefined;
  const namedReport = namedOffer ? traderReportOf(namedOffer.reveals) : null;
  const namedDisagree = !!namedOffer && reportsDisagree(r.deal?.outcome, r.deal?.traderId, namedOffer.trader.id, namedReport);

  return (
    <div className="space-y-5">
      <PageHeader
        title={r.title}
        backHref="/dashboard/part-requests"
        description={`${r.reference} · ${flag(r.countryCode)} ${place(r)} · ${PART_REQUEST_STATUS[r.status] ?? r.status}`}
        actions={<RequestModerationBar key={openInvite ? "invite" : "bar"} request={r} onChanged={reload} openInvite={openInvite} />}
      />

      {(r.rescueAt || r.acceptUsed || r.deal || namedReport?.outcome) && (
        <div className="flex flex-wrap gap-2 text-xs">
          {r.rescueAt && (
            <span className="rounded-full bg-warning-soft px-2 py-0.5 text-warning-text">
              بلا عروض: أُرسل تنبيه الإنقاذ <DateText value={r.rescueAt} withTime />
            </span>
          )}
          {r.acceptUsed && <span className="rounded-full bg-muted px-2 py-0.5">يقبل قطعًا مستعملة</span>}
          {r.deal && (
            <span className={`rounded-full px-2 py-0.5 ${r.deal.outcome === "BOUGHT" ? "bg-success-soft text-success" : "bg-muted"}`}>
              إجابة العميل: {DEAL_OUTCOME_AR[r.deal.outcome] ?? r.deal.outcome}
              {r.deal.traderId ? ` — ${r.offers.find((o) => o.trader.id === r.deal!.traderId)?.trader.companyName ?? ""}` : ""}
              {r.deal.outcome === "BOUGHT_ELSEWHERE" && r.deal.sellerName ? ` — من: ${r.deal.sellerName}` : ""}
              {r.deal.amount != null ? ` · ${money(r.deal.amount, r.deal.currency ?? r.country.currency, dec)}` : ""}
            </span>
          )}
          {namedReport?.outcome && (
            <span className={`rounded-full px-2 py-0.5 ${namedReport.outcome === "SOLD" ? "bg-success-soft text-success" : "bg-muted"}`}>
              تقرير التاجر: {TRADER_DEAL_AR[namedReport.outcome] ?? namedReport.outcome}
              {namedReport.amount != null ? ` · ${money(namedReport.amount, r.country.currency, dec)}` : ""}
            </span>
          )}
          {namedDisagree && <span className="rounded-full bg-warning-soft px-2 py-0.5 text-warning-text">إجابتا العميل والتاجر مختلفتان</span>}
        </div>
      )}

      <HiddenBanner hiddenAt={r.hiddenAt} reason={r.hiddenReason} what="الطلب" />

      <Section title="الطلب">
        <div className="space-y-3 text-sm">
          <p>
            <span className="font-semibold">{r.user.name}</span> · <span dir="ltr">{r.user.loginPhone ?? r.user.phone}</span>
            {r.user.proType && (
              <span className="ms-2 text-success">
                {PRO_TYPE[r.user.proType]} موثّق{r.user.proCompanyName ? ` (${r.user.proCompanyName})` : ""}
              </span>
            )}
          </p>
          {r.images?.length ? (
            <div className="flex flex-wrap gap-2">
              {r.images.map((src) => (
                <a key={src} href={src} target="_blank" rel="noreferrer">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={src} alt="" className="size-24 rounded-md border object-cover" />
                </a>
              ))}
            </div>
          ) : null}
          {r.voiceNoteUrl && <audio controls src={fullImageUrl(r.voiceNoteUrl) ?? undefined} className="h-10" />}
          {r.storeItemId && (
            <p>
              <span className="rounded-full bg-muted px-2 py-0.5 text-xs">من كتالوج مونترا</span>{" "}
              <Link href={`/dashboard/items/${r.storeItemId}`} className="text-primary hover:underline">
                {r.catalogItem?.name ?? "المنتج محذوف من الكتالوج"}
              </Link>
            </p>
          )}
          {r.description && <p className="whitespace-pre-line">{r.description}</p>}
          {r.customerNote && (
            <p className="whitespace-pre-line">
              <span className="font-semibold">ملاحظة العميل: </span>
              {r.customerNote}
            </p>
          )}
          <p className="text-muted-foreground">
            {r.category ? `${r.category.nameAr || r.category.name} · ` : "بدون قسم · "}
            {r.brand ? `${r.brand} · ` : ""}الكمية {r.quantity} · أُنشئ <DateText value={r.createdAt} withTime /> · ينتهي <DateText value={r.expiresAt} withTime />
          </p>
          {r.attachments?.length ? (
            <div className="space-y-1">
              <p className="font-semibold">ملفات العميل ({r.attachments.length})</p>
              <Files files={r.attachments} />
            </div>
          ) : null}
        </div>
      </Section>

      {r.batchId && (
        <Section title={`ضمن طلب من ${r.batchSize ?? (r.batchSiblings?.length ?? 0) + 1} قطع`}>
          {r.batchSiblings?.length ? (
            <ul className="divide-y text-sm">
              {r.batchSiblings.map((b) => (
                <li key={b.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                  <Link href={`/dashboard/part-requests/${b.id}`} className="min-w-0 truncate text-primary hover:underline">
                    <span dir="ltr">{b.reference}</span> · {b.title}
                  </Link>
                  <span className="text-xs text-muted-foreground">
                    الكمية <span dir="ltr">{b.quantity}</span> · {PART_REQUEST_STATUS[b.status] ?? b.status} · العروض <span dir="ltr">{b.offersCount}</span>
                    {b.storeItemId ? " · من الكتالوج" : ""}
                    {b.hiddenAt ? " · مخفي" : ""}
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-muted-foreground">لا توجد طلبات أخرى في هذه الدفعة.</p>
          )}
        </Section>
      )}

      {r.lines?.length > 1 && (
        <Section title={`البنود (${r.lines.length})`}>
          <Table className="w-full text-sm">
            <TableHeader className="text-xs text-muted-foreground">
              <TableRow>
                <TableHead className="py-2 text-start">#</TableHead>
                <TableHead className="py-2 text-start">البند</TableHead>
                <TableHead className="py-2 text-start">النوع</TableHead>
                <TableHead className="py-2 text-start">الكمية</TableHead>
                <TableHead className="py-2 text-start">الماركة / رقم القطعة</TableHead>
                <TableHead className="py-2 text-start">ملاحظات</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {r.lines.map((l) => (
                <TableRow key={l.no} className="border-t">
                  <TableCell className="py-2">{l.no}</TableCell>
                  <TableCell className="py-2">
                    {l.name}
                    {l.images?.length ? (
                      <span className="mt-1 flex gap-1">
                        {l.images.map((src) => (
                          <a key={src} href={src} target="_blank" rel="noreferrer">
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img src={src} alt="" className="size-10 rounded border object-cover" />
                          </a>
                        ))}
                      </span>
                    ) : null}
                  </TableCell>
                  <TableCell className="py-2">{l.kind === "SERVICE" ? "خدمة" : "قطعة"}</TableCell>
                  <TableCell className="py-2" dir="ltr">{l.quantity}{l.unit ? ` ${l.unit}` : ""}</TableCell>
                  <TableCell className="py-2">{[l.brand, l.partNumber].filter(Boolean).join(" · ") || "—"}</TableCell>
                  <TableCell className="py-2 text-muted-foreground">{l.notes || "—"}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </Section>
      )}

      <Section title={`العروض (${r.offers.length})`}>
        {r.offers.length === 0 ? (
          <p className="text-sm text-muted-foreground">لا توجد عروض بعد.</p>
        ) : (
          <ul className="divide-y">
            {r.offers.map((o) => (
              <li key={o.id} className="flex flex-wrap items-start justify-between gap-3 py-3 text-sm">
                <div>
                  <p className="font-semibold">
                    <Link href={`/dashboard/traders/${o.trader.id}`} className="hover:underline">
                      {o.trader.companyName}
                    </Link>{" "}
                    {o.trader.countryCode !== r.countryCode && flag(o.trader.countryCode)}
                    {o.hiddenAt && <span className="ms-2 text-xs font-semibold text-destructive">مخفي{o.hiddenReason ? `: ${o.hiddenReason}` : ""}</span>}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    <DateText value={o.createdAt} relative /> · {o.status}
                    {o.reveals.length > 0 && <span className="ms-2 font-semibold text-success">تواصل معه العميل</span>}
                    {o.reviews[0] && <span className="ms-2">تقييم {o.reviews[0].rating}/5</span>}
                  </p>
                  {(() => {
                    const report = traderReportOf(o.reveals);
                    return report ? (
                      <p className="mt-1 text-xs">
                        <TraderReport report={report} currency={r.country.currency} dec={dec} disagree={reportsDisagree(r.deal?.outcome, r.deal?.traderId, o.trader.id, report)} />
                      </p>
                    ) : null;
                  })()}
                </div>
                <div className="text-end">
                  <OfferModerationButton offer={o} onChanged={reload} />
                  {o.lineItems?.length ? (
                    <div>
                      <span className="font-semibold">{money(o.total, o.currency, dec)}</span>
                      <span className="block text-xs text-muted-foreground">
                        سعّر {o.coverage.priced} من {o.coverage.of} بند
                        {o.discount > 0 && o.linesSum != null ? ` · مجموع البنود ${money(o.linesSum, o.currency, dec)} · خصم ${money(o.discount, o.currency, dec)}` : ""}
                      </span>
                    </div>
                  ) : (
                    // Older offers (legacy per-offer «options», deprecated): one price, the total.
                    <div>
                      <span className="font-semibold">{money(o.total, o.currency, dec)}</span>
                      {o.options?.length > 1 && <span className="block text-xs text-muted-foreground">عرض قديم بعدة أسعار؛ المعروض أقلها</span>}
                    </div>
                  )}
                </div>
                {o.lineItems?.length ? (
                  <Table className="w-full text-xs">
                    <TableHeader className="text-muted-foreground">
                      <TableRow>
                        <TableHead className="py-1 text-start">البند</TableHead>
                        <TableHead className="py-1 text-start">سعر الوحدة</TableHead>
                        <TableHead className="py-1 text-start">الإجمالي</TableHead>
                        <TableHead className="py-1 text-start">التوريد</TableHead>
                        <TableHead className="py-1 text-start">ملاحظة</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {o.lineItems.map((li) => {
                        const line = r.lines.find((l) => l.no === li.line);
                        return (
                          <TableRow key={li.line} className="border-t">
                            <TableCell className="py-1">
                              {li.line}. {line?.name ?? "—"} × {li.quantity}
                              {li.alternative && <span className="ms-1 text-warning-text">(بديل)</span>}
                            </TableCell>
                            <TableCell className="py-1">{money(li.unitPrice, o.currency, dec)}</TableCell>
                            <TableCell className="py-1">{money(li.subtotal, o.currency, dec)}</TableCell>
                            <TableCell className="py-1">{li.leadTimeDays != null ? `${li.leadTimeDays} يوم` : "—"}</TableCell>
                            <TableCell className="py-1 text-muted-foreground">{li.note || "—"}</TableCell>
                          </TableRow>
                        );
                      })}
                    </TableBody>
                  </Table>
                ) : null}
                {o.attachment && (
                  <div className="w-full">
                    <Files files={[o.attachment]} />
                  </div>
                )}
              </li>
            ))}
          </ul>
        )}
      </Section>

      <Section title={`التجار الذين وصلهم الطلب (${r.dispatches.length})`}>
        <p className="mb-2 text-sm text-muted-foreground" data-testid="admin-request-reach">
          أُرسل إلى {r.dispatches.length} تاجر · فتحه {r.dispatches.filter((d) => d.seenAt).length} · {r.offers.filter((o) => (o as { status?: string }).status === "ACTIVE").length} عرض فعّال
          {r.widenSteps ? (
            <>
              {" · "}
              وُسّع {r.widenSteps} مرة، آخرها <DateText value={r.widenedAt ?? r.redispatchedAt ?? r.createdAt} />
            </>
          ) : null}
        </p>
        {r.dispatches.length === 0 ? (
          <p className="text-sm text-warning-text">لم يصل الطلب لأي تاجر — لا يوجد تاجر نشط اختار هذا القسم في هذه الدولة.</p>
        ) : (
          <Table className="w-full text-sm">
            <TableHeader className="text-xs text-muted-foreground">
              <TableRow>
                <TableHead className="py-2 text-start">التاجر</TableHead>
                <TableHead className="py-2 text-start">إشعار التطبيق</TableHead>
                <TableHead className="py-2 text-start">واتساب</TableHead>
                <TableHead className="py-2 text-start">فتح الطلب</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {r.dispatches.map((d) => (
                <TableRow key={d.id} className="border-t">
                  <TableCell className="py-2">
                    {d.trader.companyName}
                    {d.invitedById && <span className="ms-2 text-xs text-primary">(دعوة من الإدارة)</span>}
                    {d.declinedAt && (
                      <span className="ms-2 text-xs text-muted-foreground">
                        (اعتذر: {declineReasonText(d.declineReason)})
                      </span>
                    )}
                    {d.declinedAt && d.declineNote && <span className="block text-xs text-muted-foreground">«{d.declineNote}»</span>}
                  </TableCell>
                  <TableCell className="py-2">{d.pushSentAt ? <DateText value={d.pushSentAt} relative /> : "—"}</TableCell>
                  <TableCell className="py-2">{d.whatsappAt ? <DateText value={d.whatsappAt} relative /> : "—"}</TableCell>
                  <TableCell className="py-2">{d.seenAt ? <DateText value={d.seenAt} relative /> : "—"}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </Section>
    </div>
  );
}
