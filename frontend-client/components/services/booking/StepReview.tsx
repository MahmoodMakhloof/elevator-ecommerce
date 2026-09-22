"use client";

import { useRef, useState } from "react";
import { CheckCircle2, Loader2, Upload } from "lucide-react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useI18n } from "@/lib/i18n";
import { SERVICE_TYPE_META } from "@/lib/services/labels";
import type { CabinPaymentDetails } from "@/lib/cabin/types";
import type { BookingDraft } from "./useBookingDraft";
import { PaymentDetailsCard } from "./PaymentDetailsCard";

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
    <div className="flex items-start justify-between gap-3 py-1.5 text-sm">
      <span className="text-muted-foreground">{label}</span>
      <span className="font-medium text-foreground">{value}</span>
    </div>
  );
}

interface Props {
  draft: BookingDraft;
  fee: number | null;
  /** The chosen governorate's Arabic/English display name, resolved from the
   * coverage list by `BookServiceContent` — `draft` only carries the
   * `sectionId`, not a human-readable label. */
  governorateLabel: string | null;
  isLoggedIn: boolean;
  paymentDetails: CabinPaymentDetails | null;
  submitting: boolean;
  error: string | null;
  onReceiptChange: (file: File | null) => void;
  onReferenceChange: (reference: string) => void;
  reference: string;
  onSubmit: () => void;
}

/** Step 4: summary, fee, payment details, optional receipt upload and the final submit. */
export function StepReview({
  draft,
  fee,
  governorateLabel,
  isLoggedIn,
  paymentDetails,
  submitting,
  error,
  onReceiptChange,
  onReferenceChange,
  reference,
  onSubmit,
}: Props) {
  const { locale } = useI18n();
  const L = (ar: string, en: string) => (locale === "ar" ? ar : en);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [fileName, setFileName] = useState<string | null>(null);

  const typeMeta = draft.type ? SERVICE_TYPE_META[draft.type] : null;
  const buildingLabel = draft.buildingType ? BUILDING_TYPE_LABEL[draft.buildingType] : null;
  const slotLabel = draft.preferredSlot ? SLOT_LABEL[draft.preferredSlot] : null;

  const handleFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0] ?? null;
    setFileName(file?.name ?? null);
    onReceiptChange(file);
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-lg font-bold text-foreground">
          {L("المراجعة والدفع", "Review and payment")}
        </h2>
        <p className="mt-1 text-sm text-muted-foreground">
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
            <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              {L("الخدمة", "Service")}
            </p>
            <p className="mt-1 text-sm font-semibold text-foreground">
              {typeMeta ? (locale === "ar" ? typeMeta.ar : typeMeta.en) : "—"}
            </p>
          </div>
          <div className="space-y-0 py-3">
            <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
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
            <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              {L("العنوان والتواصل", "Address and contact")}
            </p>
            <SummaryRow label={L("المحافظة", "Governorate")} value={governorateLabel} />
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

      {/* Payment */}
      <PaymentDetailsCard
        details={isLoggedIn ? paymentDetails : null}
        amount={fee ?? 0}
        isLoggedIn={isLoggedIn}
      />

      {!isLoggedIn && (
        <p className="text-xs text-muted-foreground">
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
            size="sm"
            onClick={() => fileInputRef.current?.click()}
          >
            <Upload className="size-4" />
            {fileName ? L("تغيير الملف", "Change file") : L("رفع صورة الإيصال", "Upload receipt photo")}
          </Button>
          {fileName && (
            <span className="inline-flex items-center gap-1.5 text-xs font-medium text-success">
              <CheckCircle2 className="size-4" />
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

      <Button
        type="button"
        variant="electric"
        size="lg"
        className="w-full sm:w-auto"
        disabled={submitting}
        onClick={onSubmit}
      >
        {submitting && <Loader2 className="size-4 animate-spin" />}
        {submitting ? L("جارٍ التأكيد…", "Confirming…") : L("تأكيد الحجز", "Confirm booking")}
      </Button>
    </div>
  );
}
