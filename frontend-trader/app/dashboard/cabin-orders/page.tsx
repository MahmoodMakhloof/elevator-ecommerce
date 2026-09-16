"use client";

import * as React from "react";
import Link from "next/link";
import { toast } from "react-hot-toast";
import { Box, Check, ClipboardList, Inbox, MapPin, Ruler, DoorOpen, X } from "lucide-react";

import { RoleGate } from "@/components/RoleGate";
import {
  ConfirmDialog,
  DateText,
  EmptyState,
  ErrorState,
  FilterTabs,
  LoadingState,
  Money,
  PageHeader,
  ResponsiveTable,
  Section,
  StatusBadge,
  useConfirm,
  type FilterOption,
  type ResponsiveColumn,
} from "@/components/portal";
import { Button } from "@/components/ui/button";
import { ButtonLoading } from "@/components/ui/loading";
import { apiClient } from "@/lib/api/client";
import { useI18n } from "@/lib/i18n";
import type { CabinOffer, CabinOrder, CabinOrderStatus } from "@/lib/types";
import { cn, formatNumber } from "@/lib/utils";

import {
  acceptErrorMessage,
  deliveryAreaText,
  dimensionsText,
  doorsText,
  isOfferExpired,
  modelName,
  OfferCountdown,
  useNow,
  useVisiblePolling,
} from "./_components/cabin-shared";

type Tab = "active" | "shipped" | "delivered" | "cancelled" | "all";

const TAB_STATUSES: Record<Exclude<Tab, "all">, CabinOrderStatus[]> = {
  // Accepting an offer lands the order in CONFIRMED; PENDING/PROCESSING are legacy.
  active: ["PENDING", "CONFIRMED", "PROCESSING"],
  shipped: ["SHIPPED"],
  delivered: ["DELIVERED"],
  cancelled: ["CANCELLED"],
};

export default function CabinOrdersPage() {
  return (
    <RoleGate allow={["CABIN_MANUFACTURER"]}>
      <CabinOrdersInner />
    </RoleGate>
  );
}

function CabinOrdersInner() {
  const { t } = useI18n();
  const c = t.cabin;

  // Accepting an offer creates an order, so the list reloads after every answer.
  const [ordersVersion, setOrdersVersion] = React.useState(0);

  return (
    <div className="flex flex-col gap-6">
      <PageHeader className="mb-0 md:mb-0" title={c.orders.title} description={c.orders.description} />
      <OffersInbox onAnswered={() => setOrdersVersion((v) => v + 1)} />
      <OrdersList version={ordersVersion} />
    </div>
  );
}

/* ───────────────────────────── Offers inbox ───────────────────────────── */

function OffersInbox({ onAnswered }: { onAnswered: () => void }) {
  const { t, locale } = useI18n();
  const c = t.cabin;
  const now = useNow(30_000);
  const { confirm, confirmDialog } = useConfirm();

  const [offers, setOffers] = React.useState<CabinOffer[] | null>(null);
  const [error, setError] = React.useState<unknown>(null);
  const [busyId, setBusyId] = React.useState<string | null>(null);
  const [declining, setDeclining] = React.useState<CabinOffer | null>(null);

  const load = React.useCallback(async (silent = false) => {
    if (!silent) setError(null);
    try {
      const data = await apiClient.getOfferedCabinOrders();
      setOffers(Array.isArray(data) ? data : []);
      setError(null);
    } catch (err) {
      // A failed background poll keeps what is on screen.
      if (!silent) setError(err);
    }
  }, []);

  React.useEffect(() => {
    void load();
  }, [load]);

  const poll = React.useCallback(() => void load(true), [load]);
  useVisiblePolling(poll, 60_000);

  const accept = async (offer: CabinOffer) => {
    const { confirmed } = await confirm({
      title: c.offers.acceptTitle,
      description: c.offers.acceptDescription,
      confirmLabel: c.offers.acceptConfirm,
    });
    if (!confirmed) return;
    setBusyId(offer.offerId);
    try {
      await apiClient.acceptCabinOrder(offer.order.id);
      toast.success(c.offers.accepted);
      onAnswered();
    } catch (err) {
      toast.error(acceptErrorMessage(err, t));
    } finally {
      setBusyId(null);
      void load(true);
    }
  };

  const decline = async (offer: CabinOffer, reason?: string) => {
    await apiClient.rejectCabinOrder(offer.order.id, reason ?? "");
    toast.success(c.offers.declined);
    void load(true);
    onAnswered();
  };

  const count = offers?.length ?? 0;

  return (
    <Section
      title={
        <span className="inline-flex items-center gap-2">
          {c.offers.title}
          {count > 0 ? (
            <span className="numeric min-w-6 rounded-full bg-warning-soft px-2 text-center text-xs font-semibold leading-6 text-warning">
              {formatNumber(count, locale)}
            </span>
          ) : null}
        </span>
      }
      description={c.offers.description}
      icon={<Inbox />}
    >
      {error ? (
        <ErrorState compact description={c.offers.loadError} onRetry={() => void load()} />
      ) : offers === null ? (
        <LoadingState variant="list" count={2} />
      ) : offers.length === 0 ? (
        <EmptyState compact icon={<Inbox />} title={c.offers.emptyTitle} description={c.offers.emptyDescription} />
      ) : (
        <ul className="grid gap-3 lg:grid-cols-2">
          {offers.map((offer) => (
            <li key={offer.offerId}>
              <OfferCard
                offer={offer}
                now={now}
                busy={busyId === offer.offerId}
                disabled={busyId !== null}
                onAccept={() => void accept(offer)}
                onDecline={() => setDeclining(offer)}
              />
            </li>
          ))}
        </ul>
      )}

      {confirmDialog}
      <ConfirmDialog
        open={declining !== null}
        onOpenChange={(open) => {
          if (!open) setDeclining(null);
        }}
        title={c.offers.declineTitle}
        description={c.offers.declineDescription}
        reasonRequired
        reasonLabel={c.offers.declineReasonLabel}
        reasonPlaceholder={c.offers.declineReasonPlaceholder}
        confirmLabel={c.offers.declineConfirm}
        tone="destructive"
        onConfirm={(reason) => (declining ? decline(declining, reason) : undefined)}
      />
    </Section>
  );
}

