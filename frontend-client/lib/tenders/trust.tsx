"use client";

/**
 * OWNER: agent "COMPLETE-SERVICES". Tender seriousness pieces for the
 * storefront: scale fields (create/edit form), the richer teaser (scale,
 * companies already in, the customer's history and award rate «نسبة الترسية»,
 * reliability) and the after-award follow-up «المشروع ماشي؟» (+ ratings).
 */

import { useState } from "react";
import { Building2, Loader2, Star, Users } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { apiError, useMarket } from "@/components/market/shared";
import { tenderCounts } from "./counts";
import type { BuildingType, CustomerRecord, TenderProgress, TenderScale, ValueBand } from "./types";

export const BUILDING_LABEL: Record<BuildingType, [string, string]> = {
  RESIDENTIAL: ["سكني", "Residential"],
  COMMERCIAL: ["تجاري", "Commercial"],
  ADMINISTRATIVE: ["إداري", "Office"],
  HOSPITAL: ["مستشفى", "Hospital"],
  HOTEL: ["فندق", "Hotel"],
  MALL: ["مول", "Mall"],
  INDUSTRIAL: ["صناعي", "Industrial"],
  GOVERNMENT: ["حكومي", "Government"],
  OTHER: ["أخرى", "Other"],
};
export const VALUE_BAND_LABEL: Record<ValueBand, [string, string]> = {
  UNDER_100K: ["أقل من 100 ألف", "Under 100K"],
  "100K_500K": ["100 – 500 ألف", "100K – 500K"],
  "500K_2M": ["500 ألف – 2 مليون", "500K – 2M"],
  "2M_10M": ["2 – 10 مليون", "2M – 10M"],
  OVER_10M: ["أكثر من 10 مليون", "Over 10M"],
};
export const PROGRESS_LABEL: Record<TenderProgress, [string, string]> = {
  ON_TRACK: ["يسير وفق الخطة", "On track"],
  DELAYED: ["متأخر", "Delayed"],
  STOPPED: ["متوقف", "Stopped"],
};

export type ScaleForm = { buildingType: string; floors: string; elevatorsCount: string; valueBand: string };
export const emptyScale = (s?: TenderScale | null): ScaleForm => ({
  buildingType: s?.buildingType ?? "",
  floors: s?.floors ? String(s.floors) : "",
  elevatorsCount: s?.elevatorsCount ? String(s.elevatorsCount) : "",
  valueBand: s?.valueBand ?? "",
});
/** Form → API body (null clears a field). */
export function scaleBody(f: ScaleForm) {
  const int = (v: string) => (v.trim() && Number.isInteger(Number(v)) && Number(v) > 0 ? Number(v) : null);
  return {
    buildingType: (f.buildingType || null) as BuildingType | null,
    floors: int(f.floors),
    elevatorsCount: int(f.elevatorsCount),
    valueBand: (f.valueBand || null) as ValueBand | null,
  };
}

/** Optional scale inputs for the tender form. */
export function ScaleFields({ value, onChange, currency }: { value: ScaleForm; onChange: (v: ScaleForm) => void; currency?: string | null }) {
  const { L } = useMarket();
  const set = (k: keyof ScaleForm) => (e: { target: { value: string } }) => onChange({ ...value, [k]: e.target.value });
  return (
    <fieldset className="space-y-2">
      <legend className="text-sm font-medium">{L("حجم المشروع (اختياري — يظهر للشركات قبل الدخول)", "Project scale (optional — shown to companies before they join)")}</legend>
      <div className="grid gap-2 sm:grid-cols-2">
        <select className="h-10 rounded-md border bg-background px-3 text-sm" value={value.buildingType} onChange={set("buildingType")} aria-label={L("نوع المبنى", "Building type")}>
          <option value="">{L("نوع المبنى", "Building type")}</option>
          {(Object.keys(BUILDING_LABEL) as BuildingType[]).map((b) => <option key={b} value={b}>{L(...BUILDING_LABEL[b])}</option>)}
        </select>
        <select className="h-10 rounded-md border bg-background px-3 text-sm" value={value.valueBand} onChange={set("valueBand")} aria-label={L("قيمة المشروع", "Project value")}>
          <option value="">{L("قيمة المشروع التقريبية", "Approximate project value")}{currency ? ` (${currency})` : ""}</option>
          {(Object.keys(VALUE_BAND_LABEL) as ValueBand[]).map((b) => <option key={b} value={b}>{L(...VALUE_BAND_LABEL[b])}</option>)}
        </select>
        <Input type="number" min={1} max={200} placeholder={L("عدد الأدوار", "Floors")} value={value.floors} onChange={set("floors")} />
        <Input type="number" min={1} max={500} placeholder={L("عدد المصاعد", "Elevators")} value={value.elevatorsCount} onChange={set("elevatorsCount")} />
      </div>
    </fieldset>
  );
}

