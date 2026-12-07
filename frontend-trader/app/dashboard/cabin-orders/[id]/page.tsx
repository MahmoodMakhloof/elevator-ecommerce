"use client";

import * as React from "react";
import { useParams, useRouter } from "next/navigation";
import { toast } from "react-hot-toast";
import {
  AlertTriangle,
  Ban,
  Banknote,
  Check,
  CircleCheck,
  Inbox,
  ListChecks,
  Lock,
  Package,
  Ruler,
  Truck,
  User,
  X,
} from "lucide-react";

import { ShipCabinDialog } from "@/components/cabin/ShipCabinDialog";
import { RoleGate } from "@/components/RoleGate";
import {
  ConfirmDialog,
  DateText,
  ErrorState,
  InfoList,
  InfoRow,
  LoadingState,
  Money,
  PageHeader,
  Section,
  StatusBadge,
  useConfirm,
} from "@/components/portal";
import { Button } from "@/components/ui/button";
import { ButtonLoading } from "@/components/ui/loading";
import { apiClient } from "@/lib/api/client";
import { getErrorMessage, getErrorStatus } from "@/lib/api/errors";
import { interpolate, useI18n, type Messages } from "@/lib/i18n";
import type { CabinDesignLine, CabinOrderDetail, CabinOrderStatus } from "@/lib/types";
import { FloorIndicator } from "@/components/portal/floor-indicator";
import { CABIN_FLOORS, cabinFloor } from "@/lib/cabin-floors";
import { cn, formatCurrency, formatDate, formatNumber } from "@/lib/utils";
import { isDoorFrameFinish } from "@/lib/cabin-finish";
import { handrailOnGlass, mainWallFinish, optionName, wallSpecs } from "@/lib/cabin-build-spec";

import {
  acceptErrorMessage,
  CANCELLABLE_STATUSES,
  deliveryAreaText,
  dimensionsText,
  doorsText,
  isOfferExpired,
  modelName,
  elevatorTypeText,
  ratedLoadText,
  doorOpeningText,
  OfferCountdown,
  useNow,
} from "../_components/cabin-shared";
import { LandingSpecSection, ProBuildSpec } from "../_components/build-spec-pro";

const LIST_HREF = "/dashboard/cabin-orders";

/** Deposit states in which the platform hasn't confirmed the money yet. */
const DEPOSIT_UNCONFIRMED = ["PENDING", "RECEIPT_SUBMITTED"];

export default function CabinOrderDetailPage() {
  return (
    <RoleGate allow={["CABIN_MANUFACTURER"]}>
      <CabinOrderDetailInner />
    </RoleGate>
  );
}

