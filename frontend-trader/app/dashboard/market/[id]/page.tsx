"use client";

import { SentPill, TweenMoney } from "@/components/portal/tween-money";
import * as React from "react";
import { useParams, useRouter } from "next/navigation";
import { toast } from "react-hot-toast";
import { ChevronDown, ChevronLeft, ChevronRight, EyeOff, Lock, Package, Send, Trash2 } from "lucide-react";

import { RoleGate } from "@/components/RoleGate";
import { DateText, ErrorState, LoadingState, PageHeader, useConfirm } from "@/components/portal";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { RequesterBadge } from "@/components/market/RequesterBadge";
import { ReportButton } from "@/components/market/ReportButton";
import { DeclineDialog, TraderDealCard } from "@/components/market/SellerOps";
import { apiClient } from "@/lib/api/client";
import { getErrorMessage } from "@/lib/api/errors";
import { interpolate, useI18n } from "@/lib/i18n";
import { useManagedMarket } from "@/lib/use-managed-market";
import { formatMoney, localName, placeLabel, type MarketFileRef, type MarketRequest } from "@/lib/market";
import { MarketFileList, OfferFilePicker } from "@/components/market/MarketFiles";
import { UsageMeter } from "@/components/market/UsageMeter";
import { resolveAssetUrl } from "@/lib/asset-url";
import { cn } from "@/lib/utils";
import Link from "next/link";
import { useV11 } from "@/lib/i18n/v11";

/** The storefront, for the catalog item's own page (the id URL redirects to the slug). */
const STOREFRONT = (process.env.NEXT_PUBLIC_CLIENT_URL || "https://montralift.com").replace(/\/+$/, "");

const VALIDITY = [
  { hours: 24, key: "hours24" },
  { hours: 48, key: "hours48" },
  { hours: 72, key: "days3" },
  { hours: 168, key: "days7" },
] as const;

/** One request line's price; an empty price means "not priced" (partial offer). */
interface LineRow {
  price: string;
  alternative: boolean;
  note: string;
  lead: string;
}

const EMPTY_LINE: LineRow = { price: "", alternative: false, note: "", lead: "" };

/** Unit price × quantity over the priced lines, rounded to the currency. */
function sumLines(rows: Record<number, LineRow>, lines: NonNullable<MarketRequest["lines"]>, decimals: number): number {
  const f = 10 ** decimals;
  const total = lines.reduce((s, l) => {
    const p = Number(rows[l.no]?.price);
    return p > 0 ? s + (Math.round(p * f) / f) * l.quantity : s;
  }, 0);
  return Math.round(total * f) / f;
}

export default function MarketRequestPage() {
  return (
    <RoleGate allow={["TRADER"]}>
      <MarketRequestView />
    </RoleGate>
  );
}

/** Rounded to the currency's minor units (a legacy total ÷ quantity can have more). */
const roundTo = (n: number, decimals: number) => Math.round(n * 10 ** decimals) / 10 ** decimals;

