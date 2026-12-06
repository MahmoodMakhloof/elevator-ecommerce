"use client";

import Link from "next/link";
import { useState } from "react";
import { ChevronLeft, ChevronRight, MessageCircle, Phone } from "lucide-react";
import { apiClient } from "@/lib/api/client";
import { formatCurrency } from "@/lib/utils";
import { cardHref, safeWhatsappUrl, telHref, useChatCopy } from "@/lib/chat/copy";
import type { ChatActionResult, ChatCard, ChatCardLink, ChatCardTone, ChatConfirmCard, ChatInfoCard } from "@/lib/chat/types";

const TONE: Record<ChatCardTone, string> = {
  neutral: "bg-muted text-muted-foreground",
  info: "bg-info-soft text-info",
  success: "bg-success-soft text-success",
  warning: "bg-warning-soft text-warning",
  danger: "bg-destructive-soft text-destructive",
};

function Badge({ label, tone }: { label: string; tone: ChatCardTone }) {
  return <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-medium ${TONE[tone] ?? TONE.neutral}`}>{label}</span>;
}

function Money({ value, currency }: { value: number; currency: string }) {
  // Latin digits everywhere (docs/DESIGN_PREMIUM.md ق٦).
  return <span className="font-semibold tabular-nums">{currency === "EGP" ? formatCurrency(value) : `${value.toLocaleString("en-US")} ${currency}`}</span>;
}

/** A card or row that opens its screen: same-site paths client-side, the trader portal in a new tab. */
function CardLink({ link, children, className }: { link?: ChatCardLink; children: React.ReactNode; className: string }) {
  const href = cardHref(link);
  if (!href) return <div className={className}>{children}</div>;
  if (href.startsWith("/")) {
    return (
      <Link href={href} className={`${className} transition-colors hover:bg-muted/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring`}>
        {children}
      </Link>
    );
  }
  return (
    <a href={href} target="_blank" rel="noopener noreferrer" className={`${className} transition-colors hover:bg-muted/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring`}>
      {children}
    </a>
  );
}

function Chevron() {
  const { dir } = useChatCopy();
  const Icon = dir === "rtl" ? ChevronLeft : ChevronRight;
  return <Icon className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden />;
}

type ConfirmState = "idle" | "busy" | "done" | "cancelled" | "error";

function ConfirmCardView({ card, onResult }: { card: ChatConfirmCard; onResult: (r: ChatActionResult) => void }) {
  const copy = useChatCopy();
  const [state, setState] = useState<ConfirmState>("idle");
  const [error, setError] = useState<string | null>(null);

  const run = async (kind: "confirm" | "cancel") => {
    if (state === "busy" || state === "done" || state === "cancelled") return;
    setState("busy");
    setError(null);
    try {
      const res = kind === "confirm" ? await apiClient.confirmChatAction(card.actionId) : await apiClient.cancelChatAction(card.actionId);
      setState(res.status === "DONE" ? "done" : "cancelled");
      onResult(res);
    } catch (err: unknown) {
      const e = err as { response?: { status?: number; data?: { message?: unknown } } };
      const status = e.response?.status;
      const msg = typeof e.response?.data?.message === "string" ? e.response.data.message : null;
      if (status === 409 || status === 410) {
        setState("cancelled");
        setError(msg ?? copy.expired);
      } else {
        setState("error");
        setError(msg ?? copy.actionFailed);
      }
    }
  };

  const settled = state === "done" || state === "cancelled";
  return (
    <div className="rounded-lg border border-border-strong bg-card p-3 text-card-foreground" role="group" aria-label={card.title}>
      <p className="text-sm font-semibold">{card.title}</p>
      <ul className="mt-1.5 space-y-0.5 text-xs text-muted-foreground">
        {card.lines.map((l, i) => (
          <li key={i}>{l}</li>
        ))}
      </ul>
      {card.amount && (
        <p className="mt-2 text-sm">
          <Money value={card.amount.value} currency={card.amount.currency} />
        </p>
      )}
      {card.note && <p className="mt-1.5 text-[11px] text-muted-foreground">{card.note}</p>}
      {error && (
        <p className="mt-2 text-xs text-destructive" role="alert">
          {error}
        </p>
      )}
      {settled ? (
        <p className="mt-2 text-xs font-medium text-muted-foreground" aria-live="polite">
          {state === "done" ? copy.confirmed : copy.cancelled}
        </p>
      ) : (
        <div className="mt-3 flex gap-2">
          <button
            type="button"
            onClick={() => run("confirm")}
            disabled={state === "busy"}
            className="min-h-11 flex-1 rounded-md bg-primary px-3 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-60"
          >
            {state === "busy" ? copy.confirming : card.confirmLabel}
          </button>
          <button
            type="button"
            onClick={() => run("cancel")}
            disabled={state === "busy"}
            className="min-h-11 flex-1 rounded-md border border-border px-3 text-sm font-medium transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-60"
          >
            {card.cancelLabel}
          </button>
        </div>
      )}
    </div>
  );
}

export function ChatCards({ cards, onActionResult }: { cards: ChatCard[]; onActionResult: (r: ChatActionResult) => void }) {
  const copy = useChatCopy();
  return (
    <div className="mt-2 space-y-2 text-start">
      {cards.map((card, i) => {
        if (card.kind === "confirm") return <ConfirmCardView key={card.actionId} card={card} onResult={onActionResult} />;
        if (card.kind === "contact") {
          const tel = telHref(card.phone);
          const wa = safeWhatsappUrl(card.whatsappUrl);
          return (
            <div key={i} className="rounded-lg border border-border bg-card p-3">
              <p className="text-sm font-semibold">{card.title}</p>
              {card.phone && (
                <p className="mt-0.5 text-sm tabular-nums" dir="ltr">
                  {card.phone}
                </p>
              )}
              {card.subtitle && <p className="mt-1 text-[11px] text-muted-foreground">{card.subtitle}</p>}
              <div className="mt-2 flex gap-2">
                {tel && (
                  <a href={tel} className="inline-flex min-h-11 flex-1 items-center justify-center gap-1.5 rounded-md bg-primary px-3 text-sm font-medium text-primary-foreground">
                    <Phone className="h-4 w-4" aria-hidden />
                    {copy.call}
                  </a>
                )}
                {wa && (
                  <a href={wa} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 flex-1 items-center justify-center gap-1.5 rounded-md border border-border px-3 text-sm font-medium">
                    <MessageCircle className="h-4 w-4" aria-hidden />
                    {copy.whatsapp}
                  </a>
                )}
              </div>
            </div>
          );
        }
        if (card.kind === "offers" || card.kind === "list") {
          return (
            <div key={i} className="overflow-hidden rounded-lg border border-border bg-card">
              <CardLink link={card.link} className="flex items-center gap-2 border-b border-border px-3 py-2">
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold">{card.title}</p>
                  {card.subtitle && <p className="text-[11px] text-muted-foreground">{card.subtitle}</p>}
                </div>
                {cardHref(card.link) && <Chevron />}
              </CardLink>
              <ul className="divide-y divide-border">
                {card.rows.map((row) => (
                  <li key={row.id}>
                    <CardLink link={row.link} className="flex min-h-11 items-center gap-2 px-3 py-2">
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm">{row.title}</p>
                        {row.subtitle && <p className="truncate text-[11px] text-muted-foreground">{row.subtitle}</p>}
                        {row.badges && row.badges.length > 0 && (
                          <div className="mt-1 flex flex-wrap gap-1">
                            {row.badges.map((b, j) => (
                              <Badge key={j} label={b.label} tone={b.tone} />
                            ))}
                          </div>
                        )}
                      </div>
                      {row.amount && (
                        <span className="text-sm">
                          <Money value={row.amount.value} currency={row.amount.currency} />
                        </span>
                      )}
                    </CardLink>
                  </li>
                ))}
              </ul>
            </div>
          );
        }
        const info = card as ChatInfoCard;
        return (
          <CardLink key={i} link={info.link} className="flex min-h-11 items-center gap-2 rounded-lg border border-border bg-card px-3 py-2">
            <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold">{info.title}</p>
              {info.subtitle && <p className="text-[11px] text-muted-foreground">{info.subtitle}</p>}
              {info.meta?.map((m, j) => (
                <p key={j} className="text-[11px] text-muted-foreground">
                  {m}
                </p>
              ))}
              {info.badge && (
                <div className="mt-1">
                  <Badge label={info.badge.label} tone={info.badge.tone} />
                </div>
              )}
            </div>
            {info.amount && (
              <span className="text-sm">
                <Money value={info.amount.value} currency={info.amount.currency} />
              </span>
            )}
            {cardHref(info.link) && <Chevron />}
          </CardLink>
        );
      })}
    </div>
  );
}
