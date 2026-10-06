"use client";

import { useRef, useState } from "react";
import { AlertTriangle, CheckCircle2, Loader2, Upload } from "lucide-react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { useI18n } from "@/lib/i18n";
import { SERVICE_TYPE_META } from "@/lib/services/labels";
import type { CabinPaymentDetails } from "@/lib/cabin/types";
import type { BookingDraft } from "./useBookingDraft";
import { PaymentDetailsCard } from "./PaymentDetailsCard";

/**
 * Whether the fee shown in this step (and the "المحافظة" summary row) can be
 * trusted — never "loading"/"error"/"unavailable" rendered as a fee of 0:
 * - "loading": the coverage list for the chosen type is still being fetched
 *   (e.g. a direct reload landing straight on step 4).
 * - "error": that fetch failed.
 * - "unavailable": the list loaded but `draft.sectionId` doesn't resolve to a
 *   row in it — an old-format draft that only ever had a free-text
 *   `governorate` (pre-coverage), or a sectionId the parent's "clear stale
 *   sectionId" effect is about to null out because the governorate/type is
 *   no longer served.
 * - "ready": `fee` and `governorateLabel` are resolved and trustworthy.
 */
export type FeeState = "loading" | "error" | "unavailable" | "ready";

const BUILDING_TYPE_LABEL: Record<string, { ar: string; en: string }> = {
  RESIDENTIAL: { ar: "سكني", en: "Residential" },
  COMMERCIAL: { ar: "تجاري", en: "Commercial" },
  MEDICAL: { ar: "طبي", en: "Medical" },
  HOTEL: { ar: "فندقي", en: "Hotel" },
  OTHER: { ar: "أخرى", en: "Other" },
};

const SLOT_LABEL: Record<string, { ar: string; en: string }> = {
  MORNING: { ar: "صباحاً", en: "Morning" },
  AFTERNOON: { ar: "بعد الظهر", en: "Afternoon" },
  EVENING: { ar: "مساءً", en: "Evening" },
};

function SummaryRow({ label, value }: { label: string; value?: string | number | null }) {
  if (value === undefined || value === null || value === "") return null;
  return (
    <div className="flex items-start justify-between gap-3 py-1.5 text-small">
      <span className="shrink-0 text-muted-foreground">{label}</span>
      <span className="min-w-0 break-words text-end font-medium text-foreground">{value}</span>
    </div>
  );
}

interface Props {
  draft: BookingDraft;
  /** Only trustworthy when `feeState === "ready"` — see `FeeState`. */
  fee: number | null;
  feeState: FeeState;
  /** The chosen governorate's Arabic/English display name, resolved from the
   * coverage list by `BookServiceContent` — `draft` only carries the
   * `sectionId`, not a human-readable label. Only trustworthy when
   * `feeState === "ready"`; see `FeeState`. */
  governorateLabel: string | null;
  isLoggedIn: boolean;
  paymentDetails: CabinPaymentDetails | null;
  submitting: boolean;
  error: string | null;
  onReceiptChange: (file: File | null) => void;
  onReferenceChange: (reference: string) => void;
  reference: string;
  onSubmit: () => void;
  /** Sends the customer back to step 3 to pick a different governorate —
   * used when `feeState` is "unavailable" or "error". */
  onBackToAddress: () => void;
}