function OfferCard({
  offer,
  now,
  busy,
  disabled,
  onAccept,
  onDecline,
}: {
  offer: CabinOffer;
  now: number;
  busy: boolean;
  disabled: boolean;
  onAccept: () => void;
  onDecline: () => void;
}) {
  const { t, locale } = useI18n();
  const c = t.cabin;
  const expired = isOfferExpired(offer.respondBy, now);
  const area = deliveryAreaText(offer.order, locale);

  return (
    <article className="flex h-full flex-col gap-4 rounded-md border border-border bg-card p-4 shadow-sm">
      <div className="flex flex-wrap items-start justify-between gap-x-3 gap-y-2">
        <div className="flex min-w-0 flex-col gap-0.5">
          <Link
            href={`/dashboard/cabin-orders/${offer.order.id}`}
            className="truncate font-semibold text-foreground hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            {modelName(offer.order, t, locale)}
          </Link>
          <span className="text-xs text-muted-foreground">
            {c.common.orderNumber}: <bdi dir="ltr">{offer.order.orderNumber}</bdi>
          </span>
        </div>
        <div className="flex flex-col items-end gap-0.5">
          <span className="text-xs text-muted-foreground">{c.common.yourPrice}</span>
          <Money amount={offer.yourPrice} className="text-lg font-bold text-foreground" />
        </div>
      </div>

      <dl className="grid grid-cols-1 gap-2 text-sm sm:grid-cols-2">
        <OfferFact icon={<Ruler />} label={c.common.dimensions}>
          <bdi dir="ltr">{dimensionsText(offer.order, t, locale)}</bdi>
        </OfferFact>
        <OfferFact icon={<DoorOpen />} label={c.common.doors}>
          {doorsText(offer.order, t, locale)}
        </OfferFact>
        <OfferFact icon={<MapPin />} label={c.common.deliveryArea} className="sm:col-span-2">
          {area ?? t.common.notAvailable}
        </OfferFact>
      </dl>

      <div className="mt-auto flex flex-wrap items-center justify-between gap-3 border-t border-border pt-3">
        <OfferCountdown respondBy={offer.respondBy} now={now} />
        <div className="flex flex-wrap items-center gap-2">
          <Button asChild variant="ghost" size="sm">
            <Link href={`/dashboard/cabin-orders/${offer.order.id}`}>{c.offers.viewDetails}</Link>
          </Button>
          {!expired ? (
            <>
              <Button variant="outline" size="sm" onClick={onDecline} disabled={disabled}>
                <X aria-hidden="true" />
                {c.common.decline}
              </Button>
              <Button variant="electric" size="sm" onClick={onAccept} disabled={disabled}>
                {busy ? <ButtonLoading /> : <Check aria-hidden="true" />}
                {busy ? c.common.accepting : c.common.accept}
              </Button>
            </>
          ) : null}
        </div>
      </div>
    </article>
  );
}

