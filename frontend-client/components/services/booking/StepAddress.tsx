"use client";

import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useI18n } from "@/lib/i18n";
import { EGYPT_GOVERNORATES } from "@/lib/services/governorates";
import { cn } from "@/lib/utils";
import type { CreateServiceRequestInput, ServicePreferredSlot } from "@/lib/services/types";

/** Mirrors `backend/src/service-requests/dto/service-request.dto.ts` exactly. */
export const PHONE_RE = /^\+?[\d\s()-]{7,20}$/;
export const HTTP_URL_RE = /^https?:\/\/[^\s]+$/;

const SLOTS: Array<{ value: ServicePreferredSlot; ar: string; en: string }> = [
  { value: "MORNING", ar: "صباحاً", en: "Morning" },
  { value: "AFTERNOON", ar: "بعد الظهر", en: "Afternoon" },
  { value: "EVENING", ar: "مساءً", en: "Evening" },
];

function todayIso() {
  const d = new Date();
  const tz = d.getTimezoneOffset() * 60000;
  return new Date(d.getTime() - tz).toISOString().slice(0, 10);
}

function Chip({
  selected,
  onClick,
  children,
}: {
  selected: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      aria-pressed={selected}
      onClick={onClick}
      className={cn(
        "rounded-full border px-4 py-2 text-sm font-medium transition-colors",
        selected
          ? "border-primary bg-primary text-primary-foreground"
          : "border-border bg-card text-foreground hover:border-border-strong",
      )}
    >
      {children}
    </button>
  );
}

type AddressFields = Pick<
  CreateServiceRequestInput,
  | "governorate"
  | "city"
  | "street"
  | "landmark"
  | "mapUrl"
  | "contactName"
  | "contactPhone"
  | "altPhone"
  | "whatsapp"
  | "preferredDate"
  | "preferredSlot"
>;

interface Props {
  value: Partial<AddressFields>;
  onChange: (patch: Partial<AddressFields>) => void;
  /** True once the customer has tried "التالي" on this step while it was invalid — reveals required-field errors instead of shouting at a fresh form. */
  showErrors: boolean;
}