function CabinOrderDetailInner() {
  const params = useParams();
  const router = useRouter();
  const id = params?.id as string;
  const { t, locale } = useI18n();
  const c = t.cabin;
  const d = c.detail;
  const now = useNow(30_000);
  const { confirm, confirmDialog } = useConfirm();

  const [order, setOrder] = React.useState<CabinOrderDetail | null>(null);
  const [error, setError] = React.useState<unknown>(null);
  const [busy, setBusy] = React.useState<string | null>(null);
  const [shipOpen, setShipOpen] = React.useState(false);
  const [declineOpen, setDeclineOpen] = React.useState(false);

  const load = React.useCallback(async () => {
    if (!id) return;
    setError(null);
    try {
      setOrder(await apiClient.getCabinOrder(id));
    } catch (err) {
      setOrder(null);
      setError(err);
    }
  }, [id]);

  React.useEffect(() => {
    void load();
  }, [load]);

  if (error) {
    const notFound = getErrorStatus(error) === 404;
    return (
      <div className="flex flex-col gap-6">
        <PageHeader title={c.orders.title} backHref={LIST_HREF} backLabel={d.backToList} />
        <ErrorState
          title={notFound ? d.notFoundTitle : undefined}
          description={notFound ? d.notFoundDescription : getErrorMessage(error, t, d.loadError)}
          onRetry={notFound ? undefined : () => void load()}
        />
      </div>
    );
  }

  if (!order) return <LoadingState variant="detail" />;

  const offer = order.offer;
  const offerExpired = offer ? isOfferExpired(offer.respondBy, now) : false;
  const isCancelled = order.status === "CANCELLED";

  /* ── actions ── */

  const nextStep = offer ? null : getNextStep(order, d, locale);
  const depositGated = nextStep?.status === "CONFIRMED" && DEPOSIT_UNCONFIRMED.includes(order.depositStatus);
  const canCancel = !offer && (CANCELLABLE_STATUSES as readonly string[]).includes(order.status);

  const advance = async () => {
    if (!nextStep) return;
    // «تم الشحن» asks for an optional shipping note and expected arrival.
    if (nextStep.status === "SHIPPED") {
      setShipOpen(true);
      return;
    }
    const { confirmed } = await confirm({
      title: nextStep.confirmTitle,
      description: nextStep.confirmDescription,
      confirmLabel: nextStep.label,
    });
    if (!confirmed) return;
    setBusy(nextStep.status);
    try {
      setOrder({ ...(await apiClient.updateCabinOrderStatus(order.id, nextStep.status)), offer: null });
      toast.success(d.statusUpdated);
    } catch (err) {
      toast.error(getErrorMessage(err, t));
      void load();
    } finally {
      setBusy(null);
    }
  };

  const ship = async (shipping: { shippingNote?: string; shippingEta?: string }) => {
    setBusy("SHIPPED");
    try {
      setOrder({ ...(await apiClient.updateCabinOrderStatus(order.id, "SHIPPED", undefined, shipping)), offer: null });
      toast.success(d.statusUpdated);
    } catch (err) {
      toast.error(getErrorMessage(err, t));
      void load();
    } finally {
      setBusy(null);
    }
  };

  const cancelOrder = async () => {
    // Dismissing the dialog resolves { confirmed: false } and never cancels.
    const { confirmed, reason } = await confirm({
      title: d.cancelTitle,
      description: d.cancelWarning,
      tone: "destructive",
      withReason: true,
      reasonRequired: true,
      reasonLabel: d.cancelReasonLabel,
      reasonPlaceholder: d.cancelReasonPlaceholder,
      confirmLabel: d.cancelConfirm,
      cancelLabel: d.cancelKeep,
    });
    if (!confirmed || !reason) return;
    setBusy("CANCELLED");
    try {
      setOrder({ ...(await apiClient.updateCabinOrderStatus(order.id, "CANCELLED", reason)), offer: null });
      toast.success(d.cancelled);
    } catch (err) {
      toast.error(getErrorMessage(err, t));
      void load();
    } finally {
      setBusy(null);
    }
  };

  const acceptOffer = async () => {
    const { confirmed } = await confirm({
      title: c.offers.acceptTitle,
      description: c.offers.acceptDescription,
      confirmLabel: c.offers.acceptConfirm,
    });
    if (!confirmed) return;
    setBusy("accept");
    try {
      setOrder(await apiClient.acceptCabinOrder(order.id));
      toast.success(c.offers.accepted);
    } catch (err) {
      toast.error(acceptErrorMessage(err, t));
      void load();
    } finally {
      setBusy(null);
    }
  };

  const declineOffer = async (reason?: string) => {
    await apiClient.rejectCabinOrder(order.id, reason ?? "");
    toast.success(c.offers.declined);
    router.push(LIST_HREF);
  };

  const headerActions = offer ? null : (
    <>
      {canCancel ? (
        <Button variant="outline" onClick={() => void cancelOrder()} disabled={busy !== null} className="text-destructive hover:text-destructive">
          {busy === "CANCELLED" ? <ButtonLoading /> : <Ban aria-hidden="true" />}
          {d.cancel}
        </Button>
      ) : null}
      {nextStep ? (
        <Button variant="electric" onClick={() => void advance()} disabled={busy !== null || depositGated}>
          {busy === nextStep.status ? <ButtonLoading /> : depositGated ? <Lock aria-hidden="true" /> : nextStep.icon}
          {nextStep.label}
        </Button>
      ) : null}
    </>
  );

  return (
    <div className="flex flex-col gap-6">
      {confirmDialog}
      {nextStep?.status === "SHIPPED" ? (
        <ShipCabinDialog
          open={shipOpen}
          onOpenChange={setShipOpen}
          title={nextStep.confirmTitle}
          description={nextStep.confirmDescription}
          confirmLabel={nextStep.label}
          onConfirm={ship}
        />
      ) : null}
      <ConfirmDialog
        open={declineOpen}
        onOpenChange={setDeclineOpen}
        title={c.offers.declineTitle}
        description={c.offers.declineDescription}
        reasonRequired
        reasonLabel={c.offers.declineReasonLabel}
        reasonPlaceholder={c.offers.declineReasonPlaceholder}
        confirmLabel={c.offers.declineConfirm}
        tone="destructive"
        onConfirm={declineOffer}
      />

      <PageHeader
        className="mb-0 md:mb-0"
        backHref={LIST_HREF}
        backLabel={d.backToList}
        title={<bdi dir="ltr">{order.orderNumber}</bdi>}
        meta={
          offer ? (
            <StatusBadge kind="cabinOffer" status="PENDING" />
          ) : (
            <StatusBadge kind="cabinOrder" status={order.status} />
          )
        }
        description={
          <>
            {modelName(order, t, locale)} · <DateText value={order.createdAt} />
          </>
        }
        actions={headerActions}
      />

      {depositGated ? (
        <Banner tone="warning" icon={<Lock />}>
          {d.depositGate}
        </Banner>
      ) : null}

      {offer ? (
        <section
          aria-labelledby="offer-banner-title"
          className="flex flex-col gap-4 rounded-md border border-warning/30 bg-warning-soft p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5"
        >
          <div className="flex min-w-0 items-start gap-3">
            <span className="mt-0.5 text-warning [&_svg]:size-5" aria-hidden="true">
              <Inbox />
            </span>
            <div className="flex min-w-0 flex-col gap-1">
              <h2 id="offer-banner-title" className="font-semibold text-foreground">
                {d.offerBannerTitle}
              </h2>
              <p className="text-sm text-foreground/80">{d.offerBannerDescription}</p>
              <OfferCountdown respondBy={offer.respondBy} now={now} />
            </div>
          </div>
          {!offerExpired ? (
            <div className="flex flex-wrap items-center gap-2">
              <Button variant="outline" onClick={() => setDeclineOpen(true)} disabled={busy !== null}>
                <X aria-hidden="true" />
                {c.common.decline}
              </Button>
              <Button variant="electric" onClick={() => void acceptOffer()} disabled={busy !== null}>
                {busy === "accept" ? <ButtonLoading /> : <Check aria-hidden="true" />}
                {busy === "accept" ? c.common.accepting : c.common.accept}
              </Button>
            </div>
          ) : null}
        </section>
      ) : null}

      {isCancelled ? <CancellationBanner order={order} /> : null}

      <div className="grid gap-4 lg:grid-cols-3 lg:gap-6">
        <div className="flex min-w-0 flex-col gap-4 lg:col-span-2 lg:gap-6">
          <DesignSection order={order} />
          <BuildSpecSection order={order} />
          <LandingSpecSection order={order} />
          <CustomerSection order={order} />
        </div>
        <div className="flex min-w-0 flex-col gap-4 lg:gap-6">
          <MoneySection order={order} />
          {offer ? null : <TimelineSection order={order} />}
        </div>
      </div>
    </div>
  );
}

