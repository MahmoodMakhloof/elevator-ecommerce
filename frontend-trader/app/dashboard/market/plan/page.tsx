"use client";

/**
 * COMPLETE-MARKET — my open-market plan (profit switch `market.phase`): usage
 * meter, monthly subscription price for my country, pay from the wallet
 * (instant; wallet currency only) or by bank transfer + receipt (an admin
 * approves), payment history. Same flow as provider subscriptions.
 */

import * as React from "react";
import { toast } from "react-hot-toast";
import { RoleGate } from "@/components/RoleGate";
import { ErrorState, LoadingState, PageHeader, Section } from "@/components/portal";
import { Button } from "@/components/ui/button";
import { UsageMeter } from "@/components/market/UsageMeter";
import { apiClient } from "@/lib/api/client";
import { getErrorMessage } from "@/lib/api/errors";
import { interpolate, useI18n } from "@/lib/i18n";
import Link from "next/link";
import { formatMoney, type TraderMarketPlan } from "@/lib/market";

const MONTHS = [1, 3, 6, 12];

export default function MarketPlanPage() {
  return (
    <RoleGate allow={["TRADER"]}>
      <MarketPlanView />
    </RoleGate>
  );
}

function MarketPlanView() {
  const { t, locale } = useI18n();
  const m = t.market;
  const [plan, setPlan] = React.useState<TraderMarketPlan | null>(null);
  const [error, setError] = React.useState<unknown>(null);
  const [months, setMonths] = React.useState(1);
  const [busy, setBusy] = React.useState<string | null>(null);
  const fileRef = React.useRef<HTMLInputElement>(null);
  const [receiptFor, setReceiptFor] = React.useState<string | null>(null);
  // «ظهور مميز»: the entry shows only while the feature is on.
  const [featuredOn, setFeaturedOn] = React.useState(false);

  const load = React.useCallback(() => {
    apiClient.getMarketPlan().then(setPlan).catch(setError);
  }, []);
  React.useEffect(load, [load]);
  React.useEffect(() => {
    apiClient
      .getMarketFeatured()
      .then((f) => setFeaturedOn(f.enabled))
      .catch(() => setFeaturedOn(false));
  }, []);

  if (error) return <ErrorState error={error} />;
  if (!plan) return <LoadingState variant="detail" />;

  const cur = plan.currency ?? "";
  const money = (v: number) => formatMoney(v, cur, plan.currencyDecimals, locale);
  const date = (v: string) => new Date(v).toLocaleDateString(locale === "ar" ? "ar-EG-u-nu-latn" : "en-US");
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
  const bank = plan.bankDetails ? Object.entries(plan.bankDetails).filter(([, v]) => !!v) : [];

  return (
    <div className="space-y-5">
      <PageHeader title={m.plan} backHref="/dashboard/market" backLabel={m.title} />
      <Section title={m.plan}>
        <div className="space-y-3 text-sm">
          <p>{m.planIntro}</p>
          {plan.isFoundingTrader ? (
            <p className="rounded-md bg-amber-50 px-3 py-2 text-sm text-amber-900">
              <span className="font-semibold">{m.foundingTrader}</span> · {m.foundingTraderNote}
            </p>
          ) : null}
          <UsageMeter />
          {featuredOn ? (
            <Link href="/dashboard/market/featured" className="block rounded-md border px-3 py-2 font-semibold text-primary hover:bg-muted">
              {m.featuredLink}
            </Link>
          ) : null}
          {plan.usage.tier === "SUBSCRIBED" && plan.usage.subscribedUntil ? (
            <p className="font-semibold text-emerald-700">{interpolate(m.planSubscribedUntil, { date: date(plan.usage.subscribedUntil) })}</p>
          ) : plan.phase !== "OPEN" && plan.usage.tier === "FREE" ? (
            <p className="text-muted-foreground">{interpolate(m.planFree, { count: plan.freeOffersPerMonth })}</p>
          ) : null}
          {plan.phase === "OPEN" ? (
            <p className="text-muted-foreground">{m.planOff}</p>
          ) : !plan.available ? (
            <p className="text-muted-foreground">{m.planNotAvailable}</p>
          ) : (
            <div className="space-y-3 rounded-lg border p-4">
              <p className="text-lg font-bold">{interpolate(m.planPrice, { price: money(plan.monthlyPrice ?? 0) })}</p>
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-medium">{m.planMonths}</span>
                {MONTHS.map((n) => (
                  <Button key={n} type="button" size="sm" variant={months === n ? "default" : "outline"} onClick={() => setMonths(n)}>
                    {n}
                  </Button>
                ))}
              </div>
              <p className="font-semibold">{interpolate(m.planTotal, { amount: money((plan.monthlyPrice ?? 0) * months) })}</p>
              <div className="flex flex-wrap gap-2">
                {plan.methods.wallet && (
                  <Button disabled={!!busy} onClick={() => void run("WALLET", () => apiClient.subscribeMarket(months, "WALLET"), m.planActivated)}>
                    {m.planPayWallet}
                  </Button>
                )}
                <Button variant="outline" disabled={!!busy} onClick={() => void run("BANK_TRANSFER", () => apiClient.subscribeMarket(months, "BANK_TRANSFER"))}>
                  {m.planPayBank}
                </Button>
              </div>
              {plan.methods.wallet && (
                <p className="text-xs text-muted-foreground">{interpolate(m.planWalletBalance, { amount: formatMoney(plan.walletBalance ?? 0, plan.walletCurrency ?? "EGP", 2, locale) })}</p>
              )}
            </div>
          )}
        </div>
      </Section>

      {(plan.history ?? []).length > 0 && (
        <Section title={m.planHistory}>
          <ul className="space-y-3">
            {(plan.history ?? []).map((s) => (
              <li key={s.id} className="space-y-2 rounded-lg border p-3 text-sm">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-semibold">
                    {formatMoney(s.amount, s.currency, plan.currencyDecimals, locale)} · {s.months}
                  </span>
                  <span className="rounded-full border px-2 py-0.5 text-xs">{(m as unknown as Record<string, string>)[`planStatus${s.status}`]}</span>
                </div>
                <p className="text-xs text-muted-foreground">
                  {s.referenceCode} · {date(s.createdAt)}
                </p>
                {s.status === "REJECTED" && s.rejectionReason && <p className="text-xs text-destructive">{interpolate(m.planRejected, { reason: s.rejectionReason })}</p>}
                {(s.status === "PENDING" || s.status === "RECEIPT_SUBMITTED") && (
                  <div className="space-y-1.5">
                    <p className="text-xs">{m.planBankTitle}</p>
                    {bank.map(([k, v]) => (
                      <p key={k} className="select-all font-mono text-xs" dir="ltr">
                        {String(v)}
                      </p>
                    ))}
                    <p className="text-xs text-muted-foreground">{interpolate(m.planReference, { code: s.referenceCode })}</p>
                    <div className="flex flex-wrap gap-2">
                      <Button
                        size="sm"
                        disabled={busy === s.id}
                        onClick={() => {
                          setReceiptFor(s.id);
                          fileRef.current?.click();
                        }}
                      >
                        {m.planUploadReceipt}
                      </Button>
                      <Button size="sm" variant="ghost" onClick={() => void run(s.id, () => apiClient.cancelMarketSubscription(s.id))}>
                        {m.planCancel}
                      </Button>
                    </div>
                  </div>
                )}
              </li>
            ))}
          </ul>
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
                  await apiClient.submitMarketReceipt(id, url);
                },
                m.planReceiptSent,
              );
            }}
          />
        </Section>
      )}
    </div>
  );
}
