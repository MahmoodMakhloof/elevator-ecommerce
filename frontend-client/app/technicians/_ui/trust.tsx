"use client";

/**
 * OWNER: agent "COMPLETE-SERVICES". Trust badges (directory cards, profiles),
 * the «اتفقت مع مين؟ بكام؟» box (job page, profile page) and contract bits.
 */

import { useState } from "react";
import { Award, CalendarClock, Clock, Handshake, Loader2, ShieldCheck, Wrench } from "lucide-react";
import { toast } from "sonner";
import { Input } from "@/components/ui/input";
import { StatusBadge } from "@/components/v2/StatusBadge";
import { cn } from "@/lib/utils";
import { apiError, useMarket } from "@/components/market/shared";
import {
  BADGE_LABEL,
  CONTRACT_STATUS_LABEL,
  DEAL_LABEL,
  type BadgeCode,
  type ContractStatus,
  type DealAnswer,
  type DealInput,
  type DealView,
  type TrustView,
} from "../_lib/contracts";

const BADGE_ICON: Record<BadgeCode, typeof Award> = {
  CONFIRMED_DEALS: Handshake,
  FAST_RESPONSE: Clock,
  VETERAN: CalendarClock,
  MAINTENANCE_CONTRACTS: Wrench,
  VERIFIED_RATINGS: ShieldCheck,
};

/** Compact chips for cards; `full` adds the numbers (profile). */
export function TrustBadges({ trust, full = false }: { trust?: TrustView | null; full?: boolean }) {
  const { L } = useMarket();
  if (!trust) return null;
  const year = new Date(trust.memberSince).getFullYear();
  const response =
    trust.response === "UNDER_HOUR"
      ? L("يرد عادة خلال ساعة", "Usually replies within an hour")
      : trust.response === "SAME_DAY"
        ? L("يرد عادة في اليوم نفسه", "Usually replies the same day")
        : trust.response === "WITHIN_DAYS"
          ? L("يرد عادة خلال أيام", "Usually replies within days")
          : null;
  return (
    <div className="flex flex-col gap-3">
      {trust.badges.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {trust.badges.map((b) => {
            const Icon = BADGE_ICON[b];
            return (
              <StatusBadge key={b} tone="neutral">
                <Icon aria-hidden className="size-4" strokeWidth={1.75} />
                {L(...BADGE_LABEL[b])}
              </StatusBadge>
            );
          })}
        </div>
      )}
      {full && (
        <dl className="m-0 grid grid-cols-2 gap-x-4 gap-y-3 text-sm sm:grid-cols-3">
          <Stat label={L("صفقات مؤكدة", "Confirmed deals")} value={String(trust.confirmedDeals)} />
          <Stat label={L("عضو منذ", "Member since")} value={String(year)} />
          <Stat label={L("سرعة الرد", "Response time")} value={response ?? L("لا بيانات كافية", "Not enough data")} />
          <Stat
            label={L("تقييمات «صفقة مؤكدة»", "«Confirmed deal» ratings")}
            value={trust.dealRatingShare == null ? "—" : `${trust.dealRatingShare}%`}
          />
          <Stat label={L("عقود صيانة سارية", "Active maintenance contracts")} value={String(trust.activeContracts)} />
        </dl>
      )}
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex flex-col gap-1">
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="m-0 text-[15px] font-bold tabular">{value}</dd>
    </div>
  );
}

/**
 * «اتفقت مع مين؟ بكام؟» — shown once the customer contacted at least one
 * provider (job) or this provider (profile). Answers feed «صفقة مؤكدة».
 */
