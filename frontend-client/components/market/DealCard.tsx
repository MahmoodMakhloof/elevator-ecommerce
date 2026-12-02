"use client";

/**
 * «هل اشتريت؟ ممّن؟ وبكم تقريبًا؟» — deal confirmation on the request page
 * (COMPLETE-MARKET). Shown after a contact reveal until a final answer; BOUGHT
 * picks one of the revealed traders (auto when only one) + an optional amount.
 */

import { useState } from "react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { apiClient } from "@/lib/api/client";
import type { DealOutcome, PartRequestDetail } from "@/lib/market/types";
import { apiError, useMarket } from "./shared";

const OUTCOMES: DealOutcome[] = ["BOUGHT", "NOT_YET", "BOUGHT_ELSEWHERE", "GAVE_UP"];

export function DealCard({ req, onAnswered }: { req: PartRequestDetail; onAnswered: () => void }) {
  const { L } = useMarket();
  const traders = req.revealedTraders ?? [];
  const [editing, setEditing] = useState(false);
  const [outcome, setOutcome] = useState<DealOutcome | null>(null);
  const [traderId, setTraderId] = useState<string | null>(traders.length === 1 ? traders[0].id : null);
  const [amount, setAmount] = useState("");
  const [busy, setBusy] = useState(false);
  const label: Record<DealOutcome, string> = {
    BOUGHT: L("اشتريت من تاجر هنا", "From a trader here"),
    NOT_YET: L("ليس بعد", "Not yet"),
    BOUGHT_ELSEWHERE: L("اشتريت من مكان آخر", "Bought elsewhere"),
    GAVE_UP: L("لم أعد أحتاجها", "No longer needed"),
  };

  const deal = req.deal;
  if (deal && deal.outcome !== "NOT_YET" && !editing) {
    const who = deal.traderId ? traders.find((x) => x.id === deal.traderId)?.companyName : null;
    return (
      <div id="deal" className="flex flex-wrap items-center gap-2 text-sm">
        <Badge variant={deal.outcome === "BOUGHT" ? "success" : "outline"}>
          {L("إجابتك:", "Your answer:")} {label[deal.outcome]}
          {who ? ` — ${who}` : ""}
        </Badge>
        <Button variant="ghost" size="sm" onClick={() => setEditing(true)}>
          {L("تعديل", "Change")}
        </Button>
      </div>
    );
  }
  if (!req.dealCard && !editing) return null;

  const send = async () => {
    if (!outcome) return;
    const n = Number(amount.replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660)).replace(/[,\s]/g, ""));
    setBusy(true);
    try {
      await apiClient.answerMarketDeal(req.id, {
        outcome,
        traderId: outcome === "BOUGHT" ? traderId ?? undefined : undefined,
        amount: (outcome === "BOUGHT" || outcome === "BOUGHT_ELSEWHERE") && n > 0 ? n : undefined,
      });
      toast.success(L("شكرًا، سجّلنا إجابتك", "Thanks, your answer is saved"));
      setEditing(false);
      onAnswered();
    } catch (err) {
      toast.error(apiError(err, L("تعذّر حفظ الإجابة", "Could not save your answer")));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card id="deal" className="space-y-3 border-electric/40 p-4">
      <div>
        <h2 className="font-bold">{L("هل اشتريت؟", "Did you buy?")}</h2>
        <p className="text-sm text-muted-foreground">
          {L("ممّن؟ وبكم تقريبًا؟ إجابتك تساعد غيرك على اختيار التاجر المناسب.", "From whom, and for about how much? Your answer helps others choose.")}
        </p>
      </div>
      <div className="flex flex-wrap gap-2" role="radiogroup">
        {OUTCOMES.map((o) => (
          <Button key={o} type="button" size="sm" variant={outcome === o ? "default" : "outline"} aria-pressed={outcome === o} onClick={() => setOutcome(o)}>
            {label[o]}
          </Button>
        ))}
      </div>
      {outcome === "BOUGHT" && traders.length > 1 && (
        <div className="space-y-1">
          <p className="text-sm font-medium">{L("ممّن اشتريت؟", "Who did you buy from?")}</p>
          <div className="flex flex-wrap gap-2">
            {traders.map((x) => (
              <Button key={x.id} type="button" size="sm" variant={traderId === x.id ? "default" : "outline"} onClick={() => setTraderId(x.id)}>
                {x.companyName}
              </Button>
            ))}
          </div>
        </div>
      )}
      {(outcome === "BOUGHT" || outcome === "BOUGHT_ELSEWHERE") && (
        <Input
          inputMode="decimal"
          dir="ltr"
          className="max-w-xs"
          placeholder={L("بكم تقريبًا؟ (اختياري)", "About how much? (optional)")}
          value={amount}
          maxLength={12}
          onChange={(e) => setAmount(e.target.value)}
        />
      )}
      <Button onClick={() => void send()} disabled={!outcome || busy || (outcome === "BOUGHT" && !traderId)}>
        {L("إرسال", "Send")}
      </Button>
    </Card>
  );
}
