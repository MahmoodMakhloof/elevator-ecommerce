"use client";

/**
 * T-Deal: «هل اشتريت؟» as a bottom sheet — the floors (الصفقة current), one
 * question, the answers as 54px radio rows («نعم، من <التاجر>» for each
 * revealed trader, «نعم، من تاجر آخر», «لم أشترِ بعد», «لم أعد أحتاجها»),
 * then «بكم اشتريت؟» and the trader's stars side by side, and «تأكيد».
 * Stars show only when that trader can be rated now (anti-abuse window).
 * Collects the year-one deal data: did you buy, from whom, for how much.
 */
import { useEffect, useState } from "react";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { FloorIndicator } from "@/components/v2/FloorIndicator";
import { currencyLabel } from "@/components/v2/Price";
import { StarPicker } from "@/components/v2/Rating";
import { Sheet } from "@/components/v2/Sheet";
import { apiClient } from "@/lib/api/client";
import { useV2 } from "@/lib/i18n/v2";
import { useV10 } from "@/lib/i18n/v10";
import { useI18n } from "@/lib/i18n";
import { FLOOR } from "@/lib/market/floors";
import type { DealOutcome, PartRequestDetail } from "@/lib/market/types";
import { cn } from "@/lib/utils";
import { apiError } from "../shared";
import { rateLater } from "./ContactSheet";

type Choice = { key: string; outcome: DealOutcome; traderId?: string; label: string };