function MarketRequestView() {
  const { t, locale } = useI18n();
  const m = t.market;
  const v11 = useV11();
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const { confirm, confirmDialog } = useConfirm();
  const [req, setReq] = React.useState<MarketRequest | null>(null);
  const [error, setError] = React.useState<unknown>(null);
  const [isAgent, setIsAgent] = React.useState<"" | "yes" | "no">("");
  const [origin, setOrigin] = React.useState("");
  const [warranty, setWarranty] = React.useState("");
  const [delivery, setDelivery] = React.useState("");
  const [note, setNote] = React.useState("");
  const [validHours, setValidHours] = React.useState(24);
  const [saving, setSaving] = React.useState(false);
  const [lineRows, setLineRows] = React.useState<Record<number, LineRow>>({});
  const [total, setTotal] = React.useState("");
  const [discountOpen, setDiscountOpen] = React.useState(false);
  const managed = useManagedMarket();
  const [sent, setSent] = React.useState(false);
  const [file, setFile] = React.useState<MarketFileRef | null>(null);
  const [pro, setPro] = React.useState(false);
  const [declining, setDeclining] = React.useState(false);
  // ?deal=1 (the «هل تمت الصفقة؟» notification) opens the deal question at once.
  const [askDeal, setAskDeal] = React.useState(false);
  React.useEffect(() => {
    if (new URLSearchParams(window.location.search).get("deal")) setAskDeal(true);
  }, []);

  const fill = React.useCallback((r: MarketRequest) => {
    const o = r.myOffer;
    if (o && o.status === "ACTIVE") {
      const lr: Record<number, LineRow> = {};
      // A legacy «options» offer on a one-line request: its cheapest price ÷ quantity becomes the unit price.
      const single = (r.lines?.length ?? 1) <= 1;
      if (single && !o.lineItems?.length) {
        const prices = (o.options?.length ? o.options.map((x) => Number(x.price)) : [Number(o.minPrice)]).filter((n) => n > 0);
        if (prices.length) lr[1] = { ...EMPTY_LINE, price: String(roundTo(Math.min(...prices) / Math.max(1, r.lines?.[0]?.quantity ?? r.quantity ?? 1), r.country.currencyDecimals)) };
      }
      for (const i of o.lineItems ?? []) {
        lr[i.line] = { price: String(i.unitPrice), alternative: i.alternative, note: i.note ?? "", lead: i.leadTimeDays != null ? String(i.leadTimeDays) : "" };
      }
      setLineRows(lr);
      setTotal(o.lineItems && o.discount ? String(o.total ?? o.minPrice) : "");
      setDiscountOpen(Boolean(o.lineItems && o.discount));
      setFile(o.attachment ?? null);
      setIsAgent(o.isAgent === true ? "yes" : o.isAgent === false ? "no" : "");
      setOrigin(o.origin ?? "");
      setWarranty(o.warrantyMonths != null ? String(o.warrantyMonths) : "");
      setDelivery(o.deliveryDays != null ? String(o.deliveryDays) : "");
      setNote(o.note ?? "");
      setPro(o.proPrice === true);
    } else if (r.specs?.agentOnly) {
      setIsAgent("yes");
    }
  }, []);

  React.useEffect(() => {
    apiClient
      .getMarketRequest(id)
      .then((r: MarketRequest) => {
        setReq(r);
        fill(r);
      })
      .catch(setError);
  }, [id, fill]);

  if (error) return <ErrorState error={error} />;
  if (!req) return <LoadingState variant="detail" />;

  const cur = req.country.currency;
  // Labels read «ج.م» in Arabic, never the ISO code.
  const curLabel = locale === "ar" && cur === "EGP" ? "ج.م" : cur;
  const offersLabel = (n: number) =>
    interpolate(n === 0 ? m.offersZero : n === 1 ? m.offersOne : n === 2 ? m.offersTwo : n <= 10 ? m.offersFew : n < 100 ? m.offersMany : m.offers, { count: n });
  const sentText = managed ? m.managed.sent : m.sent;
  const step = req.country.currencyDecimals > 0 ? String(10 ** -req.country.currencyDecimals) : "1";
  const open = req.status === "OPEN" && new Date(req.expiresAt) > new Date();
  const hasOffer = req.myOffer?.status === "ACTIVE";
  // Prices by line only (a single-part request is one line); the legacy «options» are no longer sent.
  const lines: NonNullable<MarketRequest["lines"]> = req.lines?.length
    ? req.lines
    : [{ no: 1, kind: "PART", name: req.title, quantity: req.quantity || 1, unit: null, brand: req.brand, partNumber: null, notes: null, images: [], categoryId: null } as NonNullable<MarketRequest["lines"]>[number]];
  const lineMode = lines.length > 1;
  const pricedLines = lines.filter((l) => Number(lineRows[l.no]?.price) > 0);
  const linesTotal = sumLines(lineRows, lines, req.country.currencyDecimals);
  const totalNum = total.trim() ? Number(total) : null;
  const totalError = totalNum != null && (!(totalNum > 0) || totalNum > linesTotal) ? m.lineTotalAboveSum : null;
  const canSend = pricedLines.length > 0 && !totalError;
  // What the customer will see: a valid lower total (bundle discount), else the sum.
  const offerTotal = totalNum != null && totalNum > 0 && totalNum < linesTotal ? totalNum : linesTotal;
  const setLine = (no: number, patch: Partial<LineRow>) => setLineRows((r) => ({ ...r, [no]: { ...(r[no] ?? EMPTY_LINE), ...patch } }));

  const send = async () => {
    setSaving(true);
    try {
      await apiClient.submitMarketOffer(id, {
        lines: pricedLines.map((l) => {
          const r = lineRows[l.no] ?? EMPTY_LINE;
          return {
            line: l.no,
            unitPrice: Number(r.price),
            ...(r.alternative ? { alternative: true } : {}),
            ...(r.note.trim() ? { note: r.note.trim().slice(0, 300) } : {}),
            ...(r.lead !== "" ? { leadTimeDays: Math.min(365, Math.max(0, Math.round(Number(r.lead)) || 0)) } : {}),
          };
        }),
        ...(totalNum != null && totalNum < linesTotal ? { total: totalNum } : {}),
        // Always sent: [] removes the offer file, omitted would keep it (backend PUT rule).
        attachments: file ? [file.url] : [],
        isAgent: isAgent === "" ? undefined : isAgent === "yes",
        origin: origin.trim() || undefined,
        warrantyMonths: warranty !== "" ? Number(warranty) : undefined,
        deliveryDays: delivery !== "" ? Number(delivery) : undefined,
        note: note.trim() || undefined,
        validUntil: new Date(Date.now() + validHours * 3_600_000).toISOString(),
        ...(req.proPriceAllowed ? { proPrice: pro } : {}),
      });
      toast.success(hasOffer ? m.updated : sentText);
      // v7 motion: «تم الإرسال» replaces the button for a moment, then back to the inbox.
      setSent(true);
      window.setTimeout(() => router.push("/dashboard/market"), window.matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : 750);
    } catch (err) {
      // Profit switch: monthly quota of new offers used up (402) → upsell on the plan page.
      if ((err as { response?: { status?: number } })?.response?.status === 402) {
        toast.error(m.quotaTitle);
        router.push("/dashboard/market/plan");
        return;
      }
      toast.error(getErrorMessage(err, t));
    } finally {
      setSaving(false);
    }
  };

  const withdraw = async () => {
    const r = await confirm({ title: m.withdrawConfirm, confirmLabel: m.withdraw, tone: "destructive" });
    if (!r.confirmed) return;
    try {
      await apiClient.withdrawMarketOffer(id);
      toast.success(m.withdrawn);
      router.push("/dashboard/market");
    } catch (err) {
      toast.error(getErrorMessage(err, t));
    }
  };

  // «غير متاح» asks why (DeclineDialog), then hides the request.
  const onDeclined = () => {
    toast.success(m.declined);
    router.push("/dashboard/market");
  };

  const dec = req.country.currencyDecimals;
  const money = (n: number) => formatMoney(n, cur, dec, locale);
  const CARD = "flex flex-col gap-4 rounded-lg bg-card p-4 shadow-1 sm:p-5";
  const CHIP = "rounded-xs bg-divider px-2 py-1 text-xs font-medium text-muted-foreground";
  const choice = (on: boolean) =>
    cn(
      "focus-ring press flex h-11 items-center justify-center rounded-md px-4 text-sm font-semibold",
      on ? "bg-ink text-white" : "bg-card text-foreground shadow-[inset_0_0_0_1.5px_hsl(var(--border-strong))]",
    );
  const contactish = /\d[\d\s()\-]{7,}\d|[\u0660-\u0669]{9,}|@|wa\.me|whatsapp\.com/i.test(note);

  const summary = (
    <section className={CARD} aria-labelledby="req-details">
      <h2 id="req-details" className="m-0 text-base font-bold">{m.details}</h2>
      <RequesterBadge requester={req.requester} />
      {(req.batchSize ?? 1) > 1 ? (
        <span className="w-fit rounded-xs bg-action-soft px-2 py-1 text-xs font-semibold text-action-text">{v11.inBatch(req.batchSize ?? 2)}</span>
      ) : null}
      {/* v11: a catalog-linked request: the part's identity comes from the Montra catalog. */}
      {req.catalogItem ? (
        <div className="flex items-start gap-3 rounded-md bg-surface p-3" aria-label={v11.catalogTitle}>
          {req.catalogItem.image ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={resolveAssetUrl(req.catalogItem.image) ?? req.catalogItem.image} alt="" className="size-16 shrink-0 rounded-sm bg-photo object-contain p-1" />
          ) : (
            <span aria-hidden className="grid size-16 shrink-0 place-items-center rounded-sm bg-card text-muted-foreground">
              <Package className="size-6" strokeWidth={1.5} />
            </span>
          )}
          <div className="flex min-w-0 flex-1 flex-col items-start gap-1">
            <span className="inline-flex items-center gap-1 rounded-full bg-action-soft px-2 py-1 text-xs font-semibold text-action-text">
              <Lock aria-hidden className="size-3" strokeWidth={2} />
              {v11.catalog}
            </span>
            <p className="m-0 line-clamp-2 text-[15px] font-semibold">{req.catalogItem.name}</p>
            <a
              href={`${STOREFRONT}/items/${encodeURIComponent(req.catalogItem.id)}`}
              target="_blank"
              rel="noreferrer"
              className="focus-ring inline-flex min-h-11 items-center text-[13px] font-semibold text-action-text hover:underline"
            >
              {v11.viewInStore}
            </a>
          </div>
        </div>
      ) : null}
      {req.customerNote ? (
        <p className="m-0 whitespace-pre-line text-sm leading-relaxed">
          <span className="font-semibold">{v11.customerNote}: </span>
          {req.customerNote}
        </p>
      ) : null}
      {req.images && req.images.length > 0 && (
        <div className="flex flex-wrap gap-3">
          {req.images.map((src) => (
            <a key={src} href={src} target="_blank" rel="noreferrer" className="focus-ring rounded-sm">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={src} alt="" className="size-24 rounded-sm bg-surface object-cover" />
            </a>
          ))}
        </div>
      )}
      {req.voiceNoteUrl && (
        <div className="flex flex-col gap-2">
          <p className="m-0 text-sm font-medium">{m.voiceNote}</p>
          <audio controls src={resolveAssetUrl(req.voiceNoteUrl) ?? undefined} className="h-11 max-w-full" />
        </div>
      )}
      {req.description && <p className="m-0 whitespace-pre-line text-sm leading-relaxed">{req.description}</p>}
      <div className="flex flex-wrap gap-2">
        {req.category && <span className={CHIP}>{localName({ nameAr: req.category.nameAr, nameEn: req.category.name }, locale)}</span>}
        {req.brand && <span className={CHIP}>{req.brand}</span>}
        {req.quantity > 1 && <span className={CHIP}>{interpolate(m.quantity, { count: req.quantity })}</span>}
        {req.specs?.horsepower && <span className={CHIP}><bdi dir="ltr">{req.specs.horsepower} HP</bdi></span>}
        {req.specs?.speed && <span className={CHIP}>{req.specs.speed}</span>}
        {req.specs?.agentOnly && <span className="rounded-xs bg-signal-soft px-2 py-1 text-xs font-bold text-signal-soft-foreground">{m.agentOnly}</span>}
        {req.specs?.withInstallation && <span className={CHIP}>{m.withInstallation}</span>}
      </div>
      {lineMode && (
        <div className="flex flex-col">
          <p className="m-0 pb-2 text-sm font-medium">{interpolate(m.linesTitle, { count: lines.length })}</p>
          <ul className="m-0 flex list-none flex-col divide-y divide-divider border-t border-divider p-0 text-sm">
            {lines.map((l) => (
              <li key={l.no} className="flex flex-col gap-1 py-2">
                <span className="flex items-baseline gap-2">
                  <span className="tabular text-muted-foreground">{l.no}.</span>
                  <span className="font-medium">{l.name}</span>
                  {l.kind === "SERVICE" && <span className={CHIP}>{m.lineService}</span>}
                </span>
                <span className="text-[13px] text-muted-foreground">
                  {[interpolate(m.lineQty, { count: l.quantity }) + (l.unit ? ` ${l.unit}` : ""), l.brand, l.partNumber, l.notes].filter(Boolean).join(" · ")}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
      {!!req.attachments?.length && (
        <div className="flex flex-col gap-2">
          <p className="m-0 text-sm font-medium">{m.customerFiles}</p>
          <MarketFileList files={req.attachments} />
        </div>
      )}
      {req.batchSiblings?.length ? (
        <div className="flex flex-col gap-2" aria-labelledby="req-siblings">
          <p id="req-siblings" className="m-0 text-sm font-medium">{v11.siblingsTitle}</p>
          <p className="m-0 text-[13px] text-muted-foreground">{v11.siblingsHint}</p>
          <ul className="m-0 flex list-none flex-col divide-y divide-divider border-t border-divider p-0">
            {req.batchSiblings.map((sib) => (
              <li key={sib.id}>
                <Link
                  href={`/dashboard/market/${sib.id}`}
                  className="focus-ring flex min-h-11 items-center justify-between gap-3 py-2 text-sm hover:text-action-text"
                >
                  <span className="flex min-w-0 flex-col">
                    <span className="truncate font-medium">{sib.title}</span>
                    <span className="text-[13px] text-muted-foreground">
                      <bdi dir="ltr" className="tabular">{sib.reference}</bdi> · {v11.qty(sib.quantity)}
                    </span>
                  </span>
                  {locale === "ar" ? (
                    <ChevronLeft aria-hidden className="size-4 shrink-0 text-muted-foreground" />
                  ) : (
                    <ChevronRight aria-hidden className="size-4 shrink-0 text-muted-foreground" />
                  )}
                </Link>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
      <p className="m-0 text-[13px] text-muted-foreground">
        {offersLabel(req.offersCount)} ·{" "}
        {interpolate(m.expires, {
          date: new Date(req.expiresAt).toLocaleString(locale === "ar" ? "ar-EG-u-nu-latn" : "en-US", {
            weekday: "long",
            day: "numeric",
            month: "numeric",
            hour: "numeric",
            minute: "2-digit",
          }),
        })}
      </p>
    </section>
  );

  return (
    <div data-v2 className="flex flex-col gap-6">
      {confirmDialog}
      <PageHeader
        title={req.title}
        backHref="/dashboard/market"
        backLabel={m.title}
        meta={
          <span className="text-sm text-muted-foreground">
            <bdi dir="ltr" className="tabular">{req.reference}</bdi> · {placeLabel(req, locale)} · <DateText value={req.createdAt} relative />
          </span>
        }
      />

      {req.managed ? (
        <Link href={req.thread ? `/dashboard/market/chat/${req.thread.id}` : "/dashboard/market/chat"} className="flex min-h-12 items-center justify-between gap-3 rounded-lg bg-action-soft px-4 py-3 text-sm font-semibold text-action-text">
          <span>{m.managedBanner}</span>
          <span className="flex items-center gap-2">
            {req.thread && req.thread.unread > 0 ? <span className="grid min-w-6 place-items-center rounded-full bg-action px-2 text-xs font-bold text-action-foreground">{req.thread.unread}</span> : null}
            {req.thread ? m.openChat : m.chats}
          </span>
        </Link>
      ) : null}

      {req.myOffer?.contacted && req.myOffer.id ? (
        <TraderDealCard offerId={req.myOffer.id} currency={cur} autoOpen={askDeal} />
      ) : null}

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(380px,440px)] lg:items-start">
        {summary}

        {!open ? (
          <p className="m-0 rounded-lg bg-divider p-4 text-sm">{m.closed}</p>
        ) : (
          <form
            aria-labelledby="offer-title"
            className="flex flex-col gap-5 rounded-lg bg-card p-4 shadow-2 sm:p-5 lg:sticky lg:top-24 lg:max-h-[calc(100dvh-120px)] lg:overflow-y-auto"
            onSubmit={(e) => {
              e.preventDefault();
              if (canSend && !saving) void send();
            }}
          >
            <h2 id="offer-title" className="m-0 text-base font-bold">{hasOffer ? m.editOfferTitle : m.yourOfferTitle}</h2>
            {!hasOffer && <UsageMeter />}

            {/* Line prices as stacked rows: name, price (h-12, LTR), subtotal. */}
            <fieldset className="m-0 flex flex-col gap-3 border-0 p-0">
              <legend className="mb-1 flex flex-col gap-1 p-0">
                <span className="text-sm font-medium">{m.linePricesTitle}</span>
                <span className="text-[13px] text-muted-foreground">{m.linePricesHint}</span>
              </legend>
              <ul className="m-0 flex list-none flex-col divide-y divide-divider p-0">
                {lines.map((l) => {
                  const r = lineRows[l.no] ?? EMPTY_LINE;
                  const sub = Number(r.price) > 0 ? Number(r.price) * l.quantity : null;
                  return (
                    <li key={l.no} className="flex flex-col gap-2 py-3 first:pt-0">
                      <div className="flex items-baseline justify-between gap-3">
                        <span className="min-w-0 text-[15px] font-medium">
                          {lineMode && <span className="tabular text-muted-foreground">{l.no}. </span>}
                          {l.name}
                        </span>
                        <span className="shrink-0 text-[13px] text-muted-foreground">
                          {interpolate(m.lineQty, { count: l.quantity })}
                          {l.unit ? ` ${l.unit}` : ""}
                        </span>
                      </div>
                      <div className="flex items-center gap-3">
                        <Input
                          type="number"
                          inputMode="decimal"
                          min={0}
                          step={step}
                          dir="ltr"
                          aria-label={interpolate(m.lineUnitPrice, { currency: curLabel })}
                          placeholder={m.lineNotPriced}
                          value={r.price}
                          onChange={(e) => setLine(l.no, { price: e.target.value })}
                          className="h-12 flex-1 text-[17px] font-bold tabular"
                        />
                        <span className="flex w-28 shrink-0 flex-col items-end">
                          <span className="text-xs text-muted-foreground">{m.lineSubtotal}</span>
                          <bdi dir="ltr" className="text-sm font-medium tabular">{sub != null ? money(sub) : "—"}</bdi>
                        </span>
                      </div>
                      <details className="group">
                        <summary className="focus-ring flex min-h-11 cursor-pointer list-none items-center gap-1 rounded-xs text-[13px] font-semibold text-action-text [&::-webkit-details-marker]:hidden">
                          <ChevronDown aria-hidden className="size-4 transition-transform duration-200 group-open:rotate-180" strokeWidth={1.75} />
                          {m.lineMore}
                        </summary>
                        <div className="flex flex-col gap-3 pt-2">
                          <div className="flex items-center gap-3">
                            <Input type="number" inputMode="numeric" dir="ltr" min={0} max={365} aria-label={m.lineLead} placeholder={m.lineLead} value={r.lead} onChange={(e) => setLine(l.no, { lead: e.target.value })} className="h-11 w-36 tabular" />
                            <button type="button" role="switch" aria-checked={r.alternative} onClick={() => setLine(l.no, { alternative: !r.alternative })} className={choice(r.alternative)}>
                              {m.lineAlternative}
                            </button>
                          </div>
                          <Input maxLength={300} aria-label={m.lineNote} placeholder={m.lineNote} value={r.note} onChange={(e) => setLine(l.no, { note: e.target.value })} className="h-11" />
                        </div>
                      </details>
                    </li>
                  );
                })}
              </ul>
              <div className="flex items-baseline justify-between gap-3 border-t border-divider pt-3 text-sm">
                <span className="text-muted-foreground">{interpolate(m.lineCoverage, { priced: pricedLines.length, of: lines.length })}</span>
                <span className="font-medium">{interpolate(m.linesSum, { price: money(linesTotal) })}</span>
              </div>
              {discountOpen || total ? (
                <label className="flex flex-col gap-2 text-sm">
                  <span className="font-medium">{interpolate(m.lineTotal, { currency: curLabel })}</span>
                  <Input type="number" inputMode="decimal" min={0} step={step} dir="ltr" placeholder={String(linesTotal || "")} value={total} onChange={(e) => setTotal(e.target.value)} className="h-12 tabular" />
                  <span className={cn("text-xs", totalError ? "text-destructive" : "text-muted-foreground")}>{totalError ?? m.lineTotalHint}</span>
                </label>
              ) : (
                <button type="button" onClick={() => setDiscountOpen(true)} className="focus-ring min-h-11 self-start rounded-xs text-[13px] font-semibold text-action-text">
                  {m.addDiscount}
                </button>
              )}
            </fieldset>

            {/* Agent and validity as choices, not native selects. */}
            <div role="radiogroup" aria-label={m.isAgent} className="flex flex-col gap-2">
              <span className="text-sm font-medium">{m.isAgent}</span>
              <span className="text-[13px] text-muted-foreground">{m.agentHint}</span>
              <div className="grid grid-cols-3 gap-2">
                {([["", m.agentUnset], ["yes", m.agentYes], ["no", m.agentNo]] as const).map(([v, label]) => (
                  <button key={v || "unset"} type="button" role="radio" aria-checked={isAgent === v} onClick={() => setIsAgent(v)} className={choice(isAgent === v)}>
                    {label}
                  </button>
                ))}
              </div>
            </div>
            <div role="radiogroup" aria-label={m.validity} className="flex flex-col gap-2">
              <span className="text-sm font-medium">{m.validity}</span>
              <div className="grid grid-cols-4 gap-2">
                {VALIDITY.map((v) => (
                  <button key={v.hours} type="button" role="radio" aria-checked={validHours === v.hours} onClick={() => setValidHours(v.hours)} className={cn(choice(validHours === v.hours), "px-2")}>
                    {m[v.key]}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-3 lg:grid-cols-1 xl:grid-cols-3">
              <label className="flex flex-col gap-2 text-sm">
                <span className="font-medium">{m.origin}</span>
                <Input maxLength={100} placeholder={m.originPlaceholder} value={origin} onChange={(e) => setOrigin(e.target.value)} className="h-11" />
              </label>
              <label className="flex flex-col gap-2 text-sm">
                <span className="font-medium">{m.warranty}</span>
                <Input type="number" inputMode="numeric" dir="ltr" min={0} max={120} value={warranty} onChange={(e) => setWarranty(e.target.value)} className="h-11 tabular" />
              </label>
              <label className="flex flex-col gap-2 text-sm">
                <span className="font-medium">{m.delivery}</span>
                <Input type="number" inputMode="numeric" dir="ltr" min={0} max={365} placeholder={m.deliveryHint} value={delivery} onChange={(e) => setDelivery(e.target.value)} className="h-11 tabular" />
              </label>
            </div>

            <div className="flex flex-col gap-2">
              <Label htmlFor="offer-note">{m.note}</Label>
              <Textarea id="offer-note" rows={3} maxLength={2000} value={note} onChange={(e) => setNote(e.target.value)} />
              {contactish && <p className="m-0 rounded-md bg-signal-soft px-3 py-2 text-[13px] leading-relaxed text-signal-soft-foreground">{managed ? m.managed.noteHint : m.noteHint}</p>}
            </div>
            <OfferFilePicker file={file} onChange={setFile} />
            {req.proPriceAllowed ? (
              <button
                type="button"
                role="switch"
                aria-checked={pro}
                onClick={() => setPro((v) => !v)}
                className="focus-ring flex min-h-14 w-full items-center gap-3 rounded-md text-start"
              >
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className="flex items-center gap-2 text-sm font-medium">
                    {m.proPrice}
                    <span className="rounded-xs bg-ink px-2 text-xs font-bold text-signal">{m.proBadge}</span>
                  </span>
                  <span className="text-xs text-muted-foreground">{m.proPriceHint}</span>
                </span>
                <span aria-hidden className={cn("relative h-7 w-12 shrink-0 rounded-full transition-colors duration-200", pro ? "bg-action" : "bg-border-strong")}>
                  <span className={cn("absolute top-1 size-5 rounded-full bg-white shadow-1 transition-[inset-inline-start] duration-200", pro ? "start-6" : "start-1")} />
                </span>
              </button>
            ) : null}
            {hasOffer && (
              <p className="m-0 text-xs text-muted-foreground">
                {managed ? m.managed.priceUpdatedNote : m.priceUpdatedNote}
                {req.myOffer?.previousMinPrice != null && (
                  <>
                    {" "}
                    {interpolate(m.previousPrice, { price: formatMoney(req.myOffer.previousMinPrice, req.myOffer.currency, dec, locale) })}
                  </>
                )}
              </p>
            )}

            <p className="m-0 text-center text-xs text-muted-foreground">{managed ? m.managed.reassure : m.reassure}</p>

            {/* Sticky bar (one line, about 72px): the offer total beside the one primary action. */}
            <div className="sticky bottom-0 z-10 -mx-4 -mb-4 flex items-center gap-3 rounded-b-lg bg-card px-4 pb-3 pt-3 shadow-[0_-1px_0_hsl(var(--divider))] sm:-mx-5 sm:-mb-5 sm:px-5">
              <span className="flex min-w-0 shrink-0 flex-col gap-0.5">
                <span className="text-xs text-muted-foreground">{m.totalLabel}</span>
                <span className="price-ltr text-xl font-bold leading-none" aria-live="polite">
                  <TweenMoney value={offerTotal} format={(n) => money(n)} />
                </span>
              </span>
              {sent ? (
                <SentPill label={hasOffer ? m.updated : sentText} />
              ) : (
                <button
                  type="submit"
                  disabled={!canSend || saving}
                  className="focus-ring press flex h-12 min-w-0 flex-1 items-center justify-center gap-2 rounded-md bg-action text-base font-semibold text-action-foreground hover:bg-action-hover disabled:opacity-50"
                >
                  <Send aria-hidden className="size-5 shrink-0 rtl:-scale-x-100" strokeWidth={1.75} />
                  <span className="truncate">{hasOffer ? m.updateOffer : m.sendOfferToCustomer}</span>
                </button>
              )}
            </div>
          </form>
        )}
      </div>

      {open && (
        <div className="flex flex-wrap items-center gap-2">
          {hasOffer ? (
            <button type="button" onClick={() => void withdraw()} className="focus-ring flex min-h-11 items-center gap-2 rounded-md px-3 text-sm font-semibold text-destructive">
              <Trash2 aria-hidden className="size-5" strokeWidth={1.75} />
              {m.withdraw}
            </button>
          ) : (
            <button type="button" onClick={() => setDeclining(true)} className="focus-ring flex min-h-11 items-center gap-2 rounded-md px-3 text-sm font-semibold text-muted-foreground hover:text-foreground">
              <EyeOff aria-hidden className="size-5" strokeWidth={1.75} />
              {m.decline}
            </button>
          )}
          <ReportButton requestId={id} />
        </div>
      )}
      <DeclineDialog requestId={id} open={declining} onOpenChange={setDeclining} onDeclined={onDeclined} />
    </div>
  );
}
