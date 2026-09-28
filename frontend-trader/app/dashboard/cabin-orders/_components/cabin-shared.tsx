"use client";

import * as React from "react";
import { Clock } from "lucide-react";

import { getBackendMessage, getErrorMessage, getErrorStatus } from "@/lib/api/errors";
import { interpolate, useI18n, type Messages } from "@/lib/i18n";
import type { CabinOrder } from "@/lib/types";
import { cn, formatNumber } from "@/lib/utils";

type Locale = "ar" | "en";

/** Re-render every `intervalMs` so relative deadlines stay current. */
export function useNow(intervalMs = 30_000): number {
  const [now, setNow] = React.useState(() => Date.now());
  React.useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), intervalMs);
    return () => window.clearInterval(id);
  }, [intervalMs]);
  return now;
}

/** Runs `callback` every `intervalMs` while the tab is visible, and once when it becomes visible again. */
export function useVisiblePolling(callback: () => void, intervalMs = 60_000) {
  const saved = React.useRef(callback);
  React.useEffect(() => {
    saved.current = callback;
  }, [callback]);

  React.useEffect(() => {
    let id: number | null = null;
    const start = () => {
      if (id === null) id = window.setInterval(() => saved.current(), intervalMs);
    };
    const stop = () => {
      if (id !== null) window.clearInterval(id);
      id = null;
    };
    const onVisibility = () => {
      if (document.visibilityState === "visible") {
        saved.current();
        start();
      } else {
        stop();
      }
    };
    if (document.visibilityState === "visible") start();
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      stop();
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [intervalMs]);
}

export function isOfferExpired(respondBy: string | null | undefined, now: number): boolean {
  if (!respondBy) return false;
  const deadline = new Date(respondBy).getTime();
  return Number.isFinite(deadline) && deadline <= now;
}

/** "فاضل 3 ساعة و20 دقيقة" — how long is left to answer an offer. */
export function OfferCountdown({
  respondBy,
  now,
  className,
}: {
  respondBy: string | null | undefined;
  now: number;
  className?: string;
}) {
  const { t, locale } = useI18n();
  const c = t.cabin.offers;
  const n = (v: number) => formatNumber(v, locale);

  let text: string;
  let tone: "muted" | "warning" | "danger" = "muted";
  if (!respondBy) {
    text = c.noDeadline;
  } else {
    const ms = new Date(respondBy).getTime() - now;
    if (!Number.isFinite(ms) || ms <= 0) {
      text = c.expired;
      tone = "danger";
    } else {
      const totalMinutes = Math.max(1, Math.floor(ms / 60_000));
      const days = Math.floor(totalMinutes / 1440);
      const hours = Math.floor((totalMinutes % 1440) / 60);
      const minutes = totalMinutes % 60;
      if (days > 0) text = interpolate(c.timeLeftDays, { days: n(days), hours: n(hours) });
      else if (hours > 0) text = interpolate(c.timeLeftHours, { hours: n(hours), minutes: n(minutes) });
      else text = interpolate(c.timeLeftMinutes, { minutes: n(minutes) });
      if (totalMinutes < 60) tone = "danger";
      else if (totalMinutes < 4 * 60) tone = "warning";
    }
  }

  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 text-sm font-medium",
        tone === "danger" && "text-destructive",
        tone === "warning" && "text-warning",
        tone === "muted" && "text-muted-foreground",
        className
      )}
    >
      <Clock className="size-4 shrink-0" aria-hidden="true" />
      {text}
    </span>
  );
}

/**
 * Friendly text for a failed accept. 400 = the offer expired; 409 = the factory
 * can't take work right now (blocked for dues, at capacity, pricing off).
 */
export function acceptErrorMessage(err: unknown, t: Messages): string {
  const status = getErrorStatus(err);
  const message = getBackendMessage(err) ?? "";
  const c = t.cabin.offers;
  if (status === 400 && /expired/i.test(message)) return c.expiredError;
  if (status === 409) {
    if (/unpaid|dues|blocked/i.test(message)) return c.blockedDues;
    if (/capacity/i.test(message)) return c.atCapacity;
    if (/pricing is switched off/i.test(message)) return c.pricingOff;
    if (/not active/i.test(message)) return c.accountInactive;
    if (/no longer available/i.test(message)) return c.noLongerAvailable;
  }
  return getErrorMessage(err, t);
}

export function modelName(order: Pick<CabinOrder, "design">, t: Messages, locale: Locale): string {
  const model = order.design?.model;
  if (!model) return t.cabin.common.customDesign;
  return locale === "ar" && model.nameAr ? model.nameAr : model.name;
}

export function dimensionsText(order: Pick<CabinOrder, "design">, t: Messages, locale: Locale): string {
  const d = order.design?.dimensions;
  if (!d) return t.common.notAvailable;
  const n = (v: number) => formatNumber(v, locale);
  return interpolate(t.cabin.units.dimensions, {
    width: n(d.widthMm),
    depth: n(d.depthMm),
    height: n(d.heightMm),
  });
}

export function doorsText(order: Pick<CabinOrder, "design">, t: Messages, locale: Locale): string {
  return interpolate(t.cabin.units.doors, { count: formatNumber(order.design?.doorCount ?? 0, locale) });
}

/** Lift type; an order placed before the type was recorded is a passenger lift. */
export function elevatorTypeText(order: Pick<CabinOrder, "design">, t: Messages): string {
  const types = t.cabin.elevatorTypes as Record<string, string>;
  return types[order.design?.elevatorType ?? ""] ?? types.PASSENGER;
}

/** "2٬000 كجم" — persons only for lifts that carry people. */
export function ratedLoadText(order: Pick<CabinOrder, "design">, t: Messages, locale: Locale): string {
  const kg = order.design?.ratedLoadKg;
  if (kg == null) return t.cabin.common.ratedLoadUnknown;
  const persons = order.design?.ratedPersons;
  if (persons && order.design?.elevatorType !== "FREIGHT") {
    return interpolate(t.cabin.units.loadPersons, {
      kg: formatNumber(kg, locale),
      persons: formatNumber(persons, locale),
    });
  }
  return interpolate(t.cabin.units.load, { kg: formatNumber(kg, locale) });
}

/**
 * A door's opening type. Only a HOME car carries its own door leaves; on every
 * other type the car is an opening (jamb frame + sill) and the opening type is
 * the landing door's, so it reads "Landing door: …".
 */
export function doorOpeningText(
  opening: string | null | undefined,
  t: Messages,
  elevatorType?: string | null,
): string {
  const openings = t.cabin.doorOpenings as Record<string, string>;
  const name = opening && openings[opening];
  if (!name) return openings.unknown;
  return elevatorType === "HOME" ? name : interpolate(t.cabin.landingDoorOpening, { opening: name });
}

export function deliveryAreaText(order: Pick<CabinOrder, "deliveryArea">, locale: Locale): string | null {
  const area = order.deliveryArea;
  if (!area) return null;
  const parts = [area.city, area.governorate].filter((p): p is string => Boolean(p && p.trim()));
  return parts.length ? parts.join(locale === "ar" ? "، " : ", ") : null;
}

/** Orders a factory can still move forward. */
export const CANCELLABLE_STATUSES = ["PENDING", "CONFIRMED", "PROCESSING", "SHIPPED"] as const;
