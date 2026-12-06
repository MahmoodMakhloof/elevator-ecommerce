"use client";

import { SentPill, TweenMoney } from "@/components/portal/tween-money";
import * as React from "react";
import { useParams, useRouter } from "next/navigation";
import { toast } from "react-hot-toast";
import { EyeOff, Send, Trash2 } from "lucide-react";

import { RoleGate } from "@/components/RoleGate";
import { DateText, ErrorState, LoadingState, PageHeader, Section, useConfirm } from "@/components/portal";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { RequesterBadge } from "@/components/market/RequesterBadge";
import { ReportButton } from "@/components/market/ReportButton";
import { apiClient } from "@/lib/api/client";
import { getErrorMessage } from "@/lib/api/errors";
import { interpolate, useI18n } from "@/lib/i18n";
import { flag, formatMoney, localName, placeLabel, type MarketFileRef, type MarketRequest } from "@/lib/market";
import { MarketFileList, OfferFilePicker } from "@/components/market/MarketFiles";
import { UsageMeter } from "@/components/market/UsageMeter";
import { resolveAssetUrl } from "@/lib/asset-url";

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
  const [sent, setSent] = React.useState(false);
  const [file, setFile] = React.useState<MarketFileRef | null>(null);
  const [pro, setPro] = React.useState(false);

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
      toast.success(hasOffer ? m.updated : m.sent);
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

  const decline = async () => {
    try {
      await apiClient.declineMarketRequest(id);
      toast.success(m.declined);
      router.push("/dashboard/market");
    } catch (err) {
      toast.error(getErrorMessage(err, t));
    }
  };

  return (
    <div className="space-y-5">
      {confirmDialog}
      <PageHeader
        title={req.title}
        backHref="/dashboard/market"
        backLabel={m.title}
        meta={
          <span className="text-sm text-muted-foreground">
            {req.reference} · {flag(req.countryCode)} {placeLabel(req, locale)} · <DateText value={req.createdAt} relative />
          </span>
        }
      />

      <Section title={m.details}>
        <div className="space-y-4">
          <RequesterBadge requester={req.requester} />
          {req.images && req.images.length > 0 && (
            <div className="flex flex-wrap gap-3">
              {req.images.map((src) => (
                <a key={src} href={src} target="_blank" rel="noreferrer">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={src} alt="" className="size-28 rounded-md border object-cover" />
                </a>
              ))}
            </div>
          )}
          {req.voiceNoteUrl && (
            <div className="space-y-1">
              <p className="text-sm font-medium">{m.voiceNote}</p>
              <audio controls src={resolveAssetUrl(req.voiceNoteUrl) ?? undefined} className="h-10 max-w-full" />
            </div>
          )}
          {req.description && <p className="whitespace-pre-line text-sm">{req.description}</p>}
          <div className="flex flex-wrap gap-2 text-xs">
            {req.category && <span className="rounded-full border px-2 py-0.5">{localName({ nameAr: req.category.nameAr, nameEn: req.category.name }, locale)}</span>}
            {req.brand && <span className="rounded-full border px-2 py-0.5">{req.brand}</span>}
            {req.quantity > 1 && <span className="rounded-full border px-2 py-0.5">{interpolate(m.quantity, { count: req.quantity })}</span>}
            {req.specs?.horsepower && <span className="rounded-full border px-2 py-0.5">{req.specs.horsepower} HP</span>}
            {req.specs?.speed && <span className="rounded-full border px-2 py-0.5">{req.specs.speed}</span>}
            {req.specs?.agentOnly && <span className="rounded-full border border-amber-400 px-2 py-0.5 font-semibold">{m.agentOnly}</span>}
            {req.specs?.withInstallation && <span className="rounded-full border px-2 py-0.5">{m.withInstallation}</span>}
          </div>
          {lineMode && (
            <div className="overflow-x-auto rounded-md border">
              <p className="border-b bg-muted/40 px-3 py-2 text-sm font-medium">{interpolate(m.linesTitle, { count: lines.length })}</p>
              <ul className="divide-y text-sm">
                {lines.map((l) => (
                  <li key={l.no} className="flex flex-wrap items-baseline gap-x-2 px-3 py-2">
                    <span className="text-muted-foreground">{l.no}.</span>
                    <span className="font-medium">{l.name}</span>
                    {l.kind === "SERVICE" && <span className="rounded bg-muted px-1.5 text-xs">{m.lineService}</span>}
                    <span className="text-xs text-muted-foreground">
                      {[interpolate(m.lineQty, { count: l.quantity }) + (l.unit ? ` ${l.unit}` : ""), l.brand, l.partNumber, l.notes].filter(Boolean).join(" · ")}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          )}
          {!!req.attachments?.length && (
            <div className="space-y-1.5">
              <p className="text-sm font-medium">{m.customerFiles}</p>
              <MarketFileList files={req.attachments} />
            </div>
          )}
          <p className="text-xs text-muted-foreground">
            {interpolate(m.offers, { count: req.offersCount })} · {interpolate(m.expires, { date: new Date(req.expiresAt).toLocaleString(locale === "ar" ? "ar-EG-u-nu-latn" : "en-US") })}
          </p>
        </div>
      </Section>

      {!open ? (
        <p className="rounded-lg border bg-muted/40 p-4 text-sm">{m.closed}</p>
      ) : (
        <Section title={hasOffer ? m.editOfferTitle : m.yourOfferTitle}>
          <form
            className="space-y-5"
            onSubmit={(e) => {
              e.preventDefault();
              if (canSend && !saving) void send();
            }}
          >
            {!hasOffer && <UsageMeter />}
            {(
              <div className="space-y-3">
                <div>
                  <Label>{m.linePricesTitle}</Label>
                  <p className="text-xs text-muted-foreground">{m.linePricesHint}</p>
                </div>
                <div className="overflow-x-auto rounded-md border">
                  <table className="w-full min-w-[640px] text-sm">
                    <tbody className="divide-y">
                      {lines.map((l) => {
                        const r = lineRows[l.no] ?? EMPTY_LINE;
                        const sub = Number(r.price) > 0 ? Number(r.price) * l.quantity : null;
                        return (
                          <tr key={l.no} className="align-top">
                            <td className="w-1/3 px-3 py-2">
                              <span className="font-medium">
                                {l.no}. {l.name}
                              </span>
                              <p className="text-xs text-muted-foreground">{interpolate(m.lineQty, { count: l.quantity })}{l.unit ? ` ${l.unit}` : ""}</p>
                            </td>
                            <td className="px-2 py-2">
                              <Input
                                type="number"
                                inputMode="decimal"
                                min={0}
                                step={step}
                                dir="ltr"
                                aria-label={interpolate(m.lineUnitPrice, { currency: cur })}
                                placeholder={m.lineNotPriced}
                                value={r.price}
                                onChange={(e) => setLine(l.no, { price: e.target.value })}
                              />
                              {sub != null && (
                                <p className="mt-1 text-xs text-muted-foreground" dir="ltr">
                                  = {formatMoney(sub, cur, req.country.currencyDecimals, locale)}
                                </p>
                              )}
                            </td>
                            <td className="w-24 px-2 py-2">
                              <Input type="number" min={0} max={365} aria-label={m.lineLead} placeholder={m.lineLead} value={r.lead} onChange={(e) => setLine(l.no, { lead: e.target.value })} />
                            </td>
                            <td className="px-2 py-2">
                              <label className="mb-1 flex items-center gap-1.5 text-xs">
                                <input type="checkbox" checked={r.alternative} onChange={(e) => setLine(l.no, { alternative: e.target.checked })} />
                                {m.lineAlternative}
                              </label>
                              <Input maxLength={300} aria-label={m.lineNote} placeholder={m.lineNote} value={r.note} onChange={(e) => setLine(l.no, { note: e.target.value })} />
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
                <p className="text-xs text-muted-foreground">{interpolate(m.lineCoverage, { priced: pricedLines.length, of: lines.length })}</p>
                <p className="text-sm font-semibold">{interpolate(m.linesSum, { price: formatMoney(linesTotal, cur, req.country.currencyDecimals, locale) })}</p>
                <label className="block max-w-xs space-y-1.5 text-sm">
                  <span className="font-medium">{interpolate(m.lineTotal, { currency: cur })}</span>
                  <Input type="number" inputMode="decimal" min={0} step={step} dir="ltr" placeholder={String(linesTotal || "")} value={total} onChange={(e) => setTotal(e.target.value)} />
                  <span className={`block text-xs ${totalError ? "text-destructive" : "text-muted-foreground"}`}>{totalError ?? m.lineTotalHint}</span>
                </label>
              </div>
            )}

            <div className="grid gap-4 sm:grid-cols-2">
              <label className="space-y-1.5 text-sm">
                <span className="font-medium">{m.isAgent}</span>
                <select className="h-10 w-full rounded-md border bg-background px-3" value={isAgent} onChange={(e) => setIsAgent(e.target.value as "" | "yes" | "no")}>
                  <option value="">{m.agentUnset}</option>
                  <option value="yes">{m.agentYes}</option>
                  <option value="no">{m.agentNo}</option>
                </select>
              </label>
              <label className="space-y-1.5 text-sm">
                <span className="font-medium">{m.origin}</span>
                <Input maxLength={100} placeholder={m.originPlaceholder} value={origin} onChange={(e) => setOrigin(e.target.value)} />
              </label>
              <label className="space-y-1.5 text-sm">
                <span className="font-medium">{m.warranty}</span>
                <Input type="number" min={0} max={120} value={warranty} onChange={(e) => setWarranty(e.target.value)} />
              </label>
              <label className="space-y-1.5 text-sm">
                <span className="font-medium">{m.delivery}</span>
                <Input type="number" min={0} max={365} placeholder={m.deliveryHint} value={delivery} onChange={(e) => setDelivery(e.target.value)} />
              </label>
              <label className="space-y-1.5 text-sm">
                <span className="font-medium">{m.validity}</span>
                <select className="h-10 w-full rounded-md border bg-background px-3" value={validHours} onChange={(e) => setValidHours(Number(e.target.value))}>
                  {VALIDITY.map((v) => (
                    <option key={v.hours} value={v.hours}>
                      {m[v.key]}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="offer-note">{m.note}</Label>
              <Textarea id="offer-note" rows={3} maxLength={2000} value={note} onChange={(e) => setNote(e.target.value)} />
              {/\d[\d\s()\-]{7,}\d|[\u0660-\u0669]{9,}|@|wa\.me|whatsapp\.com/i.test(note) && (
                <p className="rounded-md bg-amber-50 p-2 text-xs text-amber-900 dark:bg-amber-950/40 dark:text-amber-200">{m.noteHint}</p>
              )}
            </div>
            <OfferFilePicker file={file} onChange={setFile} />
            {req.proPriceAllowed ? (
              <label className="flex min-h-11 cursor-pointer items-center gap-3 text-sm">
                <input type="checkbox" className="size-5 accent-[hsl(var(--action))]" checked={pro} onChange={(e) => setPro(e.target.checked)} />
                <span className="flex flex-col">
                  <span className="flex items-center gap-2 font-medium">
                    {m.proPrice}
                    <span className="rounded-md bg-ink px-1.5 text-xs font-bold text-signal">{m.proBadge}</span>
                  </span>
                  <span className="text-xs text-muted-foreground">{m.proPriceHint}</span>
                </span>
              </label>
            ) : null}
            {hasOffer && (
              <p className="text-xs text-muted-foreground">
                {m.priceUpdatedNote}
                {req.myOffer?.previousMinPrice != null && (
                  <>
                    {" "}
                    {interpolate(m.previousPrice, {
                      price: formatMoney(req.myOffer.previousMinPrice, req.myOffer.currency, req.country.currencyDecimals, locale),
                    })}
                  </>
                )}
              </p>
            )}

            {/* Sticky total bar: the offer total is the page's hero number; one primary action. */}
            <div className="sticky bottom-0 z-10 -mx-4 flex flex-wrap items-center gap-x-6 gap-y-3 rounded-t-2xl bg-card px-4 py-4 shadow-2 sm:-mx-6 sm:px-6">
              <div className="flex min-w-0 flex-1 flex-col gap-1">
                <span className="text-xs text-muted-foreground">
                  {m.totalLabel}
                  {lineMode ? <> · <span className="tabular">{interpolate(m.lineCoverage, { priced: pricedLines.length, of: lines.length })}</span></> : null}
                </span>
                <span className="price-ltr text-2xl font-bold" aria-live="polite">
                  <TweenMoney value={offerTotal} format={(n) => formatMoney(n, cur, req.country.currencyDecimals, locale)} />
                </span>
                <span className="text-xs text-muted-foreground">{m.reassure}</span>
              </div>
              {sent ? (
                <SentPill label={hasOffer ? m.updated : m.sent} />
              ) : (
                <Button type="submit" variant="electric" size="lg" disabled={!canSend || saving}>
                  <Send className="size-4 rtl:-scale-x-100" />
                  {hasOffer ? m.updateOffer : m.sendOfferToCustomer}
                </Button>
              )}
            </div>

            <div className="flex flex-wrap gap-3">
              {hasOffer ? (
                <Button type="button" variant="ghost" onClick={() => void withdraw()}>
                  <Trash2 className="size-4" />
                  {m.withdraw}
                </Button>
              ) : (
                <Button type="button" variant="ghost" onClick={() => void decline()}>
                  <EyeOff className="size-4" />
                  {m.decline}
                </Button>
              )}
              <ReportButton requestId={id} />
            </div>
          </form>
        </Section>
      )}
    </div>
  );
}