/** Scale + companies already in + the customer's seriousness, for bidders. */
export function TeaserTrust({ scale, companiesJoined, customer, currency }: { scale?: TenderScale; companiesJoined?: number; customer?: CustomerRecord | null; currency?: string }) {
  const { L, ar } = useMarket();
  const n = tenderCounts(ar);
  const parts: string[] = [];
  if (scale?.buildingType) parts.push(L(...BUILDING_LABEL[scale.buildingType]));
  if (scale?.floors) parts.push(n.floors(scale.floors));
  if (scale?.elevatorsCount) parts.push(n.elevators(scale.elevatorsCount));
  if (scale?.valueBand) parts.push(`${L(...VALUE_BAND_LABEL[scale.valueBand])}${currency ? ` ${n.currency(currency)}` : ""}`.replace(/ /g, "\u00a0"));
  return (
    <div className="space-y-1 text-sm">
      {parts.length > 0 && (
        <p className="flex items-center gap-1"><Building2 className="size-4 text-muted-foreground" />{parts.join(" · ")}</p>
      )}
      {companiesJoined != null && (
        <p className="flex items-center gap-1 text-muted-foreground"><Users className="size-4" />{n.joined(companiesJoined)}</p>
      )}
      {customer && (
        <p className="text-muted-foreground">
          {L("العميل", "Customer")}:{" "}
          {customer.published === 0
            ? L("أول مناقصة له", "first tender")
            : L(
                `${customer.published} مناقصة · رُسّيت ${customer.awarded} · أُلغيت ${customer.cancelled}${customer.awardRate != null ? ` · نسبة الترسية ${customer.awardRate}%` : ""}`,
                `${customer.published} tenders · awarded ${customer.awarded} · cancelled ${customer.cancelled}${customer.awardRate != null ? ` · award rate ${customer.awardRate}%` : ""}`,
              )}
          {customer.reliability.average != null &&
            L(` · تقييم الشركات له ${customer.reliability.average}/5 (${customer.reliability.count})`, ` · rated ${customer.reliability.average}/5 by companies (${customer.reliability.count})`)}
        </p>
      )}
    </div>
  );
}

/**
 * «المشروع ماشي؟» after the award: my answer, the other side's, and (winner
 * only) a rating of the customer.
 */
export function FollowUpBox({
  mine,
  other,
  otherLabel,
  submit,
  rate,
}: {
  mine: TenderProgress | null;
  other: TenderProgress | null;
  otherLabel: string;
  submit: (s: TenderProgress) => Promise<unknown>;
  rate?: { allowed: boolean; done: { rating: number; comment: string | null } | null; submit: (rating: number, comment?: string) => Promise<unknown> };
}) {
  const { L } = useMarket();
  const [busy, setBusy] = useState<string | null>(null);
  const [stars, setStars] = useState(0);
  const [comment, setComment] = useState("");
  const go = async (key: string, fn: () => Promise<unknown>) => {
    setBusy(key);
    try {
      await fn();
      toast.success(L("شكرًا، تم الحفظ", "Thanks, saved"));
    } catch (err) {
      toast.error(apiError(err, L("تعذّر الحفظ", "Could not save")));
    } finally {
      setBusy(null);
    }
  };
  return (
    <Card className="space-y-3 p-4">
      <p className="font-semibold">{L("هل يسير المشروع على ما يرام؟", "Is the project on track?")}</p>
      <div className="flex flex-wrap gap-2">
        {(Object.keys(PROGRESS_LABEL) as TenderProgress[]).map((p) => (
          <Button key={p} size="sm" variant={mine === p ? "default" : "outline"} disabled={!!busy} onClick={() => go(p, () => submit(p))}>
            {busy === p && <Loader2 className="animate-spin" />}
            {L(...PROGRESS_LABEL[p])}
          </Button>
        ))}
      </div>
      {other && <p className="text-xs text-muted-foreground">{otherLabel}: {L(...PROGRESS_LABEL[other])}</p>}
      {rate && (rate.done ? (
        <p className="text-sm">{L("تقييمك للعميل", "Your rating of the customer")}: {rate.done.rating}/5</p>
      ) : rate.allowed ? (
        <div className="space-y-2">
          <p className="text-sm">{L("قيّم جدية العميل (يظهر للشركات كمؤشر موثوقية)", "Rate the customer's seriousness (shown to companies as reliability)")}</p>
          <div className="flex gap-1">
            {[1, 2, 3, 4, 5].map((i) => (
              <button key={i} type="button" onClick={() => setStars(i)} aria-label={`${i}`}>
                <Star className={`size-6 ${i <= stars ? "fill-amber-400 text-amber-400" : "text-muted-foreground/40"}`} />
              </button>
            ))}
          </div>
          <Textarea value={comment} onChange={(e) => setComment(e.target.value)} placeholder={L("تعليق (اختياري)", "Comment (optional)")} />
          <Button size="sm" disabled={!stars || !!busy} onClick={() => go("rate", () => rate.submit(stars, comment.trim() || undefined))}>{L("إرسال التقييم", "Send rating")}</Button>
        </div>
      ) : null)}
    </Card>
  );
}
