"use client";

/**
 * The motion layer of the real tender screens (v7, owner request: motion on
 * real data). Purely visual: it reads what the tender API already returns
 * and never changes behaviour.
 *
 *  - SealedBox: before the deadline the API hides every price (`bids` is
 *    null); the box shows one sealed envelope per bid with the bidder's name,
 *    verified badge and submission time (`sealedBids`, owner decision
 *    2026-12-07) and a live countdown to the opening.
 *  - BidsOpening: once the bids are revealed, the envelopes open one by one,
 *    each showing the real company, total and days, then hand over to the
 *    comparison (played once per tender on this device; skipped with reduced
 *    motion).
 *  - WinnerStamp: «الفائز» lands on the awarded bid (animated right after the
 *    customer awards, static afterwards).
 * CSS keyframes only (transform/opacity); prefers-reduced-motion = final state.
 */
import { useEffect, useMemo, useState } from "react";
import { BadgeCheck, Lock } from "lucide-react";
import { useI18n } from "@/lib/i18n";
import { tenderCounts } from "@/lib/tenders/counts";
import type { SealedEnvelope } from "@/lib/tenders/types";
import { cn } from "@/lib/utils";

const CSS = `
@keyframes tm-drop{0%{opacity:0;transform:translateY(-18px) rotate(-3deg)}70%{opacity:1;transform:translateY(2px)}100%{opacity:1;transform:none}}
@keyframes tm-seal{0%{opacity:0;transform:scale(1.8)}100%{opacity:1;transform:scale(1)}}
@keyframes tm-flap{0%{transform:scaleY(1)}100%{transform:scaleY(-.6)}}
@keyframes tm-fadeout{to{opacity:0;transform:translateY(10px)}}
@keyframes tm-rise{0%{opacity:0;transform:translateY(12px)}100%{opacity:1;transform:none}}
@keyframes tm-stamp{0%{opacity:0;transform:rotate(-10deg) scale(2.2)}70%{opacity:1;transform:rotate(-10deg) scale(.94)}100%{opacity:1;transform:rotate(-10deg) scale(1)}}
.tm-drop{animation:tm-drop .48s cubic-bezier(.34,1.56,.64,1) both}
.tm-seal{transform-box:fill-box;transform-origin:50% 50%;animation:tm-seal .3s cubic-bezier(.34,1.56,.64,1) both}
.tm-flap{transform-box:fill-box;transform-origin:50% 0}
.tm-open .tm-flap{animation:tm-flap .3s cubic-bezier(.2,.8,.2,1) both}
.tm-open .tm-seal{animation:tm-fadeout .2s both}
.tm-open .tm-env{animation:tm-fadeout .26s .34s both}
.tm-open .tm-bid{animation:tm-rise .32s .42s cubic-bezier(.34,1.56,.64,1) both}
.tm-rise{animation:tm-rise .3s cubic-bezier(.2,.8,.2,1) both}
.tm-stamp{animation:tm-stamp .38s cubic-bezier(.34,1.56,.64,1) both}
@media (prefers-reduced-motion:reduce){.tm-drop,.tm-seal,.tm-rise,.tm-stamp,.tm-open .tm-flap,.tm-open .tm-seal,.tm-open .tm-env,.tm-open .tm-bid{animation-duration:0s!important;animation-delay:0s!important}}
`;

export function TenderMotionStyles() {
  return <style dangerouslySetInnerHTML={{ __html: CSS }} />;
}