/* ───────────────────────────── helpers ───────────────────────────── */

interface NextStep {
  status: CabinOrderStatus;
  label: string;
  confirmTitle: string;
  confirmDescription: string;
  icon: React.ReactNode;
}

function getNextStep(
  order: CabinOrderDetail,
  d: Messages["cabin"]["detail"],
  locale: "ar" | "en",
): NextStep | null {
  switch (order.status) {
    case "PENDING":
      return {
        status: "CONFIRMED",
        label: d.startProduction,
        confirmTitle: d.startProductionTitle,
        confirmDescription: d.startProductionDescription,
        icon: <Package aria-hidden="true" />,
      };
    case "CONFIRMED":
    case "PROCESSING":
      return {
        status: "SHIPPED",
        label: d.markShipped,
        confirmTitle: d.markShippedTitle,
        confirmDescription: d.markShippedDescription,
        icon: <Truck aria-hidden="true" />,
      };
    case "SHIPPED":
      return {
        status: "DELIVERED",
        label: d.markDelivered,
        confirmTitle: d.markDeliveredTitle,
        confirmDescription:
          order.amountToCollectFromCustomer > 0
            ? interpolate(d.markDeliveredDescription, {
                amount: formatCurrency(order.amountToCollectFromCustomer, locale),
              })
            : d.markDeliveredNoCollect,
        icon: <CircleCheck aria-hidden="true" />,
      };
    default:
      return null;
  }
}

