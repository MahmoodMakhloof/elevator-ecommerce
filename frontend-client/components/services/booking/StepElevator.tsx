"use client";

import { useRef, useState } from "react";
import { ImagePlus, Loader2, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useI18n } from "@/lib/i18n";
import { ChoiceChip } from "./ChoiceChip";
import { apiClient } from "@/lib/api/client";
import type {
  CreateServiceRequestInput,
  ServiceBuildingType,
  ServiceType,
} from "@/lib/services/types";

const MAX_PHOTOS = 8;
const CAPACITY_OPTIONS = [320, 450, 630, 800, 1000] as const;
const BUILDING_TYPES: Array<{ value: ServiceBuildingType; ar: string; en: string }> = [
  { value: "RESIDENTIAL", ar: "سكني", en: "Residential" },
  { value: "COMMERCIAL", ar: "تجاري", en: "Commercial" },
  { value: "MEDICAL", ar: "طبي", en: "Medical" },
  { value: "HOTEL", ar: "فندقي", en: "Hotel" },
  { value: "OTHER", ar: "أخرى", en: "Other" },
];

type ElevatorFields = Pick<
  CreateServiceRequestInput,
  | "buildingType"
  | "floors"
  | "stops"
  | "capacityKg"
  | "doorType"
  | "existingBrand"
  | "problemDescription"
  | "photoUrls"
>;

interface Props {
  type: ServiceType | undefined;
  value: Partial<ElevatorFields>;
  onChange: (patch: Partial<ElevatorFields>) => void;
  /** True once the customer has tried "التالي" on this step while it was invalid — reveals required-field errors instead of shouting at a fresh form. */
  showErrors: boolean;
  /**
   * Whether "مش عارف" is the active capacity choice. Lifted to the parent
   * (persisted in the draft as `_capacityUnknown`) instead of local state so
   * it survives this component unmounting when the wizard navigates away
   * from step 2 and back.
   */
  capacityUnknown: boolean;
  onCapacityUnknownChange: (unknown: boolean) => void;
  /**
   * The booking wizard is anonymous until submit, but `apiClient.uploadImage`
   * requires auth — an anonymous customer hitting "Add" would just get an
   * auth error. When false, the uploader is disabled with a note instead;
   * any photo URLs already on the draft (from a logged-in session) stay
   * visible and removable.
   */
  isLoggedIn: boolean;
}

