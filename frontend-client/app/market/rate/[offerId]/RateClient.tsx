"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { CheckCircle2 } from "lucide-react";
import { Card } from "@/components/ui/card";
import { RateTrader } from "@/components/market/RateTrader";
import { useMarket } from "@/components/market/shared";
import { useAuthStore } from "@/lib/store/auth.store";

/** Landing page of the "rate the trader" WhatsApp message. */
export function RateClient() {
  const { L } = useMarket();
  const { offerId } = useParams<{ offerId: string }>();
  const router = useRouter();
  const { user, sessionState } = useAuthStore();
  const [done, setDone] = useState(false);

  useEffect(() => {
    if (sessionState === "anonymous") router.replace(`/login?redirect=/market/rate/${offerId}`);
  }, [sessionState, router, offerId]);

  return (
    <div className="mx-auto max-w-md px-4 py-12">
      <Card className="p-6">
        {done ? (
          <div className="space-y-3 text-center">
            <CheckCircle2 className="mx-auto size-10 text-success" />
            <p className="font-semibold">{L("شكراً على تقييمك!", "Thanks for your rating!")}</p>
            <Link href="/market" className="text-sm text-primary underline">
              {L("اطلب قطعة أخرى", "Ask for another part")}
            </Link>
          </div>
        ) : user ? (
          <RateTrader offerId={offerId} traderName={L("التاجر", "the trader")} onDone={() => setDone(true)} />
        ) : null}
      </Card>
    </div>
  );
}