export function DealSheet({
  open,
  onOpenChange,
  req,
  onAnswered,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  req: PartRequestDetail;
  onAnswered: () => void;
}) {
  const c = useV2();
  const v10 = useV10();
  const isAr = useI18n().locale === "ar";
  const traders = req.revealedTraders ?? [];
  // The API says which answers fit: without a reveal only «elsewhere / not yet / gave up».
  const allowed = req.dealOutcomes?.length ? req.dealOutcomes : null;
  const noReveal = !!allowed && !allowed.includes("BOUGHT");
  const choices: Choice[] = (
    [
      ...traders.map((t) => ({ key: `b:${t.id}`, outcome: "BOUGHT" as const, traderId: t.id, label: c.market.boughtFrom(t.companyName) })),
      ...(traders.length === 0 ? [{ key: "b", outcome: "BOUGHT" as const, label: c.market.boughtHere }] : []),
      { key: "else", outcome: "BOUGHT_ELSEWHERE", label: noReveal ? v10.deal.elsewhere : c.market.boughtElsewhere },
      { key: "not", outcome: "NOT_YET", label: c.market.notYet },
      { key: "gave", outcome: "GAVE_UP", label: c.market.gaveUp },
    ] as Choice[]
  ).filter((x) => !allowed || allowed.includes(x.outcome));
  const [pick, setPick] = useState<string | null>(null);
  const [amount, setAmount] = useState("");
  const [sellerName, setSellerName] = useState("");
  const [stars, setStars] = useState(0);
  const [busy, setBusy] = useState(false);
  // «أكّد واكسب»: the deal-confirmation reward for this country (docs/DEAL_REWARD.md), if any.
  const [reward, setReward] = useState<{ amount: number; currency: string } | null>(null);
  useEffect(() => {
    if (!open || noReveal || !req.countryCode) return;
    let live = true;
    apiClient
      .getDealRewardOffer(req.countryCode)
      .then((r) => {
        if (live) setReward(r.amount && r.currency ? { amount: r.amount, currency: r.currency } : null);
      })
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, [open, noReveal, req.countryCode]);

  // Start from the saved answer when changing it.
  useEffect(() => {
    if (!open) return;
    const d = req.deal;
    if (d) {
      const k = d.outcome === "BOUGHT" ? (d.traderId ? `b:${d.traderId}` : traders.length ? null : "b") : d.outcome === "BOUGHT_ELSEWHERE" ? "else" : d.outcome === "NOT_YET" ? "not" : "gave";
      setPick(k);
      setAmount(d.amount ? String(d.amount) : "");
      setSellerName(d.sellerName ?? "");
    } else {
      setPick(traders.length === 1 && !noReveal ? `b:${traders[0].id}` : null);
      setSellerName("");
    }
    setStars(0);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const choice = choices.find((x) => x.key === pick) ?? null;
  const bought = choice?.outcome === "BOUGHT" || choice?.outcome === "BOUGHT_ELSEWHERE";
  // The contacted, not-yet-rated offer of the chosen trader, if rating is open.
  const rateable = choice?.traderId
    ? req.offers.find((o) => o.trader.id === choice.traderId && o.contacted && !o.myReview && !rateLater(o)) ?? null
    : null;
  const waitingRating = choice?.traderId ? req.offers.some((o) => o.trader.id === choice.traderId && o.contacted && !o.myReview && rateLater(o)) : false;
  const short = req.title.length > 40 ? null : req.title;

  const send = async () => {
    if (!choice) return;
    const n = Number(amount.replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660)).replace(/[,\s]/g, ""));
    setBusy(true);
    try {
      await apiClient.answerMarketDeal(req.id, {
        outcome: choice.outcome,
        traderId: choice.outcome === "BOUGHT" ? choice.traderId : undefined,
        amount: bought && n > 0 ? n : undefined,
        sellerName: choice.outcome === "BOUGHT_ELSEWHERE" && sellerName.trim() ? sellerName.trim().slice(0, 150) : undefined,
      });
      if (rateable && stars > 0) {
        try {
          await apiClient.rateOffer(rateable.id, stars);
        } catch (err) {
          toast.error(apiError(err, c.market.rateFailed));
        }
      }
      toast.success(c.market.dealSaved);
      onOpenChange(false);
      onAnswered();
    } catch (err) {
      toast.error(apiError(err, c.market.dealFailed));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Sheet
      open={open}
      onOpenChange={onOpenChange}
      title={noReveal ? v10.deal.noRevealTitle : short ? c.market.didYouBuy(short) : c.market.didYouBuyShort}
      description={c.market.dealBody}
      closeLabel={c.nav.close}
      footer={
        <button
          type="button"
          onClick={() => void send()}
          disabled={!choice || busy || (choice.outcome === "BOUGHT" && traders.length > 0 && !choice.traderId)}
          aria-busy={busy}
          className="focus-ring press flex h-[54px] w-full items-center justify-center gap-2 rounded-md bg-action text-base font-semibold text-action-foreground hover:bg-action-hover disabled:opacity-50"
        >
          {busy && <Loader2 aria-hidden className="size-5 animate-spin" />}
          {c.auth.confirm}
        </button>
      }
    >
      <div className="flex flex-col gap-4">
        <FloorIndicator current={FLOOR.deal} size="sm" label={c.market.summary} className="px-1" />
        {reward && !req.deal ? (
          <p data-testid="deal-reward-hint" className="m-0 rounded-md bg-success-soft px-3 py-2 text-[13px] font-semibold leading-[1.7] text-success">
            {isAr
              ? `أكّد أنك اشتريت من التاجر وقيّمه، وتصلك مكافأة ${new Intl.NumberFormat("ar-EG-u-nu-latn").format(reward.amount)} ${currencyLabel(reward.currency, true)} في محفظتك.`
              : `Confirm you bought from the trader and rate them to get ${new Intl.NumberFormat("en").format(reward.amount)} ${currencyLabel(reward.currency, false)} in your wallet.`}
          </p>
        ) : null}
        <div role="radiogroup" aria-label={c.market.didYouBuyShort} className="flex flex-col gap-2">
          {choices.map((x) => {
            const on = pick === x.key;
            return (
              <button
                key={x.key}
                type="button"
                role="radio"
                aria-checked={on}
                onClick={() => setPick(x.key)}
                className={cn(
                  "focus-ring press flex min-h-[54px] items-center gap-3 rounded-lg bg-card px-4 text-start text-[15px] font-semibold",
                  on ? "border-2 border-action bg-action-soft" : "border border-border",
                )}
              >
                <span aria-hidden className={cn("grid size-[22px] shrink-0 place-items-center rounded-full border-2", on ? "border-action" : "border-radio-ring")}>
                  <span className={cn("size-2.5 rounded-full transition-colors duration-200", on ? "bg-action" : "bg-transparent")} />
                </span>
                {x.label}
              </button>
            );
          })}
        </div>

        {choice?.outcome === "BOUGHT_ELSEWHERE" && (
          <label className="v2-fade flex flex-col gap-2 text-[13px] font-semibold">
            <span>
              {v10.deal.sellerName} <span className="font-normal text-muted-foreground">{c.market.optional}</span>
            </span>
            <input
              data-testid="deal-seller-name"
              maxLength={150}
              value={sellerName}
              placeholder={v10.deal.sellerPlaceholder}
              onChange={(e) => setSellerName(e.target.value)}
              className="h-12 rounded-md border-[1.5px] border-input bg-card px-3 text-[15px] font-normal outline-none focus:border-action focus:shadow-focus"
            />
          </label>
        )}
        {bought && (
          <div className="v2-fade grid grid-cols-1 gap-3 sm:grid-cols-2">
            <label className="flex flex-col gap-2 text-[13px] font-semibold">
              <span>
                {c.market.howMuch} <span className="font-normal text-muted-foreground">{c.market.optional}</span>
              </span>
              <span className="flex h-12 items-center gap-2 rounded-md border-[1.5px] border-input bg-card px-3 focus-within:border-action focus-within:shadow-focus">
                <input
                  inputMode="decimal"
                  dir="ltr"
                  maxLength={12}
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  className="h-full min-w-0 flex-1 bg-transparent text-[17px] font-bold outline-none tabular"
                />
                <span className="text-xs font-medium text-muted-foreground">{currencyLabel(req.country.currency, c.ar)}</span>
              </span>
            </label>
            {choice?.traderId ? (
              <div className="flex flex-col gap-2 text-[13px] font-semibold">
                {c.market.rateTrader}
                {rateable ? (
                  <StarPicker value={stars} onChange={setStars} label={c.market.ratingOf} starLabel={c.market.star} />
                ) : (
                  <span className="flex h-12 items-center text-[13px] font-normal text-muted-foreground">{waitingRating ? c.market.rateLaterShort : "—"}</span>
                )}
              </div>
            ) : null}
          </div>
        )}
      </div>
    </Sheet>
  );
}
