"use client";

/**
 * «فواتير مونترا»: what this account owes the platform for paid services. Pay from the
 * wallet (EGP, instant) or by bank transfer + receipt that an admin confirms; the used
 * listing you asked to feature is featured the moment the payment is confirmed.
 * Gate on canUsePortal(), never on role === "TRADER" (suppliers and cabin factories both pay).
 * No rates or margin are shown: only each invoice's amount (owner decision 2026-09-16).
 */

import * as React from "react";
import { toast } from "react-hot-toast";
import { RoleGate } from "@/components/RoleGate";
import { MoneyNav } from "@/components/dashboard/MoneyNav";
import { DateText, EmptyState, ErrorState, LoadingState, PageHeader, Section } from "@/components/portal";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { apiClient } from "@/lib/api/client";
import { getErrorMessage } from "@/lib/api/errors";
import { PORTAL_ROLES } from "@/lib/portal-access";
import { WALLET_CURRENCY, isOpenCharge, type ChargeView, type ChargesResponse } from "@/lib/charges";
import { interpolate, useI18n } from "@/lib/i18n";
import { formatMoney } from "@/lib/market";
import { usedApi } from "@/lib/used/api";
import type { Listing, Meta } from "@/lib/used/types";

export default function ChargesPage() {
  return (
    <RoleGate allow={[...PORTAL_ROLES]}>
      <ChargesView />
    </RoleGate>
  );
}

function ChargesView() {
  const { t, locale } = useI18n();
  const c = t.charges;
  const [data, setData] = React.useState<ChargesResponse | null>(null);
  const [error, setError] = React.useState<unknown>(null);
  const [busy, setBusy] = React.useState<string | null>(null);
  const fileRef = React.useRef<HTMLInputElement>(null);
  const [receiptFor, setReceiptFor] = React.useState<string | null>(null);

  const load = React.useCallback(() => {
    apiClient.getPlatformCharges().then(setData).catch(setError);
  }, []);
  React.useEffect(load, [load]);

  if (error) return <ErrorState error={error} />;
  if (!data)
    return (
      <div className="space-y-5">
        <PageHeader title={c.title} description={c.description} />
        <MoneyNav />
        <LoadingState variant="detail" />
      </div>
    );

  const money = (v: number, cur: string) => formatMoney(v, cur, 2, locale);
  const bank = data.bankDetails ? Object.entries(data.bankDetails).filter(([, v]) => !!v) : [];
  const L = c as unknown as Record<string, string>;

  const run = async (key: string, fn: () => Promise<unknown>, ok?: string) => {
    setBusy(key);
    try {
      await fn();
      if (ok) toast.success(ok);
      load();
    } catch (err) {
      toast.error(getErrorMessage(err, t));
    } finally {
      setBusy(null);
    }
  };

  const open = data.open.filter((o) => o.count > 0);

  return (
    <div className="space-y-5">
      <PageHeader title={c.title} description={c.description} />
      <MoneyNav />

      <Section title={c.openTotal}>
        {open.length === 0 ? (
          <p className="text-sm text-muted-foreground">{c.openNone}</p>
        ) : (
          <div className="space-y-1">
            <p className="text-2xl font-bold">{open.map((o) => money(o.total, o.currency)).join(" + ")}</p>
            <p className="text-xs text-muted-foreground">{c.openHint}</p>
          </div>
        )}
        <p className="mt-2 text-xs text-muted-foreground">{interpolate(c.walletBalance, { amount: money(data.walletBalance, data.methods.walletCurrency) })}</p>
      </Section>

      <FeatureListings money={money} onCreated={load} />

      <Section title={c.title}>
        {data.items.length === 0 ? (
          <EmptyState title={c.empty} description={c.emptyHint} />
        ) : (
          <ul className="space-y-3">
            {data.items.map((ch: ChargeView) => (
              <li key={ch.id} className="space-y-2 rounded-lg border p-3 text-sm">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-semibold">
                    {L[`kind${ch.kind}`] ?? ch.kind} · {money(ch.amount, ch.currency)}
                  </span>
                  <Badge variant={ch.status === "CONFIRMED" ? "success" : ch.status === "RECEIPT_SUBMITTED" ? "warning" : ch.overdue ? "danger" : "neutral"}>
                    {L[`status${ch.status}`] ?? ch.status}
                  </Badge>
                </div>
                <p className="text-xs text-muted-foreground">{ch.description}</p>
                <p className="text-xs text-muted-foreground">
                  <bdi dir="ltr">{ch.referenceCode}</bdi>
                  {" · "}
                  <DateText value={ch.createdAt} />
                  {ch.dueAt && isOpenCharge(ch) ? (
                    <>
                      {" · "}
                      <span className={ch.overdue ? "text-destructive" : ""}>
                        {ch.overdue ? c.overdue : c.due}: <DateText value={ch.dueAt} />
                      </span>
                    </>
                  ) : null}
                </p>
                {ch.rejectionReason && ch.status === "PENDING" && <p className="text-xs text-destructive">{interpolate(c.rejected, { reason: ch.rejectionReason })}</p>}
                {ch.status === "CONFIRMED" && <p className="text-xs text-success">{ch.method === "WALLET" ? c.paidWallet : c.paid}</p>}
                {isOpenCharge(ch) && (
                  <div className="space-y-2">
                    {ch.status === "PENDING" && (
                      <>
                        {bank.length > 0 ? (
                          <div className="space-y-1">
                            <p className="text-xs">{c.bankTitle}</p>
                            {bank.map(([k, v]) => (
                              <p key={k} className="select-all font-mono text-xs" dir="ltr">
                                {String(v)}
                              </p>
                            ))}
                            <p className="text-xs text-muted-foreground">{interpolate(c.reference, { code: ch.referenceCode })}</p>
                          </div>
                        ) : (
                          <p className="text-xs text-muted-foreground">{c.noBank}</p>
                        )}
                      </>
                    )}
                    <div className="flex flex-wrap gap-2">
                      {ch.status === "PENDING" && ch.currency === WALLET_CURRENCY && (
                        <Button size="sm" disabled={busy === ch.id} onClick={() => void run(ch.id, () => apiClient.payChargeFromWallet(ch.id), c.paidWallet)}>
                          {c.payWallet}
                        </Button>
                      )}
                      <Button
                        size="sm"
                        variant={ch.status === "PENDING" ? "outline" : "ghost"}
                        disabled={busy === ch.id}
                        onClick={() => {
                          setReceiptFor(ch.id);
                          fileRef.current?.click();
                        }}
                      >
                        {ch.hasReceipt ? c.replaceReceipt : c.uploadReceipt}
                      </Button>
                      {ch.canCancel && (
                        <Button size="sm" variant="ghost" disabled={busy === ch.id} onClick={() => void run(ch.id, () => apiClient.cancelCharge(ch.id), c.cancelled)}>
                          {c.cancel}
                        </Button>
                      )}
                    </div>
                    {ch.status === "PENDING" && ch.currency !== WALLET_CURRENCY && <p className="text-xs text-muted-foreground">{c.walletOnlyEgp}</p>}
                  </div>
                )}
              </li>
            ))}
          </ul>
        )}
        <input
          ref={fileRef}
          type="file"
          accept="image/jpeg,image/png,image/webp"
          className="hidden"
          onChange={(e) => {
            const file = e.target.files?.[0];
            e.target.value = "";
            const id = receiptFor;
            if (!file || !id) return;
            void run(
              id,
              async () => {
                const { url } = await apiClient.uploadReceipt(file);
                await apiClient.submitChargeReceipt(id, url);
              },
              c.receiptSent,
            );
          }}
        />
      </Section>
    </div>
  );
}

