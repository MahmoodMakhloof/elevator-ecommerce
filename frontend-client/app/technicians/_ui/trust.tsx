"use client";

/**
 * OWNER: agent "COMPLETE-SERVICES". Trust badges (directory cards, profiles),
 * the «اتفقت مع مين؟ بكام؟» box (job page, profile page) and contract bits.
 */

import { useState } from "react";
import { Award, CalendarClock, Clock, Handshake, Loader2, ShieldCheck, Wrench } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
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
    <div className="space-y-2">
      {trust.badges.length > 0 && (
        <div className="flex flex-wrap gap-1">
          {trust.badges.map((b) => {
            const Icon = BADGE_ICON[b];
            return (
              <Badge key={b} variant="secondary" className="gap-1">
                <Icon className="size-3" />
                {L(...BADGE_LABEL[b])}
              </Badge>
            );
          })}
        </div>
      )}
      {full && (
        <dl className="grid grid-cols-2 gap-2 text-sm sm:grid-cols-3">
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
    <div className="rounded-md bg-muted/50 p-2">
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="font-semibold">{value}</dd>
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
      <Card className="flex items-center gap-2 p-3 text-sm">
        <Handshake className="size-4 text-success" />
        <span>
          {L(...DEAL_LABEL[deal.answer])}
          {who ? ` — ${who}` : ""}
          {deal.price != null && deal.currency ? ` · ${money(deal.price, deal.currency)}` : ""}
        </span>
      </Card>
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
    <Card className="space-y-3 border-electric/40 p-4">
      <p className="flex items-center gap-2 font-semibold">
        <Handshake className="size-4" />
        {L("اتفقت مع مين؟ بكام؟", "Who did you hire, and for how much?")}
      </p>
      <p className="text-xs text-muted-foreground">
        {L("إجابتك سرية ولا تُنشر بالأرقام، وتظهر لمقدّم الخدمة كـ«صفقة مؤكدة» فقط.", "Your answer is private; the provider only gets a «confirmed deal».")}
      </p>
      <div className="flex flex-wrap gap-2">
        {(Object.keys(DEAL_LABEL) as DealAnswer[]).map((a) => (
          <Button key={a} size="sm" variant={answer === a ? "default" : "outline"} onClick={() => setAnswer(a)}>
            {L(...DEAL_LABEL[a])}
          </Button>
        ))}
      </div>
      {answer === "HIRED" && deal.options.length > 1 && (
        <select className="h-10 w-full rounded-md border bg-background px-3 text-sm" value={providerId} onChange={(e) => setProviderId(e.target.value)} aria-label={L("مع من؟", "Who?")}>
          <option value="">{L("اختر مقدّم الخدمة", "Choose the provider")}</option>
          {deal.options.map((o) => (
            <option key={o.id} value={o.id}>
              {o.displayName}
            </option>
          ))}
        </select>
      )}
      {(answer === "HIRED" || answer === "HIRED_ELSEWHERE") && (
        <Input inputMode="decimal" dir="ltr" placeholder={L("المبلغ المتفق عليه (اختياري)", "Agreed price (optional)")} value={price} onChange={(e) => setPrice(e.target.value)} />
      )}
      <Button size="sm" onClick={send} disabled={!answer || busy || (answer === "HIRED" && deal.options.length > 1 && !providerId)}>
        {busy && <Loader2 className="animate-spin" />}
        {L("إرسال", "Send")}
      </Button>
    </Card>
  );
}

export function ContractStatusBadge({ status }: { status: ContractStatus }) {
  const { L } = useMarket();
  const variant = status === "ACTIVE" ? "success" : status === "PROPOSED" ? "warning" : "secondary";
  return <Badge variant={variant as "secondary"}>{L(...CONTRACT_STATUS_LABEL[status])}</Badge>;
}
