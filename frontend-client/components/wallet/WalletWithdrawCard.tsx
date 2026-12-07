"use client";

/**
 * «سحب الرصيد» on the wallet page: a request form in a sheet (method, account
 * details, amount — empty = the whole balance) → POST /wallet/withdrawals,
 * and my requests (GET /wallet/withdrawals). One pending request at a time:
 * while one waits, the button is replaced by a note.
 */
import { useCallback, useEffect, useState } from "react";
import { ArrowUpFromLine, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { apiClient, type WalletWithdrawal, type WithdrawalMethod } from "@/lib/api/client";
import { parseAmount, useV10, v10Date } from "@/lib/i18n/v10";
import { Price } from "@/components/v2/Price";
import { Sheet } from "@/components/v2/Sheet";
import { StatusBadge, type StatusTone } from "@/components/v2/StatusBadge";
import { cn } from "@/lib/utils";

const METHODS: WithdrawalMethod[] = ["BANK_TRANSFER", "INSTAPAY", "MOBILE_WALLET"];
const TONE: Record<WalletWithdrawal["status"], StatusTone> = { PENDING: "neutral", PAID: "success", REJECTED: "danger" };

const errorText = (err: unknown, fallback: string) => {
  const m = (err as { response?: { data?: { message?: unknown } } })?.response?.data?.message;
  return typeof m === "string" && m ? m : Array.isArray(m) && typeof m[0] === "string" ? m[0] : fallback;
};

export function WalletWithdrawCard({ balance, currency, onDone }: { balance: number; currency: string; onDone: () => void }) {
  const c = useV10();
  const [rows, setRows] = useState<WalletWithdrawal[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [open, setOpen] = useState(false);
  const [method, setMethod] = useState<WithdrawalMethod>("BANK_TRANSFER");
  const [details, setDetails] = useState("");
  const [amount, setAmount] = useState("");
  const [busy, setBusy] = useState(false);
  const [touched, setTouched] = useState(false);

  const load = useCallback(() => {
    setFailed(false);
    apiClient
      .getWalletWithdrawals()
      .then((r) => setRows(Array.isArray(r) ? r : []))
      .catch(() => {
        setRows([]);
        setFailed(true);
      });
  }, []);
  useEffect(load, [load]);

  const pending = (rows ?? []).some((r) => r.status === "PENDING");
  const n = parseAmount(amount);
  const amountBad = amount.trim() !== "" && !(Number.isFinite(n) && n > 0 && n <= balance + 1e-9);
  const detailsBad = details.trim().length < 4;

  const submit = async () => {
    setTouched(true);
    if (amountBad || detailsBad) return;
    setBusy(true);
    try {
      await apiClient.requestWalletWithdrawal({ method, accountDetails: details.trim(), ...(amount.trim() ? { amount: Math.round(n * 100) / 100 } : {}) });
      toast.success(c.wallet.sent);
      setOpen(false);
      setDetails("");
      setAmount("");
      setTouched(false);
      load();
      onDone();
    } catch (err) {
      toast.error(errorText(err, c.common.failed));
    } finally {
      setBusy(false);
    }
  };

  return (
    <section data-v2 data-testid="wallet-withdraw" className="flex flex-col gap-3 rounded-lg bg-card p-4 shadow-1">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3">
          <span aria-hidden className="grid size-10 shrink-0 place-items-center rounded-full bg-action-soft text-action-text">
            <ArrowUpFromLine className="size-5" strokeWidth={1.75} />
          </span>
          <h2 className="m-0 text-base font-semibold">{c.wallet.withdraw}</h2>
        </div>
        {rows === null ? null : pending ? null : balance > 0 ? (
          <button
            type="button"
            onClick={() => setOpen(true)}
            className="focus-ring press flex h-11 items-center rounded-md border-[1.5px] border-action px-4 text-sm font-semibold text-action-text"
          >
            {c.wallet.withdraw}
          </button>
        ) : (
          <span className="text-[13px] text-muted-foreground">{c.wallet.noBalance}</span>
        )}
      </div>
      {pending && <p className="m-0 rounded-md bg-signal-soft px-3 py-2 text-[13px] text-signal-soft-foreground">{c.wallet.pendingNote}</p>}

      {rows === null ? (
        <div aria-busy className="skeleton h-14 rounded-md" />
      ) : failed ? (
        <p role="alert" className="m-0 flex flex-wrap items-center gap-2 text-[13px] text-destructive">
          {c.wallet.listFailed}
          <button type="button" onClick={load} className="focus-ring min-h-11 rounded-xs px-1 font-semibold text-action-text">
            {c.common.retry}
          </button>
        </p>
      ) : rows.length === 0 ? (
        <p className="m-0 text-[13px] text-muted-foreground">{c.wallet.listEmpty}</p>
      ) : (
        <div className="flex flex-col gap-2">
          <h3 className="m-0 text-[13px] font-medium text-muted-foreground">{c.wallet.listTitle}</h3>
          <ul className="m-0 flex list-none flex-col divide-y divide-divider p-0">
            {rows.map((w) => (
              <li key={w.id} className="flex items-start justify-between gap-3 py-3">
                <span className="flex min-w-0 flex-col gap-0.5">
                  <span className="flex flex-wrap items-center gap-2 text-sm font-medium">
                    {c.wallet.methods[w.method] ?? w.method}
                    <StatusBadge tone={TONE[w.status] ?? "neutral"}>{c.wallet.status[w.status] ?? w.status}</StatusBadge>
                  </span>
                  <span className="text-xs text-muted-foreground">{v10Date(w.createdAt, c.ar)}</span>
                  {w.status === "PAID" && w.reference ? <span className="text-xs text-muted-foreground">{c.wallet.reference(w.reference)}</span> : null}
                  {w.status === "REJECTED" && w.rejectReason ? <span className="text-xs text-destructive">{c.wallet.rejected(w.rejectReason)}</span> : null}
                </span>
                <Price amount={w.amount} currency={w.currency || currency} size="sm" className="shrink-0" />
              </li>
            ))}
          </ul>
        </div>
      )}

      <Sheet
        open={open}
        onOpenChange={(v) => !busy && setOpen(v)}
        title={c.wallet.withdrawTitle}
        description={c.wallet.withdrawBody}
        closeLabel={c.common.close}
        footer={
          <button
            type="button"
            onClick={() => void submit()}
            disabled={busy}
            aria-busy={busy}
            className="focus-ring press flex h-[54px] w-full items-center justify-center gap-2 rounded-md bg-action text-base font-semibold text-action-foreground hover:bg-action-hover disabled:opacity-60"
          >
            {busy && <Loader2 aria-hidden className="size-5 animate-spin" />}
            {c.wallet.submit}
          </button>
        }
      >
        <div className="flex flex-col gap-4">
          <fieldset className="m-0 flex flex-col gap-2 border-0 p-0">
            <legend className="mb-2 text-[13px] font-semibold">{c.wallet.method}</legend>
            <div role="radiogroup" aria-label={c.wallet.method} className="grid grid-cols-1 gap-2 sm:grid-cols-3">
              {METHODS.map((m) => {
                const on = method === m;
                return (
                  <button
                    key={m}
                    type="button"
                    role="radio"
                    aria-checked={on}
                    onClick={() => setMethod(m)}
                    className={cn(
                      "focus-ring press min-h-12 rounded-md px-3 text-sm font-semibold",
                      on ? "border-2 border-action bg-action-soft text-action-text" : "border border-border bg-card",
                    )}
                  >
                    {c.wallet.methods[m]}
                  </button>
                );
              })}
            </div>
          </fieldset>
          <label className="flex flex-col gap-2 text-[13px] font-semibold">
            {c.wallet.details}
            <textarea
              value={details}
              maxLength={500}
              rows={3}
              onChange={(e) => setDetails(e.target.value)}
              placeholder={c.wallet.detailsHint[method]}
              aria-invalid={(touched && detailsBad) || undefined}
              className="w-full rounded-md border-[1.5px] border-input bg-card px-3 py-2 text-[15px] font-normal outline-none focus:border-action focus:shadow-focus"
            />
            {touched && detailsBad ? <span className="text-[13px] font-normal text-destructive">{c.wallet.detailsShort}</span> : null}
          </label>
          <label className="flex flex-col gap-2 text-[13px] font-semibold">
            <span>
              {c.wallet.amount} <span className="font-normal text-muted-foreground">({c.common.optional})</span>
            </span>
            <span className="flex h-12 items-center gap-2 rounded-md border-[1.5px] border-input bg-card px-3 focus-within:border-action focus-within:shadow-focus">
              <input
                inputMode="decimal"
                dir="ltr"
                maxLength={14}
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                aria-invalid={amountBad || undefined}
                className="h-full min-w-0 flex-1 bg-transparent text-[17px] font-bold outline-none tabular"
              />
              <span className="text-xs font-medium text-muted-foreground">{currency}</span>
            </span>
            <span className={cn("text-[13px] font-normal", amountBad ? "text-destructive" : "text-muted-foreground")}>
              {amountBad ? c.wallet.amountBad : c.wallet.amountHint(`${balance.toLocaleString(c.ar ? "ar-EG-u-nu-latn" : "en-US", { maximumFractionDigits: 2 })} ${currency}`)}
            </span>
          </label>
        </div>
      </Sheet>
    </section>
  );
}