/** The sealed envelope (identity colours, stroke 1.5). */
export function Envelope({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 164 64" className={cn("h-auto w-full", className)} aria-hidden>
      <rect x="1" y="1" width="162" height="62" rx="6" fill="#E7F0FB" stroke="#0B1B3A" strokeWidth="1.5" />
      <path d="M1 62 L64 30 M163 62 L100 30" stroke="#0B1B3A" strokeWidth="1.2" opacity=".35" fill="none" />
      <path className="tm-flap" d="M2 2 L82 42 L162 2 Z" fill="#D5E3F6" stroke="#0B1B3A" strokeWidth="1.5" strokeLinejoin="round" />
      <g className="tm-seal">
        <circle cx="82" cy="40" r="13" fill="#0A6FD8" />
        <g transform="translate(75 33) scale(.58)" fill="none" stroke="#fff" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round">
          <rect width="18" height="11" x="3" y="11" rx="2" ry="2" />
          <path d="M7 11V7a5 5 0 0 1 10 0v4" />
        </g>
      </g>
    </svg>
  );
}

/** hh:mm:ss to `iso` (days first when more than one), ticking every second; "00:00:00" once passed. */
export function useCountdown(iso: string): { text: string; days: number; done: boolean } {
  const target = useMemo(() => new Date(iso).getTime(), [iso]);
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, []);
  const s = Math.max(0, Math.floor((target - now) / 1000));
  const days = Math.floor(s / 86400);
  const rest = s % 86400;
  const text = [Math.floor(rest / 3600), Math.floor((rest % 3600) / 60), rest % 60].map((v) => String(v).padStart(2, "0")).join(":");
  return { text, days, done: s === 0 };
}

/** Before the opening: one sealed envelope per real bid and the live countdown. */
export function SealedBox({
  deadline,
  bidsCount,
  envelopes,
  time,
  L,
}: {
  deadline: string;
  bidsCount: number;
  /** Owner view: who submitted and when (API `sealedBids`); without it, anonymous envelopes per `bidsCount`. */
  envelopes?: SealedEnvelope[] | null;
  /** Formats a submission time in the page's locale. */
  time?: (iso: string) => string;
  L: (ar: string, en: string) => string;
}) {
  const cd = useCountdown(deadline);
  const { locale } = useI18n();
  const n = tenderCounts(locale === "ar");
  const shown = Math.min(bidsCount, 12);
  const named = envelopes && envelopes.length > 0 ? envelopes : null;
  const fmt = (iso: string) => (time ? time(iso) : iso);
  return (
    <div className="rounded-lg bg-card p-4 shadow-1">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="m-0 text-[13px] text-muted-foreground">{L("يُفتح الصندوق بعد", "The box opens in")}</p>
          <p className="m-0 flex items-baseline gap-2 text-[28px] font-bold leading-tight">
            {cd.days > 0 ? (
              <span className="text-base font-semibold">{n.daysAnd(cd.days)}</span>
            ) : null}
            <bdi dir="ltr" className="tabular-nums">
              {cd.text}
            </bdi>
          </p>
        </div>
        <p className="m-0 flex items-center gap-1.5 text-[13px]">
          <Lock className="size-4" aria-hidden />
          <span className="font-medium">{n.sealed(bidsCount)}</span>
        </p>
      </div>
      {named ? (
        <ul className="m-0 mt-4 grid list-none grid-cols-2 gap-3 p-0 sm:grid-cols-3 lg:grid-cols-4">
          {named.map((e, i) => (
            <li
              key={`${e.submittedAt}-${i}`}
              className="tm-drop flex flex-col gap-2 rounded-md border border-border p-3"
              style={{ animationDelay: `${Math.min(i, 6) * 90}ms` }}
            >
              <Envelope />
              <p className="m-0 flex min-w-0 items-start gap-1 text-[13px] font-semibold leading-snug">
                <span className="line-clamp-2 min-w-0 break-words">{e.companyName}</span>
                {e.verified ? (
                  <BadgeCheck className="mt-px size-4 shrink-0 text-success" aria-label={L("موثّقة", "Verified")} />
                ) : null}
              </p>
              <p className="m-0 text-xs text-muted-foreground">
                {L("تم التقديم", "Submitted")} · <bdi className="tabular-nums">{fmt(e.submittedAt)}</bdi>
              </p>
            </li>
          ))}
        </ul>
      ) : shown > 0 ? (
        <ul className="m-0 mt-4 grid list-none grid-cols-3 gap-3 p-0 sm:grid-cols-6" aria-hidden>
          {Array.from({ length: shown }, (_, i) => (
            <li key={i} className="tm-drop" style={{ animationDelay: `${Math.min(i, 6) * 90}ms` }}>
              <Envelope />
            </li>
          ))}
        </ul>
      ) : (
        <p className="m-0 mt-3 text-[13px] text-muted-foreground">{L("لم يصل أي عطاء بعد.", "No bid has arrived yet.")}</p>
      )}
      <p className="m-0 mt-3 text-xs text-muted-foreground">
        {L(
          "ترى أسماء الشركات التي قدّمت ووقت التقديم فقط؛ الأسعار والتفاصيل تبقى مختومة حتى الموعد، ولا ترى أي شركة عطاءات غيرها.",
          "You see only which companies submitted and when; prices and details stay sealed until the deadline, and no company sees the others’ bids.",
        )}
      </p>
    </div>
  );
}

