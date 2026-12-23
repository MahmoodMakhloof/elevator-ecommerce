"use client";

/**
 * One request and every offer on it — the open-market journey v2:
 *   T-Offers (list, sort, spread) → T-Offer (one offer, «تواصل مع التاجر»)
 *   → T-Contact (sheet: call, WhatsApp, location) → T-Deal («هل اشتريت؟»).
 *
 * Phones match the references: the navy header with the floors over the
 * offers; an offer opens as its own screen (?offer=<id>, so Back works).
 * Desktop: two columns — the request (photo, stage, actions) in the aside; in
 * the main column the offers side by side in one table (OffersTable) or as the
 * list, whichever the customer chose last, or the open offer.
 *
 * "Contact" reveals the trader's phone and WhatsApp (and is how Montra knows
 * who won the deal). Offers refresh every 30s while the request is open.
 */
import { Radiating } from "@/components/market/v2/Radiating";
import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { ChevronDown, ChevronLeft, ChevronRight, Clock, Headphones, Inbox, MessageCircleQuestion, Rows3, Table2 } from "lucide-react";
import { useV10 } from "@/lib/i18n/v10";
import { supportHref } from "@/lib/support-ref";
import { toast } from "sonner";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Alternatives } from "@/components/market/Alternatives";
import { ContactHint } from "@/components/market/ContactHint";
import { CompareOffersTable } from "@/components/market/QuoteLines";
import { apiError, useMarket } from "@/components/market/shared";
import { ContactSheet } from "@/components/market/v2/ContactSheet";
import { DealSheet } from "@/components/market/v2/DealSheet";
import { OfferDetail } from "@/components/market/v2/OfferDetail";
import { OffersList } from "@/components/market/v2/OffersList";
import { OffersTable } from "@/components/market/v2/OffersTable";
import { ManagedOffers } from "@/components/market/chat/ManagedOffers";
import { RequestSummary } from "@/components/market/v2/RequestSummary";
import { AppBar, BackButton } from "@/components/v2/AppBar";
import { FloorIndicator } from "@/components/v2/FloorIndicator";
import { currencyLabel, formatAmount } from "@/components/v2/Price";
import { Sheet } from "@/components/v2/Sheet";
import { ErrorState, OfflineBanner, SignInState, StateView, useOnReconnect } from "@/components/v2/StateView";
import { apiClient } from "@/lib/api/client";
import { useIsDesktop } from "@/lib/hooks/useMediaQuery";
import { useV2 } from "@/lib/i18n/v2";
import { marketFloor } from "@/lib/market/floors";
import { bestOfferId, priceSpread, savedContact, type OfferSort } from "@/lib/market/offers";
import type { ManagedOffer, PartOffer, PartRequestDetail, TraderContact } from "@/lib/market/types";
import { useAuthStore } from "@/lib/store/auth.store";
import { cn } from "@/lib/utils";

const POLL_MS = 30_000;

/** How the customer last chose to see the offers on a wide screen. */
type OffersView = "table" | "list";
const VIEW_KEY = "montra-offers-view";
function savedView(): OffersView {
  try {
    return window.localStorage.getItem(VIEW_KEY) === "list" ? "list" : "table";
  } catch {
    return "table";
  }
}

/** ?offer=<id> in the address bar: the open offer survives reload and Back. */
function readOfferParam(): string | null {
  try {
    return new URLSearchParams(window.location.search).get("offer");
  } catch {
    return null;
  }
}