function OfferFact({
  icon,
  label,
  children,
  className,
}: {
  icon: React.ReactNode;
  label: React.ReactNode;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("flex min-w-0 items-start gap-2", className)}>
      <span className="mt-0.5 text-muted-foreground [&_svg]:size-4" aria-hidden="true">
        {icon}
      </span>
      <div className="flex min-w-0 flex-col">
        <dt className="text-xs text-muted-foreground">{label}</dt>
        <dd className="break-words font-medium text-foreground">{children}</dd>
      </div>
    </div>
  );
}

/* ───────────────────────────── Orders list ───────────────────────────── */

function OrdersList({ version }: { version: number }) {
  const { t, locale } = useI18n();
  const c = t.cabin;

  const [orders, setOrders] = React.useState<CabinOrder[] | null>(null);
  const [error, setError] = React.useState<unknown>(null);
  const [tab, setTab] = React.useState<Tab>("active");

  const load = React.useCallback(async () => {
    setError(null);
    try {
      const data = await apiClient.getCabinOrders();
      setOrders(Array.isArray(data) ? data : []);
    } catch (err) {
      setError(err);
    }
  }, []);

  React.useEffect(() => {
    void load();
  }, [load, version]);

  const counts = React.useMemo(() => {
    const list = orders ?? [];
    const countOf = (statuses: CabinOrderStatus[]) => list.filter((o) => statuses.includes(o.status)).length;
    return {
      active: countOf(TAB_STATUSES.active),
      shipped: countOf(TAB_STATUSES.shipped),
      delivered: countOf(TAB_STATUSES.delivered),
      cancelled: countOf(TAB_STATUSES.cancelled),
      all: list.length,
    };
  }, [orders]);

  const visible = React.useMemo(() => {
    const list = orders ?? [];
    return tab === "all" ? list : list.filter((o) => TAB_STATUSES[tab].includes(o.status));
  }, [orders, tab]);

  const options: FilterOption<Tab>[] = [
    { value: "active", label: c.orders.tabConfirmed, count: orders ? counts.active : undefined },
    { value: "shipped", label: c.orders.tabShipped, count: orders ? counts.shipped : undefined },
    { value: "delivered", label: c.orders.tabDelivered, count: orders ? counts.delivered : undefined },
    { value: "cancelled", label: c.orders.tabCancelled, count: orders ? counts.cancelled : undefined },
    { value: "all", label: c.orders.tabAll, count: orders ? counts.all : undefined },
  ];

  const columns: ResponsiveColumn<CabinOrder>[] = [
    {
      key: "number",
      header: c.common.orderNumber,
      cell: (o) => <bdi dir="ltr">{o.orderNumber}</bdi>,
      mobile: "title",
    },
    {
      key: "model",
      header: c.common.model,
      cell: (o) => modelName(o, t, locale),
      mobile: "subtitle",
    },
    {
      key: "date",
      header: c.common.date,
      cell: (o) => <DateText value={o.createdAt} />,
    },
    {
      key: "price",
      header: c.common.yourPrice,
      cell: (o) => <Money amount={o.manufacturerPrice} className="font-semibold" />,
    },
    {
      key: "deposit",
      header: c.common.deposit,
      cell: (o) => <StatusBadge kind="deposit" status={o.depositStatus} className="whitespace-normal text-center" />,
    },
    {
      key: "status",
      header: c.common.status,
      cell: (o) => <StatusBadge kind="cabinOrder" status={o.status} />,
      mobile: "badge",
    },
  ];

  return (
    <Section title={c.orders.sectionTitle} icon={<ClipboardList />} contentClassName="flex flex-col gap-4">
      <FilterTabs value={tab} onChange={setTab} options={options} ariaLabel={c.orders.filterLabel} />
      {error ? (
        <ErrorState compact description={c.orders.loadError} onRetry={() => void load()} />
      ) : orders === null ? (
        <LoadingState variant="table" count={4} />
      ) : (
        <ResponsiveTable
          data={visible}
          columns={columns}
          getRowKey={(o) => o.id}
          rowHref={(o) => `/dashboard/cabin-orders/${o.id}`}
          empty={
            <EmptyState
              compact
              icon={<Box />}
              title={c.orders.emptyTitle}
              description={tab === "all" ? c.orders.emptyDescription : c.orders.emptyFilteredDescription}
            />
          }
        />
      )}
    </Section>
  );
}