export interface OpeningBid {
  id: string;
  name: string;
  total: string;
  days: string | null;
}

/**
 * The opening ceremony over the real revealed bids: envelopes open one by
 * one (380 ms apart), then `onDone`. Once per tender per device.
 */
export function BidsOpening({ tenderId, bids, onDone, L }: { tenderId: string; bids: OpeningBid[]; onDone: () => void; L: (ar: string, en: string) => string }) {
  const [opened, setOpened] = useState(0);
  useEffect(() => {
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduce || !bids.length) {
      onDone();
      return;
    }
    const timers: number[] = [];
    bids.forEach((_, i) => timers.push(window.setTimeout(() => setOpened(i + 1), 700 + i * 380)));
    timers.push(window.setTimeout(onDone, 700 + bids.length * 380 + 1100));
    try {
      window.localStorage.setItem(`tender-opened:${tenderId}`, "1");
    } catch {
      // private mode: it will simply play again next time
    }
    return () => timers.forEach((t) => window.clearTimeout(t));
    // once per mount
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return (
    <div className="rounded-lg bg-card p-4 shadow-1" aria-live="polite">
      <p className="m-0 mb-3 text-[15px] font-semibold">{L("فتح الصندوق", "Opening the box")}</p>
      <ul className="m-0 grid list-none grid-cols-2 gap-3 p-0 sm:grid-cols-3">
        {bids.map((b, i) => (
          <li key={b.id} className={cn("relative h-[112px] rounded-md bg-background p-3", i < opened && "tm-open")}>
            <div className="tm-env absolute inset-x-6 top-1/2 -translate-y-1/2">
              <Envelope />
            </div>
            <div className={cn("tm-bid flex h-full flex-col items-center justify-center gap-1 text-center", i >= opened && "opacity-0")}>
              <span className="line-clamp-1 text-[13px] font-semibold">{b.name}</span>
              <bdi className="text-[17px] font-bold tabular-nums">{b.total}</bdi>
              {b.days ? <span className="text-xs text-muted-foreground">{b.days}</span> : null}
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** True when this tender's opening has not been played on this device yet. */
export function openingPending(tenderId: string): boolean {
  try {
    return window.localStorage.getItem(`tender-opened:${tenderId}`) !== "1";
  } catch {
    return false;
  }
}

/** «الفائز» stamp; `animate` right after the award, static otherwise. */
export function WinnerStamp({ animate, L }: { animate: boolean; L: (ar: string, en: string) => string }) {
  return (
    <span
      className={cn(
        "inline-grid -rotate-[10deg] place-items-center rounded-md border-[2.5px] border-action bg-card/90 px-2 py-0.5 text-[13px] font-bold text-action-text",
        animate && "tm-stamp",
      )}
    >
      {L("الفائز", "Winner")}
    </span>
  );
}