export function DealBox({ deal, submit, onDone }: { deal: DealView | null; submit: (b: DealInput) => Promise<DealView>; onDone: (d: DealView) => void }) {
  const { L, money } = useMarket();
  const [answer, setAnswer] = useState<DealAnswer | null>(null);
  const [providerId, setProviderId] = useState<string>("");
  const [price, setPrice] = useState("");
  const [busy, setBusy] = useState(false);
  if (!deal) return null;
  if (!deal.pending && deal.answer) {
    const who = deal.options.find((o) => o.id === deal.providerId)?.displayName;
    return (
      <p className="m-0 flex items-center gap-2 rounded-lg bg-card p-4 text-sm shadow-1">
        <Handshake aria-hidden className="size-5 shrink-0 text-success" strokeWidth={1.75} />
        <span>
          {L(...DEAL_LABEL[deal.answer])}
          {who ? ` · ${who}` : ""}
          {deal.price != null && deal.currency ? <> · <bdi dir="ltr" className="tabular">{money(deal.price, deal.currency)}</bdi></> : ""}
        </span>
      </p>
    );
  }
  const send = async () => {
    if (!answer) return;
    setBusy(true);
    try {
      const n = Number(price.replace(/[^\d.]/g, ""));
      const d = await submit({
        answer,
        ...(answer === "HIRED" && (providerId || deal.options.length === 1) ? { providerId: providerId || deal.options[0].id } : {}),
        ...((answer === "HIRED" || answer === "HIRED_ELSEWHERE") && price.trim() && Number.isFinite(n) ? { price: n } : {}),
      });
      onDone(d);
      toast.success(L("شكرًا! إجابتك تساعد غيرك على الاختيار.", "Thanks! Your answer helps others choose."));
    } catch (err) {
      toast.error(apiError(err, L("تعذّر حفظ الإجابة", "Could not save your answer")));
    } finally {
      setBusy(false);
    }
  };
  return (
    <section className="flex flex-col gap-3 rounded-lg bg-card p-4 shadow-1">
      <p className="m-0 flex items-center gap-2 text-[15px] font-medium">
        <Handshake aria-hidden className="size-5" strokeWidth={1.75} />
        {L("مع من تعاقدت؟ وبكم؟", "Who did you hire, and for how much?")}
      </p>
      <p className="m-0 text-[13px] text-muted-foreground">
        {L("إجابتك سرية ولا تُنشر بالأرقام، وتظهر لمقدّم الخدمة كـ«صفقة مؤكدة» فقط.", "Your answer is private; the provider only gets a «confirmed deal».")}
      </p>
      <div className="flex flex-wrap gap-2">
        {(Object.keys(DEAL_LABEL) as DealAnswer[]).map((a) => (
          <button
            key={a}
            type="button"
            aria-pressed={answer === a}
            onClick={() => setAnswer(a)}
            className={cn(
              "focus-ring press flex h-11 items-center rounded-md px-4 text-sm font-semibold",
              answer === a ? "bg-ink text-white" : "bg-card shadow-[inset_0_0_0_1.5px_hsl(var(--border-strong))]",
            )}
          >
            {L(...DEAL_LABEL[a])}
          </button>
        ))}
      </div>
      {answer === "HIRED" && deal.options.length > 1 && (
        <select className="focus-ring h-12 w-full rounded-md border border-border-strong bg-card px-3 text-[15px]" value={providerId} onChange={(e) => setProviderId(e.target.value)} aria-label={L("مع من؟", "Who?")}>
          <option value="">{L("اختر مقدّم الخدمة", "Choose the provider")}</option>
          {deal.options.map((o) => (
            <option key={o.id} value={o.id}>
              {o.displayName}
            </option>
          ))}
        </select>
      )}
      {(answer === "HIRED" || answer === "HIRED_ELSEWHERE") && (
        <Input inputMode="decimal" dir="ltr" className="h-12 tabular" placeholder={L("المبلغ المتفق عليه (اختياري)", "Agreed price (optional)")} value={price} onChange={(e) => setPrice(e.target.value)} />
      )}
      <button
        type="button"
        onClick={() => void send()}
        disabled={!answer || busy || (answer === "HIRED" && deal.options.length > 1 && !providerId)}
        className="focus-ring press flex h-12 items-center justify-center gap-2 rounded-md bg-action px-5 text-[15px] font-semibold text-action-foreground hover:bg-action-hover disabled:opacity-60"
      >
        {busy && <Loader2 aria-hidden className="size-5 animate-spin" />}
        {L("أرسل الإجابة", "Send answer")}
      </button>
    </section>
  );
}

export function ContractStatusBadge({ status }: { status: ContractStatus }) {
  const { L } = useMarket();
  const tone = status === "ACTIVE" ? "success" : status === "PROPOSED" ? "signal-soft" : "neutral";
  return <StatusBadge tone={tone}>{L(...CONTRACT_STATUS_LABEL[status])}</StatusBadge>;
}
