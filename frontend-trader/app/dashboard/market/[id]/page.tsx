"use client";

import * as React from "react";
import { useParams, useRouter } from "next/navigation";
import { toast } from "react-hot-toast";
import { EyeOff, Plus, Send, Trash2, X } from "lucide-react";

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
import { flag, formatMoney, localName, placeLabel, type MarketRequest } from "@/lib/market";

const VALIDITY = [
  { hours: 24, key: "hours24" },
  { hours: 48, key: "hours48" },
  { hours: 72, key: "days3" },
  { hours: 168, key: "days7" },
] as const;

interface OptionRow {
  label: string;
  price: string;
}

export default function MarketRequestPage() {
  return (
    <RoleGate allow={["TRADER"]}>
      <MarketRequestView />
    </RoleGate>
  );
}

function MarketRequestView() {
  const { t, locale } = useI18n();
  const m = t.market;
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const { confirm, confirmDialog } = useConfirm();
  const [req, setReq] = React.useState<MarketRequest | null>(null);
  const [error, setError] = React.useState<unknown>(null);
  const [rows, setRows] = React.useState<OptionRow[]>([{ label: "", price: "" }]);
  const [isAgent, setIsAgent] = React.useState<"" | "yes" | "no">("");
  const [origin, setOrigin] = React.useState("");
  const [warranty, setWarranty] = React.useState("");
  const [delivery, setDelivery] = React.useState("");
  const [note, setNote] = React.useState("");
  const [validHours, setValidHours] = React.useState(24);
  const [saving, setSaving] = React.useState(false);

  const fill = React.useCallback((r: MarketRequest) => {
    const o = r.myOffer;
    if (o && o.status === "ACTIVE") {
      setRows((o.options ?? []).map((x) => ({ label: x.label, price: String(x.price) })));
      setIsAgent(o.isAgent === true ? "yes" : o.isAgent === false ? "no" : "");
      setOrigin(o.origin ?? "");
      setWarranty(o.warrantyMonths != null ? String(o.warrantyMonths) : "");
      setDelivery(o.deliveryDays != null ? String(o.deliveryDays) : "");
      setNote(o.note ?? "");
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
  const validRows = rows.filter((r) => Number(r.price) > 0);

  const send = async () => {
    setSaving(true);
    try {
      await apiClient.submitMarketOffer(id, {
        options: validRows.map((r) => ({ label: r.label.trim() || undefined, price: Number(r.price) })),
        isAgent: isAgent === "" ? undefined : isAgent === "yes",
        origin: origin.trim() || undefined,
        warrantyMonths: warranty !== "" ? Number(warranty) : undefined,
        deliveryDays: delivery !== "" ? Number(delivery) : undefined,
        note: note.trim() || undefined,
        validUntil: new Date(Date.now() + validHours * 3_600_000).toISOString(),
      });
      toast.success(hasOffer ? m.updated : m.sent);
      router.push("/dashboard/market");
    } catch (err) {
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
              <audio controls src={req.voiceNoteUrl} className="h-10 max-w-full" />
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
          <p className="text-xs text-muted-foreground">
            {interpolate(m.offers, { count: req.offersCount })} · {interpolate(m.expires, { date: new Date(req.expiresAt).toLocaleString(locale === "ar" ? "ar-EG" : "en-US") })}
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
              if (validRows.length && !saving) void send();
            }}
          >
            <div className="space-y-2">
              <Label>{m.prices}</Label>
              <p className="text-xs text-muted-foreground">{m.pricesHint}</p>
              {rows.map((row, i) => (
                <div key={i} className="flex items-end gap-2">
                  <div className="flex-1 space-y-1">
                    {i === 0 && <span className="text-xs text-muted-foreground">{m.optionLabel}</span>}
                    <Input
                      maxLength={80}
                      placeholder={m.optionLabelPlaceholder}
                      value={row.label}
                      onChange={(e) => setRows((rs) => rs.map((r, j) => (j === i ? { ...r, label: e.target.value } : r)))}
                    />
                  </div>
                  <div className="w-40 space-y-1">
                    {i === 0 && <span className="text-xs text-muted-foreground">{interpolate(m.price, { currency: cur })}</span>}
                    <Input
                      type="number"
                      inputMode="decimal"
                      min={0}
                      step={step}
                      required={i === 0}
                      dir="ltr"
                      value={row.price}
                      onChange={(e) => setRows((rs) => rs.map((r, j) => (j === i ? { ...r, price: e.target.value } : r)))}
                    />
                  </div>
                  {rows.length > 1 && (
                    <Button type="button" variant="ghost" size="icon" onClick={() => setRows((rs) => rs.filter((_, j) => j !== i))}>
                      <X className="size-4" />
                    </Button>
                  )}
                </div>
              ))}
              {rows.length < 5 && (
                <Button type="button" variant="outline" size="sm" onClick={() => setRows((rs) => [...rs, { label: "", price: "" }])}>
                  <Plus className="size-4" />
                  {m.addOption}
                </Button>
              )}
            </div>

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

            <div className="flex flex-wrap gap-3">
              <Button type="submit" variant="electric" disabled={!validRows.length || saving}>
                <Send className="size-4 rtl:-scale-x-100" />
                {hasOffer ? m.updateOffer : m.sendOffer}
              </Button>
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