/** «ميّز إعلاناتك»: only when the admin switched paid featuring on and set a price (GET /used/meta). */
function FeatureListings({ money, onCreated }: { money: (v: number, cur: string) => string; onCreated: () => void }) {
  const { t, locale } = useI18n();
  const c = t.charges;
  const [meta, setMeta] = React.useState<Meta | null>(null);
  const [mine, setMine] = React.useState<Listing[] | null>(null);
  const [busy, setBusy] = React.useState<string | null>(null);

  React.useEffect(() => {
    let alive = true;
    usedApi
      .meta()
      .then((m) => {
        if (!alive) return;
        setMeta(m);
        if (m.featuredEnabled) return usedApi.mine({ status: "ACTIVE", limit: 50 }).then((r) => alive && setMine(r.items));
      })
      .catch(() => alive && setMeta(null));
    return () => {
      alive = false;
    };
  }, []);

  if (!meta?.featuredEnabled) return null;
  const date = (v: string) => new Date(v).toLocaleDateString(locale === "ar" ? "ar-EG-u-nu-latn" : "en-US");

  return (
    <Section title={c.featureTitle}>
      <p className="mb-3 text-sm text-muted-foreground">{interpolate(c.featureIntro, { days: String(meta.featuredDays ?? ""), price: meta.featuredPrice ? money(meta.featuredPrice, "EGP") : "" })}</p>
      {mine === null ? (
        <LoadingState variant="list" />
      ) : mine.length === 0 ? (
        <p className="text-sm text-muted-foreground">{c.featureNone}</p>
      ) : (
        <ul className="space-y-2">
          {mine.map((l) => (
            <li key={l.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border p-3 text-sm">
              <span>
                {l.title} <bdi dir="ltr" className="text-xs text-muted-foreground">{l.reference}</bdi>
                {l.featured ? <Badge variant="success" className="ms-2">{c.featureButton}</Badge> : null}
              </span>
              <Button
                size="sm"
                variant="outline"
                disabled={busy === l.id}
                onClick={async () => {
                  setBusy(l.id);
                  try {
                    await apiClient.requestUsedFeatured(l.id);
                    toast.success(c.featureCreated);
                    onCreated();
                  } catch (err) {
                    toast.error(getErrorMessage(err, t));
                  } finally {
                    setBusy(null);
                  }
                }}
              >
                {c.featureButton}
              </Button>
              {l.expiresAt ? <span className="sr-only">{date(l.expiresAt)}</span> : null}
            </li>
          ))}
        </ul>
      )}
    </Section>
  );
}
