"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Boxes, MapPin, Star, ArrowRight, Clock } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { StepHint } from "@/components/ui/step-hint";
import { useI18n } from "@/lib/i18n";
import { apiClient } from "@/lib/api/client";
import { useCabinDesignStore } from "@/lib/store/cabinDesign.store";
import type { CabinManufacturer } from "@/lib/cabin/types";

export default function PickManufacturerPage() {
  const router = useRouter();
  const { t, locale } = useI18n();
  const L = (ar: string, en: string) => (locale === "ar" ? ar : en);
  const setManufacturer = useCabinDesignStore((s) => s.setManufacturer);

  const [manufacturers, setManufacturers] = useState<CabinManufacturer[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    apiClient
      .getCabinManufacturers()
      .then(setManufacturers)
      .catch(() => setError(L("تعذّر تحميل المُصنّعين", "Failed to load manufacturers")));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const pick = (id: string) => {
    setManufacturer(id);
    router.push(`/design-cabin/configure?m=${id}`);
  };

  return (
    <div className="container mx-auto max-w-5xl px-4 sm:px-6 lg:px-8 py-12 lg:py-16">
      <div className="mb-8">
        <h1 className="text-2xl font-bold text-foreground md:text-3xl">
          {L("اختر مُصنّع الكابينة", "Choose a cabin manufacturer")}
        </h1>
        <p className="mt-2 text-muted-foreground">
          {L(
            "تختلف الخامات والأسعار حسب المُصنّع. اختر مُصنّعًا لبدء التصميم بأسعاره.",
            "Materials and prices vary by manufacturer. Pick one to design with their catalog and pricing.",
          )}
        </p>
        <StepHint className="mt-3">{t.guidance.cabin.manufacturerTip}</StepHint>
      </div>

      {error && (
        <Card className="border-destructive/30 bg-destructive-soft">
          <CardContent className="flex items-center justify-between p-5">
            <span className="text-sm text-destructive">{error}</span>
            <Button variant="outline" size="sm" onClick={() => location.reload()}>
              {L("إعادة المحاولة", "Retry")}
            </Button>
          </CardContent>
        </Card>
      )}

      {!manufacturers && !error && (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {[0, 1, 2].map((i) => (
            <Skeleton key={i} className="h-44 w-full rounded-xl" />
          ))}
        </div>
      )}

      {manufacturers && manufacturers.length === 0 && (
        <Card>
          <CardContent className="flex flex-col items-center gap-3 p-10 text-center">
            <div className="flex size-12 items-center justify-center rounded-full bg-accent">
              <Boxes className="size-6 text-muted-foreground" />
            </div>
            <p className="text-sm text-muted-foreground">
              {L("لا يوجد مُصنّعو كبائن متاحون حاليًا.", "No cabin manufacturers available yet.")}
            </p>
          </CardContent>
        </Card>
      )}

      {manufacturers && manufacturers.length > 0 && (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {manufacturers.map((m) => (
            <Card key={m.id} className="overflow-hidden transition-shadow hover:shadow-md">
              <CardContent className="p-5">
                <div className="flex items-center gap-3">
                  <div className="flex size-11 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
                    {m.logo ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={m.logo} alt="" className="size-11 rounded-lg object-cover" />
                    ) : (
                      <Boxes className="size-5" />
                    )}
                  </div>
                  <div className="min-w-0">
                    <h3 className="truncate text-sm font-semibold text-foreground">{m.companyName}</h3>
                    <div className="mt-0.5 flex items-center gap-2 text-xs text-muted-foreground">
                      {m.governorate && (
                        <span className="inline-flex items-center gap-1">
                          <MapPin className="size-3" /> {m.governorate}
                        </span>
                      )}
                      {typeof m.rating === "number" && m.rating > 0 && (
                        <span className="inline-flex items-center gap-1">
                          <Star className="size-3 fill-current text-warning" /> {m.rating.toFixed(1)}
                        </span>
                      )}
                    </div>
                  </div>
                </div>
                <p className="mt-3 line-clamp-2 text-xs text-muted-foreground">
                  {locale === "ar" && m.descriptionAr ? m.descriptionAr : m.description}
                </p>
                {m.cabinPricingProfile && (
                  <div className="mt-3 flex items-center gap-3 text-xs text-muted-foreground">
                    <span dir="ltr">
                      {L("يبدأ من", "From")} {m.cabinPricingProfile.basePrice.toLocaleString()}{" "}
                      {m.cabinPricingProfile.currency}
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <Clock className="size-3" /> {m.cabinPricingProfile.leadTimeDays}{" "}
                      {L("يوم", "days")}
                    </span>
                  </div>
                )}
                <Button className="mt-4 w-full" onClick={() => pick(m.id)}>
                  {L("صمّم مع هذا المُصنّع", "Design with this maker")}
                  <ArrowRight className="size-4 rtl:rotate-180" />
                </Button>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