/** Step 4: summary, fee, payment details, optional receipt upload and the final submit. */
export function StepReview({
  draft,
  fee,
  feeState,
  governorateLabel,
  isLoggedIn,
  paymentDetails,
  submitting,
  error,
  onReceiptChange,
  onReferenceChange,
  reference,
  onSubmit,
  onBackToAddress,
}: Props) {
  const { locale } = useI18n();
  const L = (ar: string, en: string) => (locale === "ar" ? ar : en);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [fileName, setFileName] = useState<string | null>(null);

  const typeMeta = draft.type ? SERVICE_TYPE_META[draft.type] : null;
  const buildingLabel = draft.buildingType ? BUILDING_TYPE_LABEL[draft.buildingType] : null;
  const slotLabel = draft.preferredSlot ? SLOT_LABEL[draft.preferredSlot] : null;
  // The governorate summary row must never silently vanish (SummaryRow hides
  // on a null/empty value) when the fee can't be resolved — show why instead.
  const governorateDisplay =
    feeState === "ready"
      ? governorateLabel
      : feeState === "loading"
        ? L("جارٍ التحميل…", "Loading…")
        : L("مش متاحة لهذه الخدمة", "Not available for this service");

  const handleFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0] ?? null;
    setFileName(file?.name ?? null);
    onReceiptChange(file);
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-h3 font-semibold text-foreground">
          {L("المراجعة والدفع", "Review and payment")}
        </h2>
        <p className="mt-1 text-small text-muted-foreground">
          {L(
            "راجع بيانات الحجز، وادفع رسوم المعاينة عشان نأكد الميعاد.",
            "Review the booking details, then pay the inspection fee so we can confirm the visit.",
          )}
        </p>
      </div>

      {/* Summary */}
      <Card>
        <CardContent className="divide-y divide-border p-5">
          <div className="pb-3">
            <p className="text-caption font-semibold text-muted-foreground">
              {L("الخدمة", "Service")}
            </p>
            <p className="mt-1 text-small font-semibold text-foreground">
              {typeMeta ? (locale === "ar" ? typeMeta.ar : typeMeta.en) : "—"}
            </p>
          </div>
          <div className="space-y-0 py-3">
            <p className="mb-1 text-caption font-semibold text-muted-foreground">
              {L("الأسانسير", "Elevator")}
            </p>
            <SummaryRow
              label={L("نوع المبنى", "Building type")}
              value={buildingLabel ? (locale === "ar" ? buildingLabel.ar : buildingLabel.en) : null}
            />
            <SummaryRow label={L("عدد الأدوار", "Floors")} value={draft.floors} />
            <SummaryRow label={L("عدد المحطات", "Stops")} value={draft.stops} />
            <SummaryRow
              label={L("الحمولة", "Capacity")}
              value={draft.capacityKg ? `${draft.capacityKg} ${L("كجم", "kg")}` : null}
            />
            <SummaryRow label={L("الماركة الحالية", "Current brand")} value={draft.existingBrand} />
            <SummaryRow label={L("نوع الأبواب", "Door type")} value={draft.doorType} />
            <SummaryRow label={L("وصف المشكلة", "Problem")} value={draft.problemDescription} />
            <SummaryRow
              label={L("الصور المرفقة", "Attached photos")}
              value={draft.photoUrls?.length ? draft.photoUrls.length : null}
            />
          </div>
          <div className="space-y-0 py-3">
            <p className="mb-1 text-caption font-semibold text-muted-foreground">
              {L("العنوان والتواصل", "Address and contact")}
            </p>
            <SummaryRow label={L("المحافظة", "Governorate")} value={governorateDisplay} />
            <SummaryRow label={L("المدينة", "City")} value={draft.city} />
            <SummaryRow label={L("الشارع", "Street")} value={draft.street} />
            <SummaryRow label={L("علامة مميزة", "Landmark")} value={draft.landmark} />
            <SummaryRow label={L("الاسم", "Name")} value={draft.contactName} />
            <SummaryRow label={L("الموبايل", "Mobile")} value={draft.contactPhone} />
            <SummaryRow label={L("رقم بديل", "Alternate")} value={draft.altPhone} />
            <SummaryRow label={L("واتساب", "WhatsApp")} value={draft.whatsapp} />
            <SummaryRow label={L("الميعاد المفضّل", "Preferred date")} value={draft.preferredDate} />
            <SummaryRow
              label={L("الفترة المفضّلة", "Preferred time")}
              value={slotLabel ? (locale === "ar" ? slotLabel.ar : slotLabel.en) : null}
            />
          </div>
        </CardContent>
      </Card>

      {/* Payment — never rendered with an unresolved fee (see `FeeState`):
          a loading skeleton, an explicit "pick another governorate" notice,
          or the real amount, never a bare `fee ?? 0`. */}
      {feeState === "ready" && fee != null ? (
        <>
          <PaymentDetailsCard
            details={isLoggedIn ? paymentDetails : null}
            amount={fee}
            isLoggedIn={isLoggedIn}
          />

          {!isLoggedIn && (
            <p className="text-caption text-muted-foreground">
              {L(
                "هتقدر ترفع إيصال الدفع بعدين من صفحة الطلب لو دفعت قبل ما تسجّل دخولك.",
                "You can upload the payment receipt later from the request page if you pay before signing in.",
              )}
            </p>
          )}

          {/* Receipt upload — optional, only meaningful once logged in */}
          <div className="space-y-3">
            <Label htmlFor="receipt">
              {L("إيصال الدفع (اختياري الآن)", "Payment receipt (optional now)")}
            </Label>
            <input
              id="receipt"
              ref={fileInputRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={handleFile}
            />
            <div className="flex flex-wrap items-center gap-3">
              <Button
                type="button"
                variant="outline"
                size="lg"
                onClick={() => fileInputRef.current?.click()}
              >
                <Upload className="size-4" />
                {fileName ? L("تغيير الملف", "Change file") : L("رفع صورة الإيصال", "Upload receipt photo")}
              </Button>
              {fileName && (
                <span className="inline-flex min-w-0 items-center gap-1.5 break-all text-caption font-medium text-success">
                  <CheckCircle2 className="size-4 shrink-0" />
                  {fileName}
                </span>
              )}
            </div>
            {fileName && (
              <div className="max-w-xs space-y-1.5">
                <Label htmlFor="receiptReference">
                  {L("رقم العملية (اختياري)", "Transaction reference (optional)")}
                </Label>
                <Input
                  id="receiptReference"
                  dir="ltr"
                  value={reference}
                  onChange={(e) => onReferenceChange(e.target.value)}
                  maxLength={120}
                  placeholder="TRX-88231"
                />
              </div>
            )}
          </div>

          {error && (
            <Alert variant="destructive">
              <AlertDescription>{error}</AlertDescription>
            </Alert>
          )}

          {/* md+ only: phones get the same button (same handler, same
              `submitting` guard) in BookServiceContent's sticky bar. */}
          <Button
            type="button"
            variant="electric"
            size="lg"
            className="hidden md:inline-flex"
            disabled={submitting}
            onClick={onSubmit}
          >
            {submitting && <Loader2 className="size-4 animate-spin" />}
            {submitting ? L("جارٍ التأكيد…", "Confirming…") : L("تأكيد الحجز", "Confirm booking")}
          </Button>
        </>
      ) : feeState === "loading" ? (
        <Card className="border-electric/30">
          <CardContent className="space-y-3 p-5">
            <div className="flex items-center gap-2 text-small text-muted-foreground">
              <Loader2 className="size-4 animate-spin" />
              {L("جارٍ حساب رسوم المعاينة…", "Calculating the inspection fee…")}
            </div>
            <Skeleton className="h-8 w-40" />
          </CardContent>
        </Card>
      ) : (
        <Alert variant="warning">
          <AlertTriangle className="size-4" />
          <AlertDescription className="space-y-3">
            <p>
              {feeState === "error"
                ? L(
                    "تعذر تحميل رسوم المعاينة. حاول تاني.",
                    "Couldn't load the inspection fee. Please try again.",
                  )
                : L(
                    "المحافظة اللي اخترتها مابقتش متاحة للخدمة دي — اختار محافظة تانية.",
                    "The governorate you picked is no longer available for this service — choose another one.",
                  )}
            </p>
            <Button type="button" variant="outline" size="lg" onClick={onBackToAddress}>
              {L("رجوع لاختيار المحافظة", "Back to choose governorate")}
            </Button>
          </AlertDescription>
        </Alert>
      )}
    </div>
  );
}
