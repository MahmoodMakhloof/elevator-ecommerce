"use client";

/**
 * «هات زميلك» share card (growth item 4): my code, a ready WhatsApp invite, copy link, and the
 * friends I invited (masked). Same content as the apps' InviteCard (mobile/packages/core/src/ui).
 * Gated on the signed-in user like useLoyalty: /referral/me is JWT-guarded.
 */
import { useEffect, useState } from "react";
import Link from "next/link";
import { Copy, Gift, MessageCircle } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { apiClient } from "@/lib/api/client";
import { useI18n } from "@/lib/i18n";
import { REFERRAL_COPY } from "@/lib/referral/copy";
import type { ReferralMe } from "@/lib/referral/types";
import { useAuthStore } from "@/lib/store/auth.store";
import { formatCurrency } from "@/lib/utils";

const TONE = { WAITING: "outline", QUALIFIED: "secondary", REWARDED: "success", REJECTED: "destructive" } as const;

export function InviteCard() {
  const { locale } = useI18n();
  const l = locale === "en" ? "en" : "ar";
  const c = REFERRAL_COPY[l];
  const userId = useAuthStore((s) => s.user?.id ?? null);
  const sessionKnown = useAuthStore((s) => s.sessionState !== "unknown");
  const [data, setData] = useState<ReferralMe | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!userId) return;
    let live = true;
    apiClient
      .getMyReferral(l)
      .then((d) => live && setData(d))
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, [userId, l]);

  if (!sessionKnown) return null;
  if (!userId) {
    return (
      <Card>
        <CardContent className="flex flex-col items-center gap-3 p-6 text-center">
          <Gift className="size-6 text-action-text" aria-hidden />
          <h2 className="text-xl font-semibold">{c.title}</h2>
          <p className="text-sm text-muted-foreground">{c.pitchNoReward}</p>
          <Button asChild variant="electric">
            <Link href="/login?redirect=/rewards">{c.signIn}</Link>
          </Button>
        </CardContent>
      </Card>
    );
  }
  if (!data) return null;
  if (!data.enabled) {
    return (
      <Card>
        <CardContent className="p-6 text-center text-sm text-muted-foreground">{c.off}</CardContent>
      </Card>
    );
  }
  const money = (n: number, cur: string | null) => (cur ? formatCurrency(n, l, cur) : String(n));
  const reward = data.reward.amount && data.reward.currency ? money(data.reward.amount, data.reward.currency) : null;

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(data.url);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      /* clipboard unavailable */
    }
  };

  return (
    <Card id="invite">
      <CardContent className="space-y-5 p-6">
        <div className="space-y-2 text-center">
          <h2 className="flex items-center justify-center gap-2 text-xl font-semibold">
            <Gift className="size-5 text-action-text" aria-hidden />
            {c.title}
          </h2>
          <p className="text-[15px] leading-relaxed">{reward ? c.pitch(reward) : c.pitchNoReward}</p>
          <p className="text-sm text-muted-foreground">{c.when[data.reward.qualifyOn]}</p>
          {!data.reward.withdrawable ? <p className="text-sm text-muted-foreground">{c.creditOnly}</p> : null}
        </div>
        <div className="rounded-md bg-muted px-4 py-3 text-center">
          <div className="text-xs text-muted-foreground">{c.yourCode}</div>
          <div className="font-mono text-2xl font-bold tracking-[0.2em]" dir="ltr">
            {data.code}
          </div>
        </div>
        <div className="flex flex-col gap-2 sm:flex-row">
          <Button asChild variant="electric" className="min-h-11 flex-1">
            <a href={data.whatsappUrl} target="_blank" rel="noopener noreferrer">
              <MessageCircle className="size-4" aria-hidden />
              {c.whatsapp}
            </a>
          </Button>
          <Button variant="outline" className="min-h-11 flex-1" onClick={() => void copy()}>
            <Copy className="size-4" aria-hidden />
            {copied ? c.copied : c.copy}
          </Button>
        </div>
        <div className="grid grid-cols-3 gap-2 text-center">
          {[
            [c.invited, String(data.stats.invited)],
            [c.rewarded, String(data.stats.rewarded)],
            [c.earned, money(data.stats.earned, data.reward.currency)],
          ].map(([label, value]) => (
            <div key={label}>
              <div className="text-lg font-semibold">{value}</div>
              <div className="text-xs text-muted-foreground">{label}</div>
            </div>
          ))}
        </div>
        <p className="text-center text-xs text-muted-foreground">{c.cap(data.stats.rewardedThisMonth, data.stats.monthlyCap)}</p>
        <div>
          <h3 className="mb-2 text-sm font-semibold">{c.friends}</h3>
          {data.invites.length === 0 ? (
            <p className="text-sm text-muted-foreground">{c.noFriends}</p>
          ) : (
            <ul className="divide-y divide-divider">
              {data.invites.map((i) => (
                <li key={i.id} className="flex items-center justify-between gap-3 py-2 text-sm">
                  <span>{i.who}</span>
                  <Badge variant={TONE[i.state]}>
                    {i.state === "REWARDED" && i.rewardAmount ? money(i.rewardAmount, i.rewardCurrency) : c.state[i.state]}
                  </Badge>
                </li>
              ))}
            </ul>
          )}
        </div>
      </CardContent>
    </Card>
  );
}