function Banner({
  tone,
  icon,
  title,
  children,
}: {
  tone: "warning" | "danger" | "neutral";
  icon: React.ReactNode;
  title?: React.ReactNode;
  children?: React.ReactNode;
}) {
  return (
    <div
      role={tone === "danger" ? "alert" : "status"}
      className={cn(
        "flex items-start gap-3 rounded-md border p-4 text-sm",
        tone === "warning" && "border-warning/30 bg-warning-soft",
        tone === "danger" && "border-destructive/30 bg-destructive-soft",
        tone === "neutral" && "border-border bg-muted"
      )}
    >
      <span
        className={cn(
          "mt-0.5 [&_svg]:size-5",
          tone === "warning" && "text-warning",
          tone === "danger" && "text-destructive",
          tone === "neutral" && "text-muted-foreground"
        )}
        aria-hidden="true"
      >
        {icon}
      </span>
      <div className="flex min-w-0 flex-col gap-1">
        {title ? <p className="font-semibold text-foreground">{title}</p> : null}
        {children ? <div className="text-foreground/80">{children}</div> : null}
      </div>
    </div>
  );
}

function CancellationBanner({ order }: { order: CabinOrderDetail }) {
  const { t } = useI18n();
  const d = t.cabin.detail;
  const by = order.cancelledBy
    ? (t.cabin.cancelledBy as Record<string, string>)[order.cancelledBy] ?? t.cabin.cancelledBy.unknown
    : null;

  let depositOutcome: string | null = null;
  if (order.depositStatus === "REFUNDED") depositOutcome = d.depositRefunded;
  else if (order.depositStatus === "FORFEITED") depositOutcome = d.depositForfeited;
  else if (order.depositStatus === "CONFIRMED" || order.depositStatus === "RECEIPT_SUBMITTED")
    depositOutcome = d.depositWillRefund;

  return (
    <Banner tone="danger" icon={<AlertTriangle />} title={d.cancellationTitle}>
      <dl className="flex flex-col gap-1">
        {by ? (
          <div className="flex flex-wrap gap-x-1.5">
            <dt className="text-muted-foreground">{d.cancelledByLabel}:</dt>
            <dd className="font-medium text-foreground">{by}</dd>
          </div>
        ) : null}
        {order.cancellationReason ? (
          <div className="flex flex-wrap gap-x-1.5">
            <dt className="text-muted-foreground">{d.cancellationReason}:</dt>
            <dd className="break-words font-medium text-foreground">{order.cancellationReason}</dd>
          </div>
        ) : null}
        {depositOutcome ? <dd className="font-medium text-foreground">{depositOutcome}</dd> : null}
      </dl>
    </Banner>
  );
}

/* ───────────────────────────── sections ───────────────────────────── */

interface LineGroup {
  key: string;
  label: string;
  options: string[];
}

function groupLines(
  lines: CabinDesignLine[],
  t: Messages,
  locale: "ar" | "en",
  elevatorType: string | null | undefined,
): LineGroup[] {
  const groups = new Map<string, LineGroup>();
  lines.forEach((line) => {
    // groupCode is the stable identity; names can repeat across groups.
    const key = line.groupCode ?? line.groupName ?? "__other";
    const label = isDoorFrameFinish(elevatorType, line.groupCode)
      ? t.cabin.doorFrameFinish
      : (locale === "ar" ? line.groupNameAr || line.groupName : line.groupName || line.groupNameAr) ||
        t.cabin.detail.otherGroup;
    const option = (locale === "ar" ? line.optionNameAr || line.optionName : line.optionName || line.optionNameAr) || "";
    const existing = groups.get(key);
    if (existing) {
      if (option) existing.options.push(option);
    } else {
      groups.set(key, { key, label, options: option ? [option] : [] });
    }
  });
  return Array.from(groups.values());
}