/** Step 2: the elevator's specs, plus optional photos. */
export function StepElevator({
  type,
  value,
  onChange,
  showErrors,
  capacityUnknown,
  onCapacityUnknownChange,
  isLoggedIn,
}: Props) {
  const { locale } = useI18n();
  const L = (ar: string, en: string) => (locale === "ar" ? ar : en);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);

  const photos = value.photoUrls ?? [];
  const isReplacement = type !== "NEW_INSTALLATION";
  const problemRequired = type === "REPAIR";

  const buildingTypeInvalid = showErrors && !value.buildingType;
  const floorsInvalid =
    showErrors &&
    (value.floors == null ||
      !Number.isInteger(value.floors) ||
      value.floors < 1 ||
      value.floors > 200);
  const stopsInvalid =
    showErrors &&
    value.stops != null &&
    (!Number.isInteger(value.stops) || value.stops < 2 || value.stops > 200);
  const problemInvalid =
    showErrors && problemRequired && !(value.problemDescription ?? "").trim();

  const handleFiles = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    setUploadError(null);
    const room = MAX_PHOTOS - photos.length;
    const toUpload = Array.from(files).slice(0, Math.max(room, 0));
    if (toUpload.length === 0) return;
    setUploading(true);
    try {
      const uploaded: string[] = [];
      for (const file of toUpload) {
        try {
          const res = await apiClient.uploadImage(file);
          if (res?.url) uploaded.push(res.url);
        } catch {
          // One bad/unauthenticated file shouldn't stop the rest of the
          // batch from being reported; the aggregate error note below
          // covers the "nothing at all got uploaded" case.
          setUploadError(
            L(
              "تعذر رفع الصورة. لازم تسجّل دخولك عشان ترفع صور.",
              "Couldn't upload the photo. You need to sign in to upload photos.",
            ),
          );
        }
      }
      if (uploaded.length > 0) {
        onChange({ photoUrls: [...photos, ...uploaded] });
      }
    } finally {
      setUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  };

  const removePhoto = (url: string) => {
    onChange({ photoUrls: photos.filter((p) => p !== url) });
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-h3 font-semibold text-foreground">
          {L("تفاصيل الأسانسير", "Elevator details")}
        </h2>
        <p className="mt-1 text-small text-muted-foreground">
          {L(
            "أي معلومة تديها دلوقتي بتساعد المهندس يجهّز نفسه قبل الزيارة.",
            "Anything you tell us now helps the engineer prepare before the visit.",
          )}
        </p>
      </div>

      {/* Building type */}
      <div className="space-y-2">
        <Label>
          {L("نوع المبنى", "Building type")}
          <span className="text-destructive"> *</span>
        </Label>
        <div className="flex flex-wrap gap-2" aria-invalid={buildingTypeInvalid}>
          {BUILDING_TYPES.map((bt) => (
            <ChoiceChip
              key={bt.value}
              selected={value.buildingType === bt.value}
              onClick={() => onChange({ buildingType: bt.value })}
            >
              {locale === "ar" ? bt.ar : bt.en}
            </ChoiceChip>
          ))}
        </div>
        {buildingTypeInvalid && (
          <p className="text-caption text-destructive" data-invalid="true">
            {L("اختار نوع المبنى", "Choose the building type")}
          </p>
        )}
      </div>

      {/* Floors / stops */}
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor="floors">
            {L("عدد الأدوار", "Number of floors")}
            <span className="text-destructive"> *</span>
          </Label>
          <Input
            id="floors"
            type="number"
            inputMode="numeric"
            min={1}
            max={200}
            value={value.floors ?? ""}
            onChange={(e) => {
              const n = e.target.value === "" ? undefined : Number(e.target.value);
              onChange({ floors: n as number | undefined });
            }}
            aria-invalid={floorsInvalid}
            placeholder={L("مثال: ٦", "e.g. 6")}
          />
          {floorsInvalid && (
            <p className="text-caption text-destructive" data-invalid="true">
              {L("أدخل عدد الأدوار (من 1 إلى 200)", "Enter the number of floors (1 to 200)")}
            </p>
          )}
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="stops">
            {L("عدد المحطات (اختياري)", "Number of stops (optional)")}
          </Label>
          <Input
            id="stops"
            type="number"
            inputMode="numeric"
            min={2}
            max={200}
            value={value.stops ?? ""}
            onChange={(e) => {
              const n = e.target.value === "" ? undefined : Number(e.target.value);
              onChange({ stops: n });
            }}
            aria-invalid={stopsInvalid}
            placeholder={L("لو مختلف عن عدد الأدوار", "If different from the floor count")}
          />
          {stopsInvalid && (
            <p className="text-caption text-destructive" data-invalid="true">
              {L("عدد المحطات لازم يكون من 2 إلى 200", "Number of stops must be between 2 and 200")}
            </p>
          )}
        </div>
      </div>

      {/* Capacity */}
      <div className="space-y-2">
        <Label>{L("الحمولة المطلوبة (كجم)", "Required capacity (kg)")}</Label>
        <div className="flex flex-wrap gap-2">
          {CAPACITY_OPTIONS.map((kg) => (
            <ChoiceChip
              key={kg}
              selected={!capacityUnknown && value.capacityKg === kg}
              onClick={() => {
                onCapacityUnknownChange(false);
                onChange({ capacityKg: kg });
              }}
            >
              {kg}
            </ChoiceChip>
          ))}
          <ChoiceChip
            selected={capacityUnknown}
            onClick={() => {
              onCapacityUnknownChange(true);
              onChange({ capacityKg: undefined });
            }}
          >
            {L("مش عارف", "Not sure")}
          </ChoiceChip>
        </div>
      </div>

      {/* Existing brand / door type — replacement/repair/maintenance only */}
      {isReplacement && (
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor="existingBrand">
              {L("ماركة الأسانسير الحالي (اختياري)", "Current elevator brand (optional)")}
            </Label>
            <Input
              id="existingBrand"
              value={value.existingBrand ?? ""}
              onChange={(e) => onChange({ existingBrand: e.target.value })}
              maxLength={80}
              placeholder={L("مثال: أوتيس، كون، محلي", "e.g. Otis, KONE, local")}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="doorType">{L("نوع الأبواب (اختياري)", "Door type (optional)")}</Label>
            <Input
              id="doorType"
              value={value.doorType ?? ""}
              onChange={(e) => onChange({ doorType: e.target.value })}
              maxLength={60}
              placeholder={L("مثال: أوتوماتيك، يدوي", "e.g. automatic, manual")}
            />
          </div>
        </div>
      )}

      {/* Problem description — required for REPAIR */}
      <div className="space-y-1.5">
        <Label htmlFor="problemDescription">
          {L("وصف المشكلة", "Describe the problem")}
          {problemRequired && <span className="text-destructive"> *</span>}
          {!problemRequired && (
            <span className="font-normal text-muted-foreground"> ({L("اختياري", "optional")})</span>
          )}
        </Label>
        <Textarea
          id="problemDescription"
          value={value.problemDescription ?? ""}
          onChange={(e) => onChange({ problemDescription: e.target.value })}
          maxLength={3000}
          rows={4}
          aria-invalid={problemInvalid}
          placeholder={L(
            "إيه اللي حاصل بالظبط؟ صوت، رعشة، وقوف مفاجئ...",
            "What's happening exactly? Noise, shaking, sudden stops...",
          )}
        />
        {problemInvalid && (
          <p className="text-caption text-destructive" data-invalid="true">
            {L("وصف المشكلة مطلوب لطلبات إصلاح الأعطال", "A problem description is required for repair requests")}
          </p>
        )}
      </div>

      {/* Photos */}
      <div className="space-y-2">
        <Label>{L("صور (اختياري، حتى ٨ صور)", "Photos (optional, up to 8)")}</Label>
        {isLoggedIn && (
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            multiple
            className="hidden"
            onChange={(e) => void handleFiles(e.target.files)}
          />
        )}
        <div className="flex flex-wrap gap-3">
          {photos.map((url) => (
            <div key={url} className="group relative size-20 overflow-hidden rounded-md border border-border">
              <img src={url} alt="" className="size-full object-cover" />
              {/* 32px visual; ::before extends the hit area, which the tile's overflow-hidden clips to an effective 44×44 at the corner. */}
              <button
                type="button"
                onClick={() => removePhoto(url)}
                aria-label={L("إزالة الصورة", "Remove photo")}
                className="absolute end-1 top-1 flex size-8 items-center justify-center rounded-full bg-scrim/70 text-scrim-foreground transition-colors before:absolute before:-inset-2 before:content-[''] hover:bg-scrim/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <X className="size-4" />
              </button>
            </div>
          ))}
          {photos.length < MAX_PHOTOS && isLoggedIn && (
            <Button
              type="button"
              variant="outline"
              onClick={() => fileInputRef.current?.click()}
              disabled={uploading}
              className="size-20 flex-col gap-1 rounded-md border-dashed px-0 text-muted-foreground shadow-none hover:text-foreground [&_svg]:size-5"
            >
              {uploading ? <Loader2 className="animate-spin" /> : <ImagePlus />}
              <span className="text-caption">{L("إضافة", "Add")}</span>
            </Button>
          )}
        </div>
        {!isLoggedIn && (
          <p className="text-caption text-muted-foreground">
            {L(
              "تقدر تضيف الصور بعد تسجيل الدخول.",
              "You can add photos after signing in.",
            )}
          </p>
        )}
        {uploadError && <p className="text-caption text-destructive">{uploadError}</p>}
      </div>

      <Card className="border-dashed">
        <CardContent className="p-4 text-caption leading-relaxed text-muted-foreground">
          {L(
            "كل البيانات دي هتساعد المهندس بس، ومفيش حاجة إجبارية غير عدد الأدوار (ووصف المشكلة لو الخدمة إصلاح عطل).",
            "All of this only helps the engineer — nothing here is required except the floor count (and the problem description for a repair).",
          )}
        </CardContent>
      </Card>
    </div>
  );
}
