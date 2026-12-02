"use client";

/**
 * OWNER: agent "COMPLETE-SERVICES". Trader portal copy of the tender
 * seriousness pieces: the richer teaser (scale, companies already in, the
 * customer's history/award rate «نسبة الترسية», reliability) and the
 * after-award «المشروع ماشي؟» box with the rating of the customer.
 */

import { useState } from "react";
import { Building2, Loader2, Star, Users } from "lucide-react";
import { toast } from "react-hot-toast";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Textarea } from "@/components/ui/textarea";
import { apiError } from "@/lib/tenders/api";
import type { BuildingType, CustomerRecord, TenderProgress, TenderScale, ValueBand } from "@/lib/tenders/types";
import { useTenders } from "./kit";

const BUILDING: Record<BuildingType, [string, string]> = {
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
const BAND: Record<ValueBand, [string, string]> = {
  UNDER_100K: ["أقل من 100 ألف", "Under 100K"],
  "100K_500K": ["100 – 500 ألف", "100K – 500K"],
  "500K_2M": ["500 ألف – 2 مليون", "500K – 2M"],
  "2M_10M": ["2 – 10 مليون", "2M – 10M"],
  OVER_10M: ["أكثر من 10 مليون", "Over 10M"],
};
const PROGRESS: Record<TenderProgress, [string, string]> = {
  ON_TRACK: ["يسير وفق الخطة", "On track"],
  DELAYED: ["متأخر", "Delayed"],
  STOPPED: ["متوقف", "Stopped"],
};

export function TeaserTrust({ scale, companiesJoined, customer, currency }: { scale?: TenderScale; companiesJoined?: number; customer?: CustomerRecord | null; currency?: string }) {
  const { L } = useTenders();
  const parts: string[] = [];
  if (scale?.buildingType) parts.push(L(...BUILDING[scale.buildingType]));
  if (scale?.floors) parts.push(L(`${scale.floors} دور`, `${scale.floors} floors`));
  if (scale?.elevatorsCount) parts.push(L(`${scale.elevatorsCount} مصعد`, `${scale.elevatorsCount} elevators`));
  if (scale?.valueBand) parts.push(`${L(...BAND[scale.valueBand])}${currency ? ` ${currency}` : ""}`);
  return (
    <div className="space-y-1 text-sm">
      {parts.length > 0 && <p className="flex items-center gap-1"><Building2 className="size-4 text-muted-foreground" />{parts.join(" · ")}</p>}
      {companiesJoined != null && <p className="flex items-center gap-1 text-muted-foreground"><Users className="size-4" />{L(`${companiesJoined} مشارك انضم`, `${companiesJoined} bidders joined`)}</p>}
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
            L(` · تقييم الشركات له ${customer.reliability.average}/5 (${customer.reliability.count})`, ` · rated ${customer.reliability.average}/5 by bidders (${customer.reliability.count})`)}
        </p>
      )}
    </div>
  );
}

export function FollowUpBox({
  mine,
  other,
  submit,
  rate,
}: {
  mine: TenderProgress | null;
  other: TenderProgress | null;
  submit: (s: TenderProgress) => Promise<unknown>;
  rate: { allowed: boolean; done: { rating: number } | null; submit: (rating: number, comment?: string) => Promise<unknown> };
}) {
  const { L } = useTenders();
  const [busy, setBusy] = useState<string | null>(null);
  const [stars, setStars] = useState(0);
  const [comment, setComment] = useState("");
  const go = async (key: string, fn: () => Promise<unknown>) => {
    setBusy(key);
    try {
      await fn();
      toast.success(L("تم الحفظ", "Saved"));
    } catch (err) {
      toast.error(apiError(err, L("تعذّر الحفظ", "Could not save")));
    } finally {
      setBusy(null);
    }
  };
  return (
    <Card className="space-y-3 p-4">
      <p className="font-semibold">{L("المشروع ماشي؟", "Is the project on track?")}</p>
      <div className="flex flex-wrap gap-2">
        {(Object.keys(PROGRESS) as TenderProgress[]).map((p) => (
          <Button key={p} size="sm" variant={mine === p ? "default" : "outline"} disabled={!!busy} onClick={() => go(p, () => submit(p))}>
            {busy === p && <Loader2 className="size-4 animate-spin" />}
            {L(...PROGRESS[p])}
          </Button>
        ))}
      </div>
      {other && <p className="text-xs text-muted-foreground">{L("رأي العميل", "The customer says")}: {L(...PROGRESS[other])}</p>}
      {rate.done ? (
        <p className="text-sm">{L("تقييمك للعميل", "Your rating of the customer")}: {rate.done.rating}/5</p>
      ) : rate.allowed ? (
        <div className="space-y-2">
          <p className="text-sm">{L("قيّم جدية العميل (يظهر للشركات كمؤشر موثوقية)", "Rate the customer's seriousness (shown to bidders as reliability)")}</p>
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
      ) : null}
    </Card>
  );
}
