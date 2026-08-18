"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { Boxes, ArrowRight, Pencil } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { useI18n } from "@/lib/i18n";
import { useCabinDesignStore } from "@/lib/store/cabinDesign.store";
import { swatchColor } from "@/lib/cabin/swatch";
import type { CabinModel } from "@/lib/cabin/types";

/**
 * Step 1: start from a standard cabin, or from nothing.
 *
 * The customer no longer picks a factory. They design what they want, the system
 * prices it against every factory that can build it, and assigns one after the
 * order is placed — so the choice here is about the cabin, not the supplier.
 */
export default function DesignCabinLandingPage() {
  const router = useRouter();
  const { locale } = useI18n();
  const L = (ar: string, en: string) => (locale === "ar" ? ar : en);

  const models = useCabinDesignStore((s) => s.models);
  const catalog = useCabinDesignStore((s) => s.catalog);
  const loadModels = useCabinDesignStore((s) => s.loadModels);
  const loadCatalog = useCabinDesignStore((s) => s.loadCatalog);
  const applyModel = useCabinDesignStore((s) => s.applyModel);
  const startFromScratch = useCabinDesignStore((s) => s.startFromScratch);

  useEffect(() => {
    // The catalog is needed to map a model's options onto their groups, so both
    // load here rather than waiting for the configurator.
    if (!catalog) void loadCatalog();
    if (!models) void loadModels();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const start = (model: CabinModel) => {
    applyModel(model);
    router.push("/design-cabin/configure");
  };

  const startBlank = () => {
    startFromScratch();
    router.push("/design-cabin/configure");
  };

  return (
    <div className="container mx-auto max-w-5xl px-4 py-12 sm:px-6 lg:px-8 lg:py-16">
      <div className="rounded-xl border border-border bg-gradient-to-br from-primary/5 via-card to-card p-8 md:p-12">
        <span className="inline-flex items-center gap-2 rounded-full bg-primary/10 px-3 py-1 text-xs font-semibold text-primary">
          <Boxes className="size-3.5" />
          {L("صمّم كابينتك", "Design your cabin")}
        </span>
        <h1 className="mt-4 text-3xl font-bold tracking-tight text-foreground md:text-4xl">
          {L("صمّم كابينة مصعدك", "Design your elevator cabin")}
        </h1>
        <p className="mt-3 max-w-2xl text-muted-foreground">
          {L(
            "ابدأ من كابينة جاهزة وعدّل فيها، أو ابدأ من الصفر. اختار المقاسات والخامات وشوف السعر على طول — واحنا بندوّر على المصنع المناسب وننفّذ.",
            "Start from a ready cabin and adjust it, or start from scratch. Choose the size and the finishes and see your price straight away — we find the right factory and get it built.",
          )}
        </p>
      </div>

      <div className="mt-10">
        <div className="mb-4 flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="text-xl font-bold text-foreground">
            {L("ابدأ من كابينة جاهزة", "Start from a ready cabin")}
          </h2>
          <Button variant="outline" size="sm" onClick={startBlank}>
            <Pencil className="size-4" />
            {L("ابدأ من الصفر", "Start from scratch")}
          </Button>
        </div>

        {!models && (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {[0, 1, 2].map((i) => (
              <Skeleton key={i} className="h-64 w-full rounded-xl" />
            ))}
          </div>
        )}

        {models && models.length === 0 && (
          <Card>
            <CardContent className="p-8 text-center">
              <p className="text-sm font-medium text-foreground">
                {L("مفيش كابينات جاهزة دلوقتي", "No ready cabins right now")}
              </p>
              <p className="mt-1 text-sm text-muted-foreground">
                {L(
                  "ابدأ من الصفر وحدد مقاساتك وخاماتك بنفسك.",
                  "Start from scratch and set your own size and finishes.",
                )}
              </p>
              <Button className="mt-4" variant="electric" onClick={startBlank}>
                {L("ابدأ التصميم", "Start designing")}
                <ArrowRight className="size-4 rtl:rotate-180" />
              </Button>
            </CardContent>
          </Card>
        )}

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {models?.map((model) => (
            <Card key={model.id} className="overflow-hidden transition-shadow hover:shadow-md">
              <div
                className="h-40 bg-cover bg-center"
                style={
                  model.heroImage
                    ? { backgroundImage: `url(${model.heroImage})` }
                    : { backgroundColor: swatchColor({ name: model.name }) }
                }
                aria-hidden
              />
              <CardContent className="p-5">
                <h3 className="font-semibold text-foreground">
                  {locale === "ar" && model.nameAr ? model.nameAr : model.name}
                </h3>
                <p className="mt-1 text-xs text-muted-foreground" dir="ltr">
                  {model.widthMm} × {model.depthMm} × {model.heightMm} mm
                </p>
                {(model.capacityKg || model.personCount) && (
                  <p className="mt-0.5 text-xs text-muted-foreground">
                    {model.capacityKg ? `${model.capacityKg} kg` : ""}
                    {model.capacityKg && model.personCount ? " · " : ""}
                    {model.personCount
                      ? L(`${model.personCount} أفراد`, `${model.personCount} people`)
                      : ""}
                  </p>
                )}
                {(model.description || model.descriptionAr) && (
                  <p className="mt-2 line-clamp-2 text-sm text-muted-foreground">
                    {locale === "ar" && model.descriptionAr
                      ? model.descriptionAr
                      : model.description}
                  </p>
                )}
                <Button className="mt-4 w-full" variant="electric" onClick={() => start(model)}>
                  {L("ابدأ بيها", "Start with this")}
                  <ArrowRight className="size-4 rtl:rotate-180" />
                </Button>
              </CardContent>
            </Card>
          ))}
        </div>
      </div>
    </div>
  );
}
