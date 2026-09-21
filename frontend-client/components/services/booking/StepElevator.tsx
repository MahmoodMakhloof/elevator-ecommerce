"use client";

import { useRef, useState } from "react";
import { ImagePlus, Loader2, X } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useI18n } from "@/lib/i18n";
import { apiClient } from "@/lib/api/client";
import { cn } from "@/lib/utils";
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
}

/** Step 2: the elevator's specs, plus optional photos. */
export function StepElevator({ type, value, onChange }: Props) {
  const { locale } = useI18n();
  const L = (ar: string, en: string) => (locale === "ar" ? ar : en);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);

  const photos = value.photoUrls ?? [];
  const isReplacement = type !== "NEW_INSTALLATION";
  const problemRequired = type === "REPAIR";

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
        <h2 className="text-lg font-bold text-foreground">
          {L("تفاصيل الأسانسير", "Elevator details")}
        </h2>
        <p className="mt-1 text-sm text-muted-foreground">
          {L(
            "أي معلومة تديها دلوقتي بتساعد المهندس يجهّز نفسه قبل الزيارة.",
            "Anything you tell us now helps the engineer prepare before the visit.",
          )}
        </p>
      </div>

      {/* Building type */}
      <div className="space-y-2">
        <Label>{L("نوع المبنى", "Building type")}</Label>
        <div className="flex flex-wrap gap-2">
          {BUILDING_TYPES.map((bt) => (
            <Chip
              key={bt.value}
              selected={value.buildingType === bt.value}
              onClick={() => onChange({ buildingType: bt.value })}
            >
              {locale === "ar" ? bt.ar : bt.en}
            </Chip>
          ))}
        </div>
      </div>

      {/* Floors / stops */}
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor="floors">{L("عدد الأدوار", "Number of floors")}</Label>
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
            placeholder={L("مثال: ٦", "e.g. 6")}
          />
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
            placeholder={L("لو مختلف عن عدد الأدوار", "If different from the floor count")}
          />
        </div>
      </div>

      {/* Capacity */}
      <div className="space-y-2">
        <Label>{L("الحمولة المطلوبة (كجم)", "Required capacity (kg)")}</Label>
        <div className="flex flex-wrap gap-2">
          {CAPACITY_OPTIONS.map((kg) => (
            <Chip
              key={kg}
              selected={value.capacityKg === kg}
              onClick={() => onChange({ capacityKg: kg })}
            >
              {kg}
            </Chip>
          ))}
          <Chip
            selected={false}
            onClick={() => onChange({ capacityKg: undefined })}
          >
            {L("مش عارف", "Not sure")}
          </Chip>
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
          placeholder={L(
            "إيه اللي حاصل بالظبط؟ صوت، رعشة، وقوف مفاجئ...",
            "What's happening exactly? Noise, shaking, sudden stops...",
          )}
        />
      </div>

      {/* Photos */}
      <div className="space-y-2">
        <Label>{L("صور (اختياري، حتى ٨ صور)", "Photos (optional, up to 8)")}</Label>
        <input
          ref={fileInputRef}
          type="file"
          accept="image/*"
          multiple
          className="hidden"
          onChange={(e) => void handleFiles(e.target.files)}
        />
        <div className="flex flex-wrap gap-3">
          {photos.map((url) => (
            <div key={url} className="group relative size-20 overflow-hidden rounded-md border border-border">
              <img src={url} alt="" className="size-full object-cover" />
              <button
                type="button"
                onClick={() => removePhoto(url)}
                aria-label={L("إزالة الصورة", "Remove photo")}
                className="absolute end-1 top-1 flex size-5 items-center justify-center rounded-full bg-ink/70 text-white transition-opacity"
              >
                <X className="size-3" />
              </button>
            </div>
          ))}
          {photos.length < MAX_PHOTOS && (
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              disabled={uploading}
              className="flex size-20 flex-col items-center justify-center gap-1 rounded-md border border-dashed border-border-strong text-muted-foreground transition-colors hover:border-primary/50 hover:text-foreground disabled:opacity-60"
            >
              {uploading ? (
                <Loader2 className="size-5 animate-spin" />
              ) : (
                <ImagePlus className="size-5" />
              )}
              <span className="text-[11px]">{L("إضافة", "Add")}</span>
            </button>
          )}
        </div>
        {uploadError && <p className="text-xs text-destructive">{uploadError}</p>}
      </div>

      <Card className="border-dashed">
        <CardContent className="p-4 text-xs leading-relaxed text-muted-foreground">
          {L(
            "كل البيانات دي هتساعد المهندس بس، ومفيش حاجة إجبارية غير عدد الأدوار (ووصف المشكلة لو الخدمة إصلاح عطل).",
            "All of this only helps the engineer — nothing here is required except the floor count (and the problem description for a repair).",
          )}
        </CardContent>
      </Card>
    </div>
  );
}
