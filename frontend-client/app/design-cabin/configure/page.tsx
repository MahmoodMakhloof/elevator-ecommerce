"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { useI18n } from "@/lib/i18n";
import { useCabinDesignStore } from "@/lib/store/cabinDesign.store";
import { CabinConfigurator } from "@/components/cabin/CabinConfigurator";

export default function ConfigureCabinPage() {
  const router = useRouter();
  const { locale } = useI18n();
  const L = (ar: string, en: string) => (locale === "ar" ? ar : en);

  const catalog = useCabinDesignStore((s) => s.catalog);
  const catalogLoading = useCabinDesignStore((s) => s.catalogLoading);
  const catalogError = useCabinDesignStore((s) => s.catalogError);
  const loadCatalog = useCabinDesignStore((s) => s.loadCatalog);

  useEffect(() => {
    // One catalog for everyone — no manufacturer to resolve first.
    if (!catalog) void loadCatalog();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div className="container mx-auto max-w-6xl px-4 py-8 sm:px-6 lg:px-8 lg:py-12">
      <div className="mb-6 flex items-center justify-between">
        <div>
          <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
            {L("الخطوة 2 من 3", "Step 2 of 3")}
          </p>
          <h1 className="text-2xl font-bold tracking-tight text-foreground">
            {L("صمّم كابينتك", "Design your cabin")}
          </h1>
        </div>
        <Button asChild variant="ghost" size="sm">
          <Link href="/design-cabin">
            <ArrowLeft className="size-4 rtl:rotate-180" />
            {L("رجوع", "Back")}
          </Link>
        </Button>
      </div>

      <p className="mb-6 max-w-2xl text-sm text-muted-foreground">
        {L(
          "اختار المقاس والخامات، وشوف كابينتك تتجمع قدامك بثلاثة أبعاد. السعر بيتحدث تلقائيًا.",
          "Choose a size and your finishes. Explore your cabin in 3D as it comes together, with a live price for your design.",
        )}
      </p>

      {catalogError && (
        <Card className="border-destructive/30 bg-destructive-soft">
          <CardContent className="flex items-center justify-between p-5">
            <span className="text-sm text-destructive">{catalogError}</span>
            <Button
              variant="outline"
              size="sm"
              onClick={() => void loadCatalog()}
            >
              {L("إعادة المحاولة", "Try again")}
            </Button>
          </CardContent>
        </Card>
      )}

      {!catalog && !catalogError && (
        <div className="grid gap-6 lg:grid-cols-[1fr_360px]">
          <Skeleton className="h-[420px] w-full rounded-xl" />
          <Skeleton className="h-[420px] w-full rounded-xl" />
        </div>
      )}

      {catalog && !catalogLoading && (
        <CabinConfigurator
          onContinue={() => router.push("/design-cabin/review")}
        />
      )}
    </div>
  );
}
