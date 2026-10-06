"use client";

import { useState } from "react";
import { MapPin, MessageCircle, Phone } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { Money } from "@/components/admin";
import { ServiceRequest, formatCairoDate } from "@/lib/service-requests";

const BUILDING_TYPE_LABELS: Record<string, string> = {
  RESIDENTIAL: "سكني",
  COMMERCIAL: "تجاري",
  MEDICAL: "طبي",
  HOTEL: "فندقي",
  OTHER: "أخرى",
};

const SLOT_LABELS: Record<string, string> = {
  MORNING: "صباحاً",
  AFTERNOON: "بعد الظهر",
  EVENING: "مساءً",
};

/** Bare digits for tel:/wa.me links — strip spaces, dashes and parens. */
function digitsOnly(phone: string): string {
  return phone.replace(/[^\d+]/g, "");
}

function InfoRow({ label, value, dir }: { label: string; value?: string | number | null; dir?: "ltr" | "rtl" }) {
  if (value === null || value === undefined || value === "") return null;
  return (
    <div className="space-y-0.5">
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="text-sm font-medium" dir={dir}>
        {value}
      </dd>
    </div>
  );
}

export function RequestSummary({ request }: { request: ServiceRequest }) {
  const [lightbox, setLightbox] = useState<string | null>(null);
  const photos = request.photoUrls ?? [];

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader>
          <CardTitle className="text-base">العميل</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          <dl className="grid grid-cols-2 gap-3">
            <InfoRow label="الاسم" value={request.customer?.name} />
            <InfoRow label="البريد الإلكتروني" value={request.customer?.email} dir="ltr" />
          </dl>

          <div className="border-t pt-3">
            <p className="mb-2 text-xs font-medium text-muted-foreground">بيانات التواصل بالطلب</p>
            <dl className="grid grid-cols-2 gap-3">
              <InfoRow label="اسم التواصل" value={request.contactName} />
            </dl>
            <div className="mt-2 flex flex-wrap gap-2">
              <a
                href={`tel:${digitsOnly(request.contactPhone)}`}
                className="inline-flex items-center gap-1.5 rounded-md border border-border px-3 py-1.5 text-sm hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                dir="ltr"
              >
                <Phone className="h-3.5 w-3.5" /> {request.contactPhone}
              </a>
              {request.altPhone && (
                <a
                  href={`tel:${digitsOnly(request.altPhone)}`}
                  className="inline-flex items-center gap-1.5 rounded-md border border-border px-3 py-1.5 text-sm hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  dir="ltr"
                >
                  <Phone className="h-3.5 w-3.5" /> {request.altPhone}
                </a>
              )}
              {request.whatsapp && (
                <a
                  href={`https://wa.me/${digitsOnly(request.whatsapp).replace(/^\+/, "")}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-md border border-success px-3 py-1.5 text-sm text-success hover:bg-success-soft focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  dir="ltr"
                >
                  <MessageCircle className="h-3.5 w-3.5" /> واتساب
                </a>
              )}
            </div>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">العنوان</CardTitle>
        </CardHeader>
        <CardContent className="space-y-2">
          <p className="text-sm font-medium">
            {request.street}
            {request.landmark ? `، ${request.landmark}` : ""}
          </p>
          <p className="text-sm text-muted-foreground">
            {request.city}، {request.governorate}
          </p>
          {request.mapUrl && (
            <a
              href={request.mapUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 rounded-sm text-sm text-primary underline underline-offset-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <MapPin className="h-3.5 w-3.5" /> عرض على الخريطة
            </a>
          )}
          <div className="border-t pt-2">
            <dl className="grid grid-cols-2 gap-3">
              <InfoRow
                label="الموعد المفضل"
                value={
                  request.preferredDate
                    ? formatCairoDate(request.preferredDate, { timeStyle: undefined }) +
                      (request.preferredSlot
                        ? ` — ${SLOT_LABELS[request.preferredSlot] ?? request.preferredSlot}`
                        : "")
                    : null
                }
              />
            </dl>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">الأسانسير</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          <dl className="grid grid-cols-2 gap-3">
            <InfoRow
              label="نوع المبنى"
              value={BUILDING_TYPE_LABELS[request.buildingType] ?? request.buildingType}
            />
            <InfoRow label="عدد الطوابق" value={request.floors} />
            <InfoRow label="عدد المحطات" value={request.stops} />
            <InfoRow label="الحمولة" value={request.capacityKg ? `${request.capacityKg} كجم` : null} />
            <InfoRow label="نوع الباب" value={request.doorType} />
            <InfoRow label="الماركة الحالية" value={request.existingBrand} />
          </dl>
          {request.problemDescription && (
            <div className="border-t pt-2">
              <p className="mb-1 text-xs text-muted-foreground">وصف المشكلة</p>
              <p className="whitespace-pre-line text-sm">{request.problemDescription}</p>
            </div>
          )}

          {photos.length > 0 && (
            <div className="border-t pt-3">
              <p className="mb-2 text-xs text-muted-foreground">الصور المرفقة</p>
              <div className="grid grid-cols-3 gap-2">
                {photos.map((url, i) => (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    key={i}
                    src={url}
                    alt={`صورة ${i + 1}`}
                    className="aspect-square w-full cursor-pointer rounded-md border object-cover transition hover:opacity-80"
                    onClick={() => setLightbox(url)}
                  />
                ))}
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">رسوم المعاينة</CardTitle>
        </CardHeader>
        <CardContent className="space-y-2">
          <p className="text-xl font-bold">
            <Money amount={request.inspectionFee} />
          </p>
          {request.paidAt && (
            <Badge variant="success">
              تم الدفع {formatCairoDate(request.paidAt, { timeStyle: undefined })}
            </Badge>
          )}
        </CardContent>
      </Card>

      <Dialog open={!!lightbox} onOpenChange={(open) => !open && setLightbox(null)}>
        <DialogContent className="max-w-3xl border-none bg-transparent p-0 shadow-none">
          {lightbox && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={lightbox} alt="صورة مكبرة" className="max-h-[85vh] w-full rounded-md object-contain" />
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
