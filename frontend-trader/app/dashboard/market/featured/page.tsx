"use client";

/**
 * «ظهور مميز» (growth item 8): feature me in one of my categories for N
 * months — wallet (instant; wallet currency only) or bank transfer + receipt
 * (an admin approves). Same flow as the plan page. While the feature is off
 * (`enabled: false`) the page says so and offers nothing to buy.
 */

import * as React from "react";
import { toast } from "react-hot-toast";
import { RoleGate } from "@/components/RoleGate";
import { EmptyState, ErrorState, LoadingState, PageHeader, Section } from "@/components/portal";
import { Button } from "@/components/ui/button";
import { apiClient } from "@/lib/api/client";
import { getErrorMessage } from "@/lib/api/errors";
import { interpolate, useI18n } from "@/lib/i18n";
import { formatMoney, type TraderFeaturedPlan } from "@/lib/market";

const MONTHS = [1, 3, 6, 12];

export default function MarketFeaturedPage() {
  return (
    <RoleGate allow={["TRADER"]}>
      <FeaturedView />
    </RoleGate>
  );
}

function FeaturedView() {
  const { t, locale } = useI18n();
  const m = t.market;
  const [plan, setPlan] = React.useState<TraderFeaturedPlan | null>(null);
  const [error, setError] = React.useState<unknown>(null);
  const [categoryId, setCategoryId] = React.useState<string | null>(null);
  const [months, setMonths] = React.useState(1);
  const [busy, setBusy] = React.useState<string | null>(null);
  const fileRef = React.useRef<HTMLInputElement>(null);
  const [receiptFor, setReceiptFor] = React.useState<string | null>(null);

  const load = React.useCallback(() => {
    apiClient.getMarketFeatured().then(setPlan).catch(setError);
  }, []);
  React.useEffect(load, [load]);

  if (error) return <ErrorState error={error} />;
  if (!plan) return <LoadingState variant="detail" />;
  if (!plan.enabled) {
    return (
      <div className="space-y-5">
        <PageHeader title={m.featured} backHref="/dashboard/market/plan" backLabel={m.plan} />
        <EmptyState title={m.featured} description={m.featuredOff} />
      </div>
    );
  }

  const cur = plan.currency ?? "";
  const money = (v: number, c = cur) => formatMoney(v, c, plan.currencyDecimals, locale);
  const date = (v: string) => new Date(v).toLocaleDateString(locale === "ar" ? "ar-EG-u-nu-latn" : "en-US");
  const name = (c: { name: string; nameAr: string | null }) => (locale === "ar" ? c.nameAr || c.name : c.name);
  const selected = plan.categories.find((c) => c.id === categoryId) ?? plan.categories.find((c) => c.monthlyPrice != null && c.available) ?? null;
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
  const catName = (id: string) => {
    const c = plan.categories.find((x) => x.id === id);
    return c ? name(c) : "";
  };

  return (
    <div className="space-y-5">
      <PageHeader title={m.featured} backHref="/dashboard/market/plan" backLabel={m.plan} />
      <Section title={m.featured}>
        <div className="space-y-4 text-sm">
          <p>{m.featuredIntro}</p>
          {!plan.categories.length ? (
            <p className="text-muted-foreground">{m.featuredNoCategories}</p>
          ) : (
            <>
              <div className="space-y-2">
                <span className="font-medium">{m.featuredCategory}</span>
                <ul className="grid gap-2 sm:grid-cols-2">
                  {plan.categories.map((c) => {
                    const disabled = c.monthlyPrice == null || !c.available;
                    const active = selected?.id === c.id;
                    return (
                      <li key={c.id}>
                        <button
                          type="button"
                          disabled={disabled}
                          onClick={() => setCategoryId(c.id)}
                          aria-pressed={active}
                          className={`w-full rounded-lg border p-3 text-start transition-colors disabled:opacity-60 ${active ? "border-primary bg-primary/5" : "hover:bg-muted"}`}
                        >
                          <span className="block font-semibold">{name(c)}</span>
                          <span className="block text-xs text-muted-foreground">
                            {c.featuredUntil
                              ? interpolate(m.featuredUntil, { date: date(c.featuredUntil) })
                              : c.monthlyPrice == null
                                ? m.featuredNoPrice
                                : !c.available
                                  ? m.featuredFull
                                  : interpolate(m.featuredPrice, { price: money(c.monthlyPrice) })}
                          </span>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </div>
              {selected && selected.monthlyPrice != null && selected.available && plan.methods ? (
                <div className="space-y-3 rounded-lg border p-4">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-medium">{m.planMonths}</span>
                    {MONTHS.map((n) => (
                      <Button key={n} type="button" size="sm" variant={months === n ? "default" : "outline"} onClick={() => setMonths(n)}>
                        {n}
                      </Button>
                    ))}
                  </div>
                  <p className="font-semibold">{interpolate(m.planTotal, { amount: money(selected.monthlyPrice * months) })}</p>
                  <div className="flex flex-wrap gap-2">
                    {plan.methods.wallet && (
                      <Button disabled={!!busy} onClick={() => void run("WALLET", () => apiClient.buyFeatured(selected.id, months, "WALLET"), m.featuredActivated)}>
                        {m.planPayWallet}
                      </Button>
                    )}
                    <Button variant="outline" disabled={!!busy} onClick={() => void run("BANK_TRANSFER", () => apiClient.buyFeatured(selected.id, months, "BANK_TRANSFER"))}>
                      {m.planPayBank}
                    </Button>
                  </div>
                  {plan.methods.wallet && (
                    <p className="text-xs text-muted-foreground">
                      {interpolate(m.planWalletBalance, { amount: formatMoney(plan.walletBalance ?? 0, plan.walletCurrency ?? "", 2, locale) })}
                    </p>
                  )}
                </div>
              ) : null}
            </>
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
                    {catName(s.categoryId)} · {s.method === "ADMIN" ? m.featuredMethodADMIN : money(s.amount, s.currency)} · {s.months}
                  </span>
                  <span className="rounded-full border px-2 py-0.5 text-xs">{(m as unknown as Record<string, string>)[`planStatus${s.status}`]}</span>
                </div>
                <p className="text-xs text-muted-foreground">
                  {s.referenceCode} · {date(s.createdAt)}
                  {s.endsAt && s.status === "ACTIVE" ? ` · ${interpolate(m.featuredUntil, { date: date(s.endsAt) })}` : ""}
                </p>
                {s.status === "REJECTED" && s.rejectionReason && <p className="text-xs text-destructive">{interpolate(m.planRejected, { reason: s.rejectionReason })}</p>}
                {(s.status === "PENDING" || s.status === "RECEIPT_SUBMITTED") && s.method === "BANK_TRANSFER" && (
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
                      <Button size="sm" variant="ghost" onClick={() => void run(s.id, () => apiClient.cancelFeatured(s.id))}>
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
                  await apiClient.submitFeaturedReceipt(id, url);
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