function DesignSection({ order }: { order: CabinOrderDetail }) {
  const { t, locale } = useI18n();
  const d = t.cabin.detail;
  const n = (v: number) => formatNumber(v, locale);
  const groups = groupLines(order.design?.lines ?? [], t, locale, order.design?.elevatorType);
  const doors = order.design?.doorPlacements ?? [];
  const cop = order.design?.copPlacement ?? null;
  const wallLabel = (wall: string) => (t.cabin.walls as Record<string, string>)[wall] ?? wall;

  return (
    <Section title={d.design} icon={<Package />} contentClassName="flex flex-col gap-5">
      <InfoList>
        <InfoRow label={t.cabin.common.model} value={modelName(order, t, locale)} />
        {order.design?.name ? <InfoRow label={t.cabin.common.designName} value={order.design.name} /> : null}
        <InfoRow label={t.cabin.common.elevatorType} value={elevatorTypeText(order, t)} />
        <InfoRow label={t.cabin.common.ratedLoad} value={ratedLoadText(order, t, locale)} />
        <InfoRow label={t.cabin.common.dimensions} value={dimensionsText(order, t, locale)} ltr />
        <InfoRow label={t.cabin.common.doors} value={doorsText(order, t, locale)} />
        {order.design?.estimatedLeadTimeDays != null ? (
          <InfoRow
            label={d.leadTime}
            value={interpolate(d.leadTimeValue, { days: n(order.design.estimatedLeadTimeDays) })}
          />
        ) : null}
      </InfoList>

      {doors.length > 0 ? (
        <div className="flex flex-col gap-2">
          <h3 className="text-sm font-semibold text-foreground">{d.doorPlacements}</h3>
          <ol className="flex flex-col gap-1.5 text-sm text-foreground/90">
            {doors.map((door, index) => (
              <li key={`${door.wall}-${door.offsetMm}-${index}`} className="rounded bg-surface px-3 py-2">
                {interpolate(door.heightMm ? d.doorSpec : d.doorSpecNoHeight, {
                  n: n(index + 1),
                  wall: wallLabel(door.wall),
                  opening: doorOpeningText(door.opening, t, order.design?.elevatorType),
                  offset: n(door.offsetMm),
                  width: n(door.widthMm),
                  height: n(door.heightMm ?? 0),
                })}
              </li>
            ))}
          </ol>
        </div>
      ) : null}

      {cop ? (
        <div className="flex flex-col gap-2">
          <h3 className="text-sm font-semibold text-foreground">{d.copPlacement}</h3>
          <p className="rounded bg-surface px-3 py-2 text-sm text-foreground/90">
            {interpolate(d.copPlacementValue, {
              wall: wallLabel(cop.wall),
              offset: n(cop.offsetMm),
              width: n(cop.widthMm),
            })}
          </p>
        </div>
      ) : null}

      <div className="flex flex-col gap-2">
        <h3 className="text-sm font-semibold text-foreground">{d.options}</h3>
        {groups.length === 0 ? (
          <p className="text-sm text-muted-foreground">{d.noOptions}</p>
        ) : (
          <InfoList className="rounded border border-border px-3">
            {groups.map((group) => (
              <InfoRow
                key={group.key}
                label={group.label}
                value={group.options.length ? group.options.join(locale === "ar" ? "، " : ", ") : null}
              />
            ))}
          </InfoList>
        )}
      </div>

      {order.notes ? (
        <div className="flex flex-col gap-1 rounded bg-surface p-3 text-sm">
          <span className="text-xs font-medium text-muted-foreground">{d.customerNotes}</span>
          <p className="whitespace-pre-line break-words text-foreground">{order.notes}</p>
        </div>
      ) : null}
    </Section>
  );
}

/**
 * The order's frozen layout: each wall's finish, the fixtures and where they
 * go, lighting and control-panel details — what the factory builds. A null
 * layout is Montra's recommended placement.
 */
