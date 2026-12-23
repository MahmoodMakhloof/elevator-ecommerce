"use client";

/**
 * The motion layer of the bidder's tender page (v7, motion on real data;
 * same storyboard as the customer side in frontend-client
 * components/tenders/TenderMotion). Purely visual:
 *  - SealedBid: the saved bid as a sealed envelope with its real submitted
 *    time and the live countdown to the opening; it seals with motion right
 *    after the bidder submits (`justSealed`), static otherwise;
 *  - OutcomeBanner: «فزت بالمناقصة» lands with the stamp / the calm
 *    not-awarded line, from the real `outcome`.
 * CSS keyframes, transform/opacity; prefers-reduced-motion = final state.
 */
import { useEffect, useMemo, useState } from "react";
import { Trophy } from "lucide-react";
import { useI18n } from "@/lib/i18n";
import { tenderCounts } from "@/lib/tenders/counts";
import { cn } from "@/lib/utils";

const CSS = `
@keyframes bm-in{0%{opacity:0;transform:scale(.6) translateY(24px)}100%{opacity:1;transform:none}}
@keyframes bm-flap{0%{transform:scaleY(-.6)}100%{transform:scaleY(1)}}
@keyframes bm-seal{0%{opacity:0;transform:scale(2)}100%{opacity:1;transform:scale(1)}}
@keyframes bm-rise{0%{opacity:0;transform:translateY(10px)}100%{opacity:1;transform:none}}
@keyframes bm-stamp{0%{opacity:0;transform:rotate(-10deg) scale(2.2)}70%{opacity:1;transform:rotate(-10deg) scale(.94)}100%{opacity:1;transform:rotate(-10deg) scale(1)}}
.bm-flap{transform-box:fill-box;transform-origin:50% 0}
.bm-seal{transform-box:fill-box;transform-origin:50% 50%}
.bm-play .bm-env{animation:bm-in .45s cubic-bezier(.45,0,.25,1) both}
.bm-play .bm-flap{animation:bm-flap .35s .45s cubic-bezier(.2,.8,.2,1) both}
.bm-play .bm-seal{animation:bm-seal .3s .8s cubic-bezier(.34,1.56,.64,1) both}
.bm-play .bm-done{animation:bm-rise .3s 1.05s both}
.bm-rise{animation:bm-rise .35s cubic-bezier(.2,.8,.2,1) both}
.bm-stamp{animation:bm-stamp .4s .25s cubic-bezier(.34,1.56,.64,1) both}
@media (prefers-reduced-motion:reduce){.bm-play .bm-env,.bm-play .bm-flap,.bm-play .bm-seal,.bm-play .bm-done,.bm-rise,.bm-stamp{animation-duration:0s!important;animation-delay:0s!important}}
`;

function Envelope() {
  return (
    <svg viewBox="0 0 164 64" className="bm-env h-auto w-40" aria-hidden>
      <rect x="1" y="1" width="162" height="62" rx="6" fill="#E7F0FB" stroke="#0B1B3A" strokeWidth="1.5" />
      <path d="M1 62 L64 30 M163 62 L100 30" stroke="#0B1B3A" strokeWidth="1.2" opacity=".35" fill="none" />
      <path className="bm-flap" d="M2 2 L82 42 L162 2 Z" fill="#D5E3F6" stroke="#0B1B3A" strokeWidth="1.5" strokeLinejoin="round" />
      <g className="bm-seal">
        <circle cx="82" cy="40" r="13" fill="#0A6FD8" />
        <g transform="translate(75 33) scale(.58)" fill="none" stroke="#fff" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round">
          <rect width="18" height="11" x="3" y="11" rx="2" ry="2" />
          <path d="M7 11V7a5 5 0 0 1 10 0v4" />
        </g>
      </g>
    </svg>
  );
}

function useCountdown(iso: string) {
  const target = useMemo(() => new Date(iso).getTime(), [iso]);
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, []);
  const s = Math.max(0, Math.floor((target - now) / 1000));
  const d = Math.floor(s / 86400), r = s % 86400;
  return { days: d, text: [Math.floor(r / 3600), Math.floor((r % 3600) / 60), r % 60].map((v) => String(v).padStart(2, "0")).join(":") };
}

export function SealedBid({
  submittedAt,
  deadline,
  justSealed,
  L,
  time,
}: {
  submittedAt: string;
  deadline: string;
  justSealed: boolean;
  L: (ar: string, en: string) => string;
  /** Formats the submitted time in the page's locale (Latin digits). */
  time: (iso: string) => string;
}) {
  const { locale } = useI18n();
  const cd = useCountdown(deadline);
  return (
    <div className={cn("flex flex-col items-center gap-2 rounded-lg bg-card p-5 text-center shadow-1", justSealed && "bm-play")}>
      <style dangerouslySetInnerHTML={{ __html: CSS }} />
      <Envelope />
      <div className="bm-done flex flex-col items-center gap-1">
        <p className="m-0 text-[15px] font-semibold">{L("عرضك مختوم", "Your bid is sealed")}</p>
        <p className="m-0 inline-flex items-center gap-1 rounded-full bg-success/10 px-2 py-0.5 text-xs font-medium text-success">
          {L("تم التقديم", "Submitted")} · <bdi className="tabular-nums">{time(submittedAt)}</bdi>
        </p>
        <p className="m-0 mt-1 text-[13px] text-muted-foreground">
          {L("يُفتح مع باقي العطاءات بعد", "Opens with the other bids in")}{" "}
          {cd.days > 0 ? `${tenderCounts(locale === "ar").daysAnd(cd.days)} ` : null}
          <bdi dir="ltr" className="font-semibold tabular-nums text-foreground">{cd.text}</bdi>
        </p>
        <p className="m-0 mt-1 text-xs text-muted-foreground">
          {L(
            "يرى صاحب المناقصة اسم شركتك ووقت التقديم فقط، ولا يرى السعر قبل الموعد.",
            "The tender owner sees only your company name and submission time, never the price before the deadline.",
          )}
        </p>
      </div>
    </div>
  );
}

export function OutcomeBanner({ outcome, L }: { outcome: "WON" | "LOST"; L: (ar: string, en: string) => string }) {
  return (
    <div className={cn("bm-rise flex items-center gap-3 rounded-lg p-4 shadow-1", outcome === "WON" ? "bg-card" : "bg-card text-muted-foreground")}>
      <style dangerouslySetInnerHTML={{ __html: CSS }} />
      {outcome === "WON" ? (
        <>
          <span className="grid size-12 shrink-0 place-items-center rounded-full bg-signal text-ink">
            <Trophy className="size-6" aria-hidden />
          </span>
          <p className="m-0 flex-1 text-lg font-bold text-foreground">{L("فزت بالمناقصة", "You won the tender")}</p>
          <span className="bm-stamp inline-grid -rotate-[10deg] place-items-center rounded-md border-[2.5px] border-action px-2 py-0.5 text-[13px] font-bold text-action">
            {L("الفائز", "Winner")}
          </span>
        </>
      ) : (
        <p className="m-0 text-sm">{L("رست المناقصة على مشارك آخر. شكرًا لمشاركتك.", "The tender was awarded to another bidder. Thank you for taking part.")}</p>
      )}
    </div>
  );
}