export function RequestDetailClient() {
  const { place, ago } = useMarket();
  const c = useV2();
  const v10 = useV10();
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const desktop = useIsDesktop();
  const { user, sessionState } = useAuthStore();
  const [req, setReq] = useState<PartRequestDetail | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [offerId, setOfferId] = useState<string | null>(null);
  const [sort, setSort] = useState<OfferSort>("price");
  const [view, setView] = useState<OffersView>("table");
  const [contact, setContact] = useState<{ offer: PartOffer; data: TraderContact } | null>(null);
  const [revealing, setRevealing] = useState<string | null>(null);
  const [editing, setEditing] = useState<{ title: string; description: string; brand: string; quantity: number } | null>(null);
  const [dealOpen, setDealOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [comparing, setComparing] = useState(false);
  // How many traders the request reached, passed once by the form right after sending.
  const [sentTo, setSentTo] = useState<number | null>(null);

  const fmtDate = useCallback(
    (iso: string) => new Date(iso).toLocaleDateString(c.ar ? "ar-EG-u-nu-latn" : "en-GB", { day: "numeric", month: "short" }),
    [c.ar],
  );
  const fmtDateTime = useCallback(
    (iso: string) =>
      new Date(iso).toLocaleString(c.ar ? "ar-EG-u-nu-latn" : "en-GB", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" }),
    [c.ar],
  );

  const load = useCallback(async () => {
    try {
      setReq(await apiClient.getMyPartRequest(id));
      setError(null);
    } catch (err) {
      setError(apiError(err, c.market.loadFailed));
    }
  }, [id, c.market.loadFailed]);

  useEffect(() => {
    const n = Number(new URLSearchParams(window.location.search).get("sent"));
    if (Number.isFinite(n) && n > 0) setSentTo(n);
    setOfferId(readOfferParam());
    setView(savedView());
    if (window.location.hash === "#deal") setDealOpen(true);
    const onPop = () => setOfferId(readOfferParam());
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);

  useEffect(() => {
    if (sessionState === "anonymous") router.replace(`/login?redirect=/market/requests/${id}`);
  }, [sessionState, router, id]);

  useEffect(() => {
    if (!user) return;
    void load();
  }, [user, load]);

  // New offers arrive while the customer watches; reconnecting refreshes too.
  useEffect(() => {
    if (req?.status !== "OPEN") return;
    const t = setInterval(() => void load(), POLL_MS);
    return () => clearInterval(t);
  }, [req?.status, load]);
  useOnReconnect(useCallback(() => void load(), [load]));

  const chooseView = (v: OffersView) => {
    setView(v);
    try {
      window.localStorage.setItem(VIEW_KEY, v);
    } catch {
      // Private mode: the choice lasts for this visit.
    }
  };

  const openOffer = (o: PartOffer) => {
    // Mark the entry we push, so closing knows Back returns to this list.
    window.history.pushState({ ...(window.history.state ?? {}), montraOffer: true }, "", `?offer=${encodeURIComponent(o.id)}`);
    setOfferId(o.id);
    window.scrollTo({ top: 0 });
  };
  const closeOffer = () => {
    if ((window.history.state as { montraOffer?: boolean } | null)?.montraOffer) {
      window.history.back();
      return;
    }
    // Landed straight on ?offer= (a link, a reload, a notification): going back
    // would leave the site, so drop the parameter in place instead.
    const url = new URL(window.location.href);
    url.searchParams.delete("offer");
    const { montraOffer: _drop, ...state } = (window.history.state ?? {}) as Record<string, unknown>;
    void _drop;
    window.history.replaceState(state, "", `${url.pathname}${url.search}${url.hash}`);
    setOfferId(null);
  };

  const reveal = async (offer: PartOffer) => {
    // Already revealed: the request carries the contact, so no new reveal (POST …/contact).
    const saved = savedContact(offer);
    if (saved) {
      setContact({ offer, data: saved });
      return;
    }
    setRevealing(offer.id);
    try {
      const data = await apiClient.revealOfferContact(offer.id);
      // The reveal returns the offer text unmasked (phones in the note were hidden until now).
      const unmasked = {
        contacted: true,
        contactMasked: false,
        ...(data.note !== undefined ? { note: data.note } : {}),
        ...(data.origin !== undefined ? { origin: data.origin } : {}),
        ...(data.options ? { options: data.options } : {}),
        ...(data.lineItems !== undefined ? { lineItems: data.lineItems } : {}),
        ...(data.attachment !== undefined ? { attachment: data.attachment } : {}),
        // Kept on the offer so reopening the sheet needs no second reveal.
        contact: {
          phone: data.phone,
          whatsapp: data.whatsapp,
          whatsappUrl: data.whatsappUrl,
          address: data.trader.address,
          openingHours: data.trader.openingHours,
          openingStatus: data.trader.openingStatus,
        },
      };
      const updated = { ...offer, ...unmasked, contactedAt: offer.contactedAt ?? new Date().toISOString() };
      setContact({ offer: updated, data });
      setReq((r) => {
        if (!r) return r;
        const revealed = r.revealedTraders ?? [];
        return {
          ...r,
          offers: r.offers.map((o) => (o.id === offer.id ? { ...o, ...unmasked, contactedAt: o.contactedAt ?? new Date().toISOString() } : o)),
          revealedTraders: revealed.some((t) => t.id === offer.trader.id) ? revealed : [...revealed, { id: offer.trader.id, companyName: offer.trader.companyName }],
        };
      });
    } catch (err) {
      toast.error(apiError(err, c.market.revealFailed));
    } finally {
      setRevealing(null);
    }
  };

  const close = async (how: "close" | "cancel") => {
    setBusy(true);
    try {
      await apiClient.closePartRequest(id, how);
      await load();
      toast.success(how === "close" ? c.market.closed : c.market.cancelled);
    } catch (err) {
      toast.error(apiError(err, c.market.actionFailed));
    } finally {
      setBusy(false);
    }
  };

  const extend = async () => {
    setBusy(true);
    try {
      await apiClient.extendPartRequest(id);
      await load();
      toast.success(c.market.extended);
    } catch (err) {
      toast.error(apiError(err, c.market.extendFailed));
    } finally {
      setBusy(false);
    }
  };

  const publish = async () => {
    setBusy(true);
    try {
      await apiClient.publishPartRequest(id);
      toast.success(c.market.published);
      await load();
    } catch (err) {
      toast.error(apiError(err, c.market.publishFailed));
    } finally {
      setBusy(false);
    }
  };

  const repost = async () => {
    setBusy(true);
    try {
      const created = await apiClient.repostPartRequest(id);
      toast.success(c.market.reposted(Number(created.tradersNotified) || 0));
      router.push(`/market/requests/${created.id}`);
    } catch (err) {
      toast.error(apiError(err, c.market.repostFailed));
    } finally {
      setBusy(false);
    }
  };

  const saveEdit = async () => {
    if (!editing) return;
    setBusy(true);
    try {
      setReq(
        await apiClient.updatePartRequest(id, {
          title: editing.title.trim(),
          description: editing.description.trim(),
          brand: editing.brand.trim(),
          quantity: editing.quantity,
        }),
      );
      setEditing(null);
      toast.success(c.market.saved);
    } catch (err) {
      toast.error(apiError(err, c.market.saveFailed));
    } finally {
      setBusy(false);
    }
  };

  const floor = useMemo(() => (req ? marketFloor(req) : 1), [req]);
  const selected = req && offerId ? req.offers.find((o) => o.id === offerId) ?? null : null;

  // ── States ───────────────────────────────────────────────────────────────
  if (sessionState === "anonymous") return <SignInState redirect={`/market/requests/${id}`} />;
  if (error && !req) {
    return (
      <div data-v2 className="mx-auto max-w-xl">
        <div className="lg:hidden">
          <AppBar back={{ href: "/market/requests", label: c.nav.back }} as="p" />
        </div>
        <OfflineBanner className="mx-4 mt-4" />
        <ErrorState message={error} onRetry={() => void load()} />
      </div>
    );
  }
  if (!req) return <DetailSkeleton />;

  const cur = req.country.currency;
  const dec = req.country.currencyDecimals;
  const active = req.offers.filter((o) => o.status === "ACTIVE");
  const lines = req.lines ?? [];
  const multi = lines.length > 1;
  const best = bestOfferId(req.offers);
  const meta = [req.reference, place(req), ago(req.createdAt)].filter(Boolean).join(" · ");
  const Chevron = c.ar ? ChevronRight : ChevronLeft;

  const shareRequest = async () => {
    const url = `${window.location.origin}/market/r/${req.id}`;
    try {
      if (navigator.share) {
        await navigator.share({ title: req.title, text: c.market.shareText(req.reference), url });
        return;
      }
      await navigator.clipboard.writeText(url);
      toast.success(c.market.linkCopied);
    } catch (err) {
      if ((err as Error)?.name !== "AbortError") toast.error(c.market.shareFailed);
    }
  };

  const summary = (
    <RequestSummary
      req={req}
      floor={floor}
      meta={meta}
      busy={busy}
      showHeading={desktop}
      onShare={() => void shareRequest()}
      onEdit={() => setEditing({ title: req.title, description: req.description ?? "", brand: req.brand ?? "", quantity: req.quantity })}
      onExtend={() => void extend()}
      onRepost={() => void repost()}
      onClose={(how) => void close(how)}
    />
  );

  // «هل اشتريت؟» — prompt until a final answer; the saved answer after.
  const deal = req.deal;
  const dealFinal = deal && deal.outcome !== "NOT_YET";
  const dealWho = deal?.traderId ? req.revealedTraders?.find((t) => t.id === deal.traderId)?.companyName : null;
  const dealLabel = deal
    ? deal.outcome === "BOUGHT"
      ? dealWho
        ? c.market.boughtFrom(dealWho)
        : c.market.boughtHere
      : deal.outcome === "BOUGHT_ELSEWHERE"
        ? deal.sellerName
          ? `${c.market.boughtElsewhere} (${deal.sellerName})`
          : c.market.boughtElsewhere
        : deal.outcome === "NOT_YET"
          ? c.market.notYet
          : c.market.gaveUp
    : "";
  const dealBlock =
    req.dealCard && !dealFinal ? (
      <section id="deal" className="v2-rise flex items-center gap-3 rounded-lg bg-card p-4 shadow-1">
        <span aria-hidden className="grid size-10 shrink-0 place-items-center rounded-full bg-action-soft text-action-text">
          <MessageCircleQuestion className="size-5" strokeWidth={1.75} />
        </span>
        <p className="m-0 min-w-0 flex-1 text-sm font-semibold">
          {req.dealOutcomes && !req.dealOutcomes.includes("BOUGHT") ? v10.deal.noRevealPrompt : c.market.dealPrompt}
        </p>
        <button
          type="button"
          onClick={() => setDealOpen(true)}
          className="focus-ring press h-11 shrink-0 rounded-md border-[1.5px] border-action px-4 text-[13px] font-semibold text-action-text"
        >
          {c.market.answer}
        </button>
      </section>
    ) : dealFinal ? (
      <p id="deal" className="m-0 flex flex-wrap items-center gap-2 text-[13px] text-muted-foreground">
        {c.market.yourAnswer}: <b className="font-semibold text-foreground">{dealLabel}</b>
        <button type="button" onClick={() => setDealOpen(true)} className="focus-ring min-h-11 rounded-xs px-1 font-semibold text-action-text">
          {c.market.change}
        </button>
      </p>
    ) : null;

  const waiting =
    req.status === "DRAFT" ? (
      <StateView
        tone="signal"
        icon={<Inbox strokeWidth={1.75} />}
        title={c.market.draftTitle}
        body={c.market.draftBody}
        className="rounded-lg bg-card py-10 shadow-1"
        action={
          req.canPublish ? (
            <button type="button" data-testid="publish-draft" disabled={busy} onClick={() => void publish()} className="focus-ring press h-12 rounded-md bg-action px-5 text-[15px] font-semibold text-action-foreground">
              {c.market.publish}
            </button>
          ) : null
        }
      />
    ) : req.offers.length === 0 && req.status === "OPEN" ? (
      <StateView
        icon={<Clock strokeWidth={1.75} />}
        visual={<Radiating />}
        title={c.market.waitingTitle(sentTo)}
        body={
          <>
            {c.market.waitingBody} {c.market.waitingUntil(fmtDate(req.expiresAt))}
          </>
        }
        action={
          <span className="flex items-center gap-2 text-[13px] text-muted-foreground">
            <span aria-hidden className="size-2 rounded-full bg-success motion-safe:animate-pulse" />
            {c.market.live}
          </span>
        }
        className="rounded-lg bg-card py-10 shadow-1"
      />
    ) : req.offers.length === 0 ? (
      <StateView
        tone="signal"
        icon={<Inbox strokeWidth={1.75} />}
        title={c.market.expiredTitle}
        body={c.market.expiredBody}
        className="rounded-lg bg-card py-10 shadow-1"
        action={
          req.canRepost ? (
            <button type="button" disabled={busy} onClick={() => void repost()} className="focus-ring press h-12 rounded-md bg-action px-5 text-[15px] font-semibold text-action-foreground">
              {c.market.repost}
            </button>
          ) : null
        }
      />
    ) : null;

  const reach = req.status === "OPEN" ? req.reach : undefined;
  const reachView = reach ? (
    <p
      data-testid="request-reach"
      aria-live="polite"
      className="m-0 flex flex-wrap items-center gap-x-2 gap-y-1 rounded-lg bg-card px-4 py-3 text-[13px] text-muted-foreground shadow-1"
    >
      {reach.sentTo > 0 ? (
        <>
          <b className="font-semibold text-foreground">{c.market.reachSent(reach.sentTo)}</b>
          <span aria-hidden>·</span>
          <span>{c.market.reachSeen(reach.seenBy)}</span>
          <span aria-hidden>·</span>
          <span>{c.market.reachOffers(reach.offers)}</span>
        </>
      ) : (
        <span>{c.market.reachPending}</span>
      )}
    </p>
  ) : null;

  // Wide screens with something to compare: the heading, how to see the offers, then the table or the list.
  const wide = desktop && !req.managed && active.length > 1;
  const spread = priceSpread(req.offers);
  const wideHead = (
    <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
      <div className="min-w-0">
        <h2 aria-live="polite" className="m-0 text-2xl font-bold leading-[1.5]">
          {view === "table" ? c.market.sideBySide(active.length) : c.market.offersCount(active.length)}
        </h2>
        <p data-testid="request-reach" className="m-0 text-[15px] leading-relaxed text-muted-foreground tabular">
          {[
            reach && reach.sentTo > 0 ? c.market.reachLine(reach.sentTo, reach.seenBy) : null,
            spread !== null ? c.market.spreadLine(`${formatAmount(spread, dec)} ${currencyLabel(cur, c.ar)}`) : null,
          ]
            .filter(Boolean)
            .join(" ")}
        </p>
      </div>
      <div role="group" aria-label={c.market.viewAs} className="flex rounded-md bg-well p-0.5">
        {(
          [
            ["table", c.market.viewTable, Table2],
            ["list", c.market.viewList, Rows3],
          ] as const
        ).map(([v, label, Icon]) => (
          <button
            key={v}
            type="button"
            aria-pressed={view === v}
            onClick={() => chooseView(v)}
            className={cn(
              "focus-ring flex h-11 items-center gap-2 rounded-[10px] px-4 text-sm",
              view === v ? "bg-card font-bold text-foreground shadow-1" : "font-medium text-muted-foreground hover:text-foreground",
            )}
          >
            <Icon aria-hidden className="size-[18px]" strokeWidth={1.75} />
            {label}
          </button>
        ))}
      </div>
    </div>
  );
  const contactedAny = req.offers.some((o) => o.contacted);

  const listView = (
    <>
      {wide ? wideHead : reachView}
      {dealBlock}
      {req.managed && (
        <Link href="/market/chat" className="focus-ring flex min-h-11 items-center justify-between rounded-md bg-card px-4 text-sm font-semibold shadow-1">
          <span>محادثاتي</span>
          {(req.unreadTotal ?? 0) > 0 ? (
            <span className="grid min-w-6 place-items-center rounded-full bg-action px-2 text-xs font-bold text-action-foreground">{req.unreadTotal}</span>
          ) : null}
        </Link>
      )}
      {waiting ??
        (req.managed ? (
          <ManagedOffers offers={req.offers as unknown as ManagedOffer[]} currency={cur} decimals={dec} requestOpen={req.status === "OPEN"} />
        ) : wide && view === "table" ? (
          <OffersTable
            offers={active}
            lines={lines}
            decimals={dec}
            currency={cur}
            revealing={revealing}
            primary={!contactedAny}
            onOpen={openOffer}
            onContact={(o) => void reveal(o)}
          />
        ) : (
          <OffersList offers={req.offers} decimals={dec} currency={cur} onOpen={openOffer} sort={sort} onSort={setSort} compact={wide} />
        ))}
      {/* The table has every line's price already. */}
      {multi && active.length > 1 && !(wide && view === "table") && (
        <div className="flex flex-col gap-2">
          <button
            type="button"
            onClick={() => setComparing((v) => !v)}
            aria-expanded={comparing}
            className="focus-ring press flex h-11 items-center justify-center gap-2 self-start rounded-md border-[1.5px] border-border-strong bg-card px-4 text-[13px] font-semibold"
          >
            {comparing ? c.market.hideCompare : c.market.compareLines}
          </button>
          {comparing && (
            <div className="overflow-x-auto rounded-lg bg-card p-4 shadow-1">
              <CompareOffersTable offers={active} lines={lines} decimals={dec} />
            </div>
          )}
        </div>
      )}
      {/* Store link + used listings (alternatives / no-response rescue). */}
      <Alternatives req={req} />
      <div className={cn("flex flex-wrap items-center gap-x-4", wide ? "justify-between" : "justify-center")}>
        {wide ? <p className="m-0 text-sm text-muted-foreground">{c.market.payDirect}</p> : null}
        <span className="flex flex-wrap items-center gap-x-2">
          <Link
            href={supportHref("PART_REQUEST", req.id, req.reference)}
            className="focus-ring flex min-h-11 items-center justify-center gap-2 rounded-md px-3 text-[13px] font-semibold text-action-text"
          >
            <Headphones aria-hidden className="size-4" strokeWidth={1.75} />
            {v10.support.help}
          </Link>
          {wide ? (
            <Link href="/market" className="focus-ring flex min-h-11 items-center rounded-md px-3 text-[13px] font-semibold text-action-text">
              {c.market.newRequest}
            </Link>
          ) : null}
        </span>
      </div>
      {!desktop && (
        <details className="group rounded-lg bg-card shadow-1 [&_summary::-webkit-details-marker]:hidden">
          <summary className="focus-ring flex min-h-[52px] cursor-pointer list-none items-center justify-between rounded-lg px-4 text-[15px] font-semibold">
            {c.market.summary}
            <ChevronDown aria-hidden className="size-5 text-muted-foreground transition-transform duration-200 group-open:rotate-180" strokeWidth={1.75} />
          </summary>
          <div className="border-t border-divider p-3 [&>div>section:first-child]:shadow-none">{summary}</div>
        </details>
      )}
    </>
  );

  return (
    <div data-v2 className="min-h-[100dvh] bg-background lg:min-h-0">
      {/* Phone headers: T-Offers (navy + floors) or T-Offer (white, back to the offers). */}
      {!desktop &&
        (selected ? (
          <AppBar back={{ onClick: closeOffer, label: c.market.backToOffers }} title={selected.id === best ? c.market.bestOffer : c.market.offer} as="p" />
        ) : (
          <header className="bg-ink pb-4 text-white">
            <div className="flex h-[52px] items-center gap-1 pe-4 ps-2 pt-2">
              <BackButton href="/market/requests" label={c.market.allRequests} tone="ink" />
              <h1 className="m-0 min-w-0 flex-1 truncate text-[17px] font-bold">{req.title}</h1>
            </div>
            <FloorIndicator current={floor} tone="dark" label={c.market.summary} className="mt-3 px-3" />
          </header>
        ))}

      <div className="mx-auto grid w-full max-w-[1200px] gap-6 px-4 pb-6 pt-3 lg:grid-cols-[300px_minmax(0,1fr)] lg:px-6 lg:py-8 xl:grid-cols-[320px_minmax(0,1fr)]">
        {desktop && <aside className="flex flex-col gap-4 self-start lg:sticky lg:top-[calc(var(--header-h)+24px)]">{summary}</aside>}

        {/* Not <main>: app/layout.tsx already wraps every page in one. */}
        <div className="flex min-h-[calc(100dvh-160px)] min-w-0 flex-col gap-4 lg:min-h-0">
          <OfflineBanner />
          {selected ? (
            <>
              {desktop && (
                <button type="button" onClick={closeOffer} className="focus-ring flex min-h-11 items-center gap-1 self-start rounded-md pe-3 text-sm font-semibold text-action-text">
                  <Chevron aria-hidden className="size-5" strokeWidth={1.75} />
                  {c.market.backToOffers}
                </button>
              )}
              <OfferDetail
                offer={selected}
                lines={lines}
                decimals={dec}
                revealing={revealing === selected.id}
                onContact={() => void reveal(selected)}
                fmtDate={fmtDate}
                sticky
              />
            </>
          ) : (
            listView
          )}
          {!selected && !wide && (
            <Link href="/market" className="focus-ring flex min-h-11 items-center self-center rounded-xs px-2 text-[13px] font-semibold text-action-text">
              {c.market.newRequest}
            </Link>
          )}
        </div>
      </div>

      <Sheet open={!!editing} onOpenChange={(o) => !o && setEditing(null)} title={c.market.editTitle} description={c.market.editHint} closeLabel={c.nav.close}
        footer={
          <button
            type="button"
            disabled={busy || !editing || editing.title.trim().length < 2}
            onClick={() => void saveEdit()}
            className="focus-ring press flex h-[52px] w-full items-center justify-center rounded-md bg-action text-base font-semibold text-action-foreground disabled:opacity-50"
          >
            {c.market.save}
          </button>
        }
      >
        {editing && (
          <div className="flex flex-col gap-4">
            <label className="flex flex-col gap-2 text-[13px] font-semibold">
              {c.market.partName}
              <Input value={editing.title} maxLength={200} onChange={(e) => setEditing({ ...editing, title: e.target.value })} className="font-normal" />
            </label>
            <label className="flex flex-col gap-2 text-[13px] font-semibold">
              {c.market.moreDetails}
              <Textarea rows={4} maxLength={4000} value={editing.description} onChange={(e) => setEditing({ ...editing, description: e.target.value })} className="font-normal" />
              <ContactHint text={editing.description} side="customer" />
            </label>
            <div className="grid grid-cols-2 gap-3">
              <label className="flex flex-col gap-2 text-[13px] font-semibold">
                {c.market.brand}
                <Input value={editing.brand} maxLength={100} onChange={(e) => setEditing({ ...editing, brand: e.target.value })} className="font-normal" />
              </label>
              <label className="flex flex-col gap-2 text-[13px] font-semibold">
                {c.market.quantityLabel}
                <Input
                  type="number"
                  min={1}
                  max={10000}
                  dir="ltr"
                  value={editing.quantity}
                  onChange={(e) => setEditing({ ...editing, quantity: Math.min(10000, Math.max(1, Number(e.target.value) || 1)) })}
                  className="font-normal tabular"
                />
              </label>
            </div>
          </div>
        )}
      </Sheet>

      {contact && (
        <ContactSheet
          open={!!contact}
          onOpenChange={(o) => !o && setContact(null)}
          offer={contact.offer}
          data={contact.data}
          floor={floor}
          decimals={dec}
          requestTitle={req.title}
          reference={req.reference}
          fmtDateTime={fmtDateTime}
          dealAskDelayMs={req.dealAskDelayMs}
          dealAnswered={!!dealFinal}
          onRated={(rating) => {
            setReq((r) => (r ? { ...r, offers: r.offers.map((x) => (x.id === contact.offer.id ? { ...x, myReview: { rating, comment: null } } : x)) } : r));
            setContact(null);
          }}
        />
      )}

      <DealSheet open={dealOpen} onOpenChange={setDealOpen} req={req} onAnswered={() => void load()} />
    </div>
  );
}

/** The shape of the page while it loads (ق١٢): header, floors, offer rows. */
function DetailSkeleton() {
  return (
    <div aria-busy className="min-h-[100dvh] bg-background lg:min-h-0">
      <div className="bg-ink px-4 pb-4 pt-3 lg:hidden">
        <div className="h-11" />
        <div className="mt-3 flex justify-between px-3">
          {[0, 1, 2, 3, 4].map((i) => (
            <span key={i} className="size-[30px] rounded-full bg-ink-2" />
          ))}
        </div>
      </div>
      <div className="mx-auto grid max-w-[1200px] gap-6 px-4 pt-4 lg:grid-cols-[300px_minmax(0,1fr)] lg:px-6 lg:py-8 xl:grid-cols-[320px_minmax(0,1fr)]">
        <div className="skeleton hidden h-[420px] rounded-lg lg:block" />
        <div className="flex flex-col gap-2 lg:gap-4">
          <div className="skeleton mb-2 h-5 w-40 rounded-xs lg:mb-0 lg:h-14 lg:w-72" />
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="skeleton h-[76px] rounded-lg lg:hidden" />
          ))}
          <div className="skeleton hidden h-[440px] rounded-lg lg:block" />
        </div>
      </div>
    </div>
  );
}
