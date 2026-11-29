"use client";

import { useState } from "react";
import { Loader2, Star } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { apiClient } from "@/lib/api/client";
import { apiError, useMarket } from "./shared";

/** 1–5 stars and an optional comment for the trader of a contacted offer. */
export function RateTrader({ offerId, traderName, onDone }: { offerId: string; traderName: string; onDone: (rating: number) => void }) {
  const { L } = useMarket();
  const [rating, setRating] = useState(0);
  const [comment, setComment] = useState("");
  const [busy, setBusy] = useState(false);

  const send = async () => {
    setBusy(true);
    try {
      await apiClient.rateOffer(offerId, rating, comment.trim() || undefined);
      toast.success(L("شكراً! تقييمك يساعد غيرك", "Thanks! Your rating helps others"));
      onDone(rating);
    } catch (err) {
      toast.error(apiError(err, L("تعذّر إرسال التقييم", "Could not send the rating")));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-3">
      <p className="text-sm font-medium">{L(`كيف كانت تجربتك مع ${traderName}؟`, `How was ${traderName}?`)}</p>
      <div className="flex gap-1" dir="ltr">
        {[1, 2, 3, 4, 5].map((i) => (
          <button key={i} type="button" aria-label={`${i}`} onClick={() => setRating(i)} className="p-1">
            <Star className={`size-7 ${i <= rating ? "fill-amber-400 text-amber-400" : "text-muted-foreground/40"}`} />
          </button>
        ))}
      </div>
      <Textarea
        rows={2}
        maxLength={1000}
        placeholder={L("تعليق (اختياري)", "Comment (optional)")}
        value={comment}
        onChange={(e) => setComment(e.target.value)}
      />
      <Button type="button" variant="electric" disabled={!rating || busy} onClick={() => void send()}>
        {busy && <Loader2 className="animate-spin" />}
        {L("إرسال التقييم", "Send rating")}
      </Button>
    </div>
  );
}