function BuildSpecSection({ order }: { order: CabinOrderDetail }) {
  const { t, locale } = useI18n();
  const b = t.cabin.buildSpec;
  const layout = order.design?.layout ?? null;
  const n = (v: number) => formatNumber(v, locale);
  const sep = locale === "ar" ? "، " : ", ";
  const wallLabel = (wall: string) => (t.cabin.walls as Record<string, string>)[wall] ?? wall;
  const main = mainWallFinish(order.design?.lines, locale);
  const mainLabel = main ? interpolate(b.mainFinishNamed, { finish: main }) : b.mainFinish;
  /** A resolved finish; null = the main wall finish. */
  const finishLabel = (ref: { name: string | null; nameAr: string | null } | null) =>
    ref ? optionName(ref, locale) ?? b.unknownFinish : mainLabel;

  if (!layout) {
    return (
      <Section title={b.title} icon={<Ruler />}>
        <div className="flex flex-col gap-1 rounded bg-surface p-3 text-sm">
          <span className="font-medium text-foreground">{b.recommendedTitle}</span>
          <p className="text-muted-foreground">{b.recommendedDescription}</p>
        </div>
      </Section>
    );
  }

  const rail = layout.handrail;
  const railWalls = rail?.walls ?? [];
  const railGlass = handrailOnGlass(layout);
  const mirror = layout.mirror;
  const panel = layout.featurePanel;
  const lighting = layout.lighting;
  const cop = layout.cop;
  const skirting = layout.skirtingMm ?? 0;

  return (
    <Section title={b.title} description={b.description} icon={<Ruler />} contentClassName="flex flex-col gap-5">
      <div className="flex flex-col gap-2">
        <h3 className="text-sm font-semibold text-foreground">{b.walls}</h3>
        <InfoList className="rounded border border-border px-3">
          {wallSpecs(layout).map((w) => (
            <InfoRow
              key={w.wall}
              label={wallLabel(w.wall)}
              value={
                w.kind === "glass"
                  ? b.glassWall
                  : w.split
                    ? interpolate(b.splitWall, {
                        height: n(w.split.heightMm),
                        lower: finishLabel(w.split.lowerFinish),
                        upper: finishLabel(w.finish),
                      })
                    : finishLabel(w.finish)
              }
            />
          ))}
          <InfoRow label={b.doorFinish} value={finishLabel(layout.doorFinish)} />
          <InfoRow
            label={b.skirting}
            value={
              skirting > 0
                ? interpolate(b.skirtingValue, { height: n(skirting), finish: finishLabel(layout.skirtingFinish) })
                : b.noSkirting
            }
          />
        </InfoList>
      </div>

      <InfoList>
        <InfoRow
          label={b.handrail}
          stacked
          value={
            railWalls.length ? (
              <span className="flex flex-col gap-0.5">
                <span>
                  {interpolate(rail?.heightMm != null ? b.handrailValue : b.handrailNoHeight, {
                    walls: railWalls.map(wallLabel).join(sep),
                    height: n(rail?.heightMm ?? 0),
                  })}
                </span>
                {railGlass.length ? (
                  <span className="text-xs font-normal text-muted-foreground">
                    {interpolate(b.handrailOnGlass, { walls: railGlass.map(wallLabel).join(sep) })}
                  </span>
                ) : null}
              </span>
            ) : (
              b.noHandrail
            )
          }
        />
        <InfoRow
          label={b.mirror}
          stacked
          value={
            mirror
              ? interpolate(b.mirrorValue, {
                  wall: wallLabel(mirror.wall),
                  offset: n(mirror.offsetMm),
                  width: n(mirror.widthMm),
                  height: n(mirror.heightMm),
                  bottom: n(mirror.bottomMm),
                })
              : b.noMirror
          }
        />
        <InfoRow
          label={b.featurePanel}
          stacked
          value={
            panel ? (
              <span className="flex flex-col gap-0.5">
                <span>
                  {interpolate(b.featurePanelValue, {
                    wall: wallLabel(panel.wall),
                    offset: n(panel.offsetMm),
                    width: n(panel.widthMm),
                    finish: panel.finish ? optionName(panel.finish, locale) ?? b.unknownFinish : b.featurePanelContrast,
                  })}
                </span>
                {panel.led ? <span className="text-xs font-normal text-muted-foreground">{b.featurePanelLed}</span> : null}
              </span>
            ) : (
              b.noFeaturePanel
            )
          }
        />
        <InfoRow
          label={b.lighting}
          stacked
          value={
            lighting ? (
              <span className="flex flex-col gap-0.5">
                <span>
                  {interpolate(b.lightingValue, {
                    temperature: b.temperatures[lighting.temperature] ?? lighting.temperature,
                    brightness: n(lighting.brightness),
                  })}
                </span>
                <span className="text-xs font-normal text-muted-foreground">
                  {b.lightingCove}: {lighting.cove ? b.yes : b.no}
                </span>
              </span>
            ) : (
              b.lightingDefault
            )
          }
        />
      </InfoList>

      <div className="flex flex-col gap-2">
        <h3 className="text-sm font-semibold text-foreground">{b.cop}</h3>
        {cop ? (
          <InfoList className="rounded border border-border px-3">
            <InfoRow label={b.copButtons} value={b.buttons[cop.buttons] ?? cop.buttons} />
            <InfoRow label={b.copDisplay} value={b.displays[cop.display] ?? cop.display} />
            <InfoRow label={b.copBraille} value={cop.braille ? b.yes : b.no} />
          </InfoList>
        ) : (
          <p className="text-sm text-muted-foreground">{b.copDefault}</p>
        )}
      </div>

      {/* Design control v2: panels, rails, every panel and mirror, styles, ceiling, floor, car door. */}
      <ProBuildSpec layout={layout} dimensions={order.design?.dimensions} />
    </Section>
  );
}