/** Step 3: address and contact details. */
export function StepAddress({ value, onChange, showErrors }: Props) {
  const { locale } = useI18n();
  const L = (ar: string, en: string) => (locale === "ar" ? ar : en);

  const governorateInvalid = showErrors && !value.governorate;
  const cityInvalid = showErrors && !(value.city ?? "").trim();
  // Non-empty-but-too-short vs. required-but-empty are different messages,
  // so street and contactPhone each need two booleans — mutually exclusive,
  // since the "too short"/"malformed" checks only fire on non-empty input.
  const streetInvalid = !!value.street && value.street.trim().length < 3;
  const streetRequiredInvalid = showErrors && !streetInvalid && !(value.street ?? "").trim();
  const contactNameInvalid = showErrors && (value.contactName ?? "").trim().length < 2;
  const phoneInvalid = !!value.contactPhone && !PHONE_RE.test(value.contactPhone);
  const phoneRequiredInvalid = showErrors && !phoneInvalid && !(value.contactPhone ?? "").trim();
  const altPhoneInvalid = !!value.altPhone && !PHONE_RE.test(value.altPhone);
  const whatsappInvalid = !!value.whatsapp && !PHONE_RE.test(value.whatsapp);
  const mapUrlInvalid = !!value.mapUrl && !HTTP_URL_RE.test(value.mapUrl);
  const preferredDateInvalid =
    showErrors && !!value.preferredDate && value.preferredDate < todayIso();
  const sameAsContact = !!value.contactPhone && value.whatsapp === value.contactPhone;

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-lg font-bold text-foreground">
          {L("العنوان وبيانات التواصل", "Address and contact details")}
        </h2>
        <p className="mt-1 text-sm text-muted-foreground">
          {L(
            "عشان المهندس يوصل بسهولة ونقدر نأكد معاك الميعاد.",
            "So the engineer can find you easily and we can confirm the visit with you.",
          )}
        </p>
      </div>

      {/* Address */}
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor="governorate">
            {L("المحافظة", "Governorate")}
            <span className="text-destructive"> *</span>
          </Label>
          <Select
            value={value.governorate ?? ""}
            onValueChange={(v) => onChange({ governorate: v })}
          >
            <SelectTrigger id="governorate" aria-invalid={governorateInvalid}>
              <SelectValue placeholder={L("اختار المحافظة", "Choose governorate")} />
            </SelectTrigger>
            <SelectContent>
              {EGYPT_GOVERNORATES.map((g) => (
                <SelectItem key={g.value} value={g.value}>
                  {locale === "ar" ? g.ar : g.en}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          {governorateInvalid && (
            <p className="text-xs text-destructive" data-invalid="true">
              {L("اختار المحافظة", "Choose the governorate")}
            </p>
          )}
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="city">
            {L("المدينة / الحي", "City / district")}
            <span className="text-destructive"> *</span>
          </Label>
          <Input
            id="city"
            value={value.city ?? ""}
            onChange={(e) => onChange({ city: e.target.value })}
            maxLength={80}
            aria-invalid={cityInvalid}
            placeholder={L("مثال: مدينة نصر", "e.g. Nasr City")}
          />
          {cityInvalid && (
            <p className="text-xs text-destructive" data-invalid="true">
              {L("المدينة مطلوبة", "City is required")}
            </p>
          )}
        </div>
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="street">
          {L("الشارع والعنوان بالتفصيل", "Street and detailed address")}
          <span className="text-destructive"> *</span>
        </Label>
        <Input
          id="street"
          value={value.street ?? ""}
          onChange={(e) => onChange({ street: e.target.value })}
          maxLength={300}
          aria-invalid={streetInvalid || streetRequiredInvalid}
          placeholder={L("رقم العقار، اسم الشارع، الدور...", "Building number, street name, floor...")}
        />
        {streetInvalid && (
          <p className="text-xs text-destructive" data-invalid="true">
            {L("العنوان لازم يكون ٣ حروف على الأقل", "The address must be at least 3 characters")}
          </p>
        )}
        {streetRequiredInvalid && (
          <p className="text-xs text-destructive" data-invalid="true">
            {L("العنوان مطلوب", "Address is required")}
          </p>
        )}
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor="landmark">{L("علامة مميزة (اختياري)", "Landmark (optional)")}</Label>
          <Input
            id="landmark"
            value={value.landmark ?? ""}
            onChange={(e) => onChange({ landmark: e.target.value })}
            maxLength={200}
            placeholder={L("مثال: جنب صيدلية العزبي", "e.g. next to Seif Pharmacy")}
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="mapUrl">{L("رابط الموقع على الخريطة (اختياري)", "Map link (optional)")}</Label>
          <Input
            id="mapUrl"
            dir="ltr"
            value={value.mapUrl ?? ""}
            onChange={(e) => onChange({ mapUrl: e.target.value })}
            maxLength={500}
            aria-invalid={mapUrlInvalid}
            placeholder="https://maps.google.com/..."
          />
          {mapUrlInvalid && (
            <p className="text-xs text-destructive" data-invalid="true">
              {L("الرابط لازم يبدأ بـ http:// أو https://", "The link must start with http:// or https://")}
            </p>
          )}
        </div>
      </div>

      {/* Contact */}
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor="contactName">
            {L("اسم المسؤول عن التواصل", "Contact name")}
            <span className="text-destructive"> *</span>
          </Label>
          <Input
            id="contactName"
            value={value.contactName ?? ""}
            onChange={(e) => onChange({ contactName: e.target.value })}
            maxLength={120}
            aria-invalid={contactNameInvalid}
            placeholder={L("الاسم بالكامل", "Full name")}
          />
          {contactNameInvalid && (
            <p className="text-xs text-destructive" data-invalid="true">
              {L("الاسم لازم يكون حرفين على الأقل", "Name must be at least 2 characters")}
            </p>
          )}
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="contactPhone">
            {L("رقم الموبايل", "Mobile number")}
            <span className="text-destructive"> *</span>
          </Label>
          <Input
            id="contactPhone"
            dir="ltr"
            value={value.contactPhone ?? ""}
            onChange={(e) => {
              const contactPhone = e.target.value;
              onChange({
                contactPhone,
                whatsapp: sameAsContact ? contactPhone : value.whatsapp,
              });
            }}
            aria-invalid={phoneInvalid || phoneRequiredInvalid}
            placeholder="01xxxxxxxxx"
          />
          {phoneInvalid && (
            <p className="text-xs text-destructive" data-invalid="true">
              {L("رقم موبايل غير صحيح", "Not a valid phone number")}
            </p>
          )}
          {phoneRequiredInvalid && (
            <p className="text-xs text-destructive" data-invalid="true">
              {L("رقم الموبايل مطلوب", "Mobile number is required")}
            </p>
          )}
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor="altPhone">{L("رقم بديل (اختياري)", "Alternate number (optional)")}</Label>
          <Input
            id="altPhone"
            dir="ltr"
            value={value.altPhone ?? ""}
            onChange={(e) => onChange({ altPhone: e.target.value })}
            aria-invalid={altPhoneInvalid}
            placeholder="01xxxxxxxxx"
          />
          {altPhoneInvalid && (
            <p className="text-xs text-destructive" data-invalid="true">
              {L("رقم موبايل غير صحيح", "Not a valid phone number")}
            </p>
          )}
        </div>
        <div className="space-y-1.5">
          <div className="flex items-center justify-between">
            <Label htmlFor="whatsapp">{L("رقم الواتساب (اختياري)", "WhatsApp number (optional)")}</Label>
            <label className="flex items-center gap-1.5 text-xs text-muted-foreground">
              <Checkbox
                checked={sameAsContact}
                onCheckedChange={(checked) =>
                  onChange({ whatsapp: checked ? value.contactPhone ?? "" : "" })
                }
              />
              {L("نفس الرقم", "Same number")}
            </label>
          </div>
          <Input
            id="whatsapp"
            dir="ltr"
            value={value.whatsapp ?? ""}
            onChange={(e) => onChange({ whatsapp: e.target.value })}
            disabled={sameAsContact}
            aria-invalid={whatsappInvalid}
            placeholder="01xxxxxxxxx"
          />
          {whatsappInvalid && (
            <p className="text-xs text-destructive" data-invalid="true">
              {L("رقم موبايل غير صحيح", "Not a valid phone number")}
            </p>
          )}
        </div>
      </div>

      {/* Preferred visit time */}
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor="preferredDate">
            {L("الميعاد المفضّل (اختياري)", "Preferred date (optional)")}
          </Label>
          <Input
            id="preferredDate"
            type="date"
            min={todayIso()}
            value={value.preferredDate ?? ""}
            onChange={(e) => onChange({ preferredDate: e.target.value || undefined })}
            aria-invalid={preferredDateInvalid}
          />
          {preferredDateInvalid && (
            <p className="text-xs text-destructive" data-invalid="true">
              {L("الميعاد لازم يكون النهاردة أو بعده", "The date must be today or later")}
            </p>
          )}
        </div>
        <div className="space-y-2">
          <Label>{L("الفترة المفضّلة (اختياري)", "Preferred time (optional)")}</Label>
          <div className="flex flex-wrap gap-2">
            {SLOTS.map((s) => (
              <Chip
                key={s.value}
                selected={value.preferredSlot === s.value}
                onClick={() =>
                  onChange({
                    preferredSlot: value.preferredSlot === s.value ? undefined : s.value,
                  })
                }
              >
                {locale === "ar" ? s.ar : s.en}
              </Chip>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