const ADDRESS_KEYS = [
  "street",
  "address",
  "addressLine1",
  "addressLine2",
  "building",
  "floor",
  "apartment",
  "area",
  "district",
  "city",
  "governorate",
  "state",
];

function formatAddress(address: CabinOrderDetail["shippingAddress"], locale: "ar" | "en"): string | null {
  if (!address) return null;
  if (typeof address === "string") return address.trim() || null;
  const parts = ADDRESS_KEYS.map((key) => address[key])
    .filter((v): v is string | number => (typeof v === "string" && v.trim() !== "") || typeof v === "number")
    .map(String);
  return parts.length ? parts.join(locale === "ar" ? "، " : ", ") : null;
}

function CustomerSection({ order }: { order: CabinOrderDetail }) {
  const { t, locale } = useI18n();
  const d = t.cabin.detail;
  const area = deliveryAreaText(order, locale);
  const revealed = !order.offer && order.customer !== null;
  const phone = order.customer?.phone ?? null;

  return (
    <Section title={d.customerAndDelivery} icon={<User />}>
      {revealed ? (
        <InfoList>
          <InfoRow label={d.customerName} value={order.customer?.name} />
          <InfoRow
            label={d.customerPhone}
            value={
              phone ? (
                <a href={`tel:${phone}`} className="text-primary hover:underline">
                  {phone}
                </a>
              ) : null
            }
            copyText={phone ?? undefined}
            copyable={Boolean(phone)}
            ltr
          />
          <InfoRow label={d.address} value={formatAddress(order.shippingAddress, locale) ?? area} stacked />
        </InfoList>
      ) : (
        <div className="flex flex-col gap-3">
          <InfoList>
            <InfoRow label={t.cabin.common.deliveryArea} value={area} />
          </InfoList>
          <p className="flex items-start gap-2 rounded bg-surface p-3 text-sm text-muted-foreground">
            <Lock className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
            {d.customerHidden}
          </p>
        </div>
      )}
    </Section>
  );
}

function MoneySection({ order }: { order: CabinOrderDetail }) {
  const { t, locale } = useI18n();
  const d = t.cabin.detail;
  const hasDeposit = order.depositStatus !== "NOT_REQUIRED" && Number(order.depositAmount) > 0;
  const isCancelled = order.status === "CANCELLED";
  const showPayout = hasDeposit && !isCancelled && order.depositStatus !== "REFUNDED";

  return (
    <Section title={d.money} icon={<Banknote />}>
      <div className="flex flex-col gap-4">
        <div className="flex flex-col gap-1 rounded bg-accent/60 p-3">
          <span className="text-sm text-muted-foreground">{d.yourPrice}</span>
          <Money amount={order.manufacturerPrice} className="text-2xl font-bold text-foreground" />
          <span className="text-xs text-muted-foreground">{d.yourPriceHint}</span>
        </div>

        <InfoList>
          {hasDeposit ? (
            <InfoRow
              label={d.depositHeld}
              stacked
              value={
                <span className="flex flex-wrap items-center gap-2">
                  <Money amount={order.depositAmount} />
                  <StatusBadge kind="deposit" status={order.depositStatus} className="whitespace-normal" />
                </span>
              }
            />
          ) : (
            <InfoRow
              label={t.cabin.common.deposit}
              value={<StatusBadge kind="deposit" status={order.depositStatus} />}
            />
          )}
          {!isCancelled ? (
            <InfoRow label={d.collectOnDelivery} value={<Money amount={order.amountToCollectFromCustomer} />} stacked />
          ) : null}
          {showPayout ? (
            <InfoRow
              label={d.payoutAfterSettlement}
              stacked
              value={
                <span className="flex flex-col gap-0.5">
                  <Money amount={order.depositPayoutAmount} />
                  {order.depositSettledAt ? (
                    <span className="text-xs font-normal text-muted-foreground">
                      {interpolate(d.settledOn, { date: formatDate(order.depositSettledAt, { locale }) })}
                    </span>
                  ) : null}
                </span>
              }
            />
          ) : null}
        </InfoList>
      </div>
    </Section>
  );
}

function TimelineSection({ order }: { order: CabinOrderDetail }) {
  const { t } = useI18n();
  const d = t.cabin.detail;

  const rank: Record<string, number> = { PENDING: 0, CONFIRMED: 1, PROCESSING: 1, SHIPPED: 2, DELIVERED: 3 };
  const reached = order.status === "CANCELLED" ? -1 : rank[order.status] ?? 0;

  const steps: Array<{ key: string; label: string; date: string | null; done: boolean; current: boolean }> = [
    { key: "placed", label: d.stepPlaced, date: order.createdAt, done: true, current: reached === 0 },
    { key: "production", label: d.stepInProduction, date: null, done: reached >= 1, current: reached === 1 },
    { key: "shipped", label: d.stepShipped, date: order.shippedAt, done: reached >= 2 || Boolean(order.shippedAt), current: reached === 2 },
    { key: "delivered", label: d.stepDelivered, date: order.deliveredAt, done: reached >= 3, current: reached === 3 },
  ];

  const visibleSteps =
    order.status === "CANCELLED"
      ? [
          ...steps.filter((s) => s.key === "placed" || (s.key === "shipped" && s.done)),
          { key: "cancelled", label: d.stepCancelled, date: order.updatedAt, done: true, current: true },
        ]
      : steps;

  const floor = cabinFloor(order);
  const floorLabels = CABIN_FLOORS.map((k) => d.floors[k]);

  return (
    <Section title={d.timeline} icon={<ListChecks />}>
      {floor !== null ? (
        <FloorIndicator
          steps={floorLabels}
          current={floor}
          label={
            floor >= floorLabels.length
              ? d.floorsDoneA11y
              : interpolate(d.floorsA11y, { n: floor + 1, total: floorLabels.length, label: floorLabels[floor] })
          }
          className="mb-6"
        />
      ) : null}
      <ol aria-label={d.progressLabel} className="flex flex-col">
        {visibleSteps.map((step, index) => {
          const last = index === visibleSteps.length - 1;
          const cancelled = step.key === "cancelled";
          return (
            <li key={step.key} className="relative flex gap-3 pb-5 last:pb-0" aria-current={step.current ? "step" : undefined}>
              {!last ? (
                <span
                  aria-hidden="true"
                  className={cn(
                    "absolute start-[11px] top-6 h-[calc(100%-1.5rem)] w-px",
                    visibleSteps[index + 1]?.done ? "bg-primary" : "bg-border"
                  )}
                />
              ) : null}
              <span
                aria-hidden="true"
                className={cn(
                  "relative z-10 flex size-6 shrink-0 items-center justify-center rounded-full border text-xs [&_svg]:size-3.5",
                  cancelled
                    ? "border-destructive bg-destructive text-destructive-foreground"
                    : step.done
                      ? "border-primary bg-primary text-primary-foreground"
                      : "border-border bg-card text-muted-foreground"
                )}
              >
                {cancelled ? <X /> : step.done ? <Check /> : null}
              </span>
              <div className="flex min-w-0 flex-col gap-0.5">
                <span className={cn("text-sm font-medium", step.done ? "text-foreground" : "text-muted-foreground")}>
                  {step.label}
                </span>
                <span className="text-xs text-muted-foreground">
                  {step.date ? <DateText value={step.date} withTime /> : step.done ? null : d.stepPending}
                </span>
              </div>
            </li>
          );
        })}
      </ol>
    </Section>
  );
}
