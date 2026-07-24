"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { ArrowLeft, Boxes } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { GuidancePanel } from "@/components/ui/guidance-panel";
import { useI18n } from "@/lib/i18n";
import { useCabinDesignStore } from "@/lib/store/cabinDesign.store";
import { CabinConfigurator } from "@/components/cabin/CabinConfigurator";

export default function ConfigureCabinPage() {
  const router = useRouter();
  const { t, locale } = useI18n();
  const L = (ar: string, en: string) => (locale === "ar" ? ar : en);

  const selectedManufacturerId = useCabinDesignStore((s) => s.selectedManufacturerId);
  const catalog = useCabinDesignStore((s) => s.catalog);
  const catalogLoading = useCabinDesignStore((s) => s.catalogLoading);
  const catalogError = useCabinDesignStore((s) => s.catalogError);
  const setManufacturer = useCabinDesignStore((s) => s.setManufacturer);
  const loadCatalog = useCabinDesignStore((s) => s.loadCatalog);

  const [resolvedId, setResolvedId] = useState<string | null>(null);

  useEffect(() => {
    const param =
      typeof window !== "undefined" ? new URLSearchParams(window.location.search).get("m") : null;
    const id = param || selectedManufacturerId;
    if (!id) {
      router.replace("/design-cabin/manufacturer");
      return;
    }
    setResolvedId(id);
    setManufacturer(id);
    loadCatalog(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const loading = !catalog && !catalogError;

  return (
    <div className="container mx-auto max-w-6xl px-4 sm:px-6 lg:px-8 py-8 lg:py-12">
      <div className="mb-6 flex items-center justify-between">
        <div>
          <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
            {L("الخطوة 2 من 3", "Step 2 of 3")}
          </p>
          <h1 className="text-2xl font-bold tracking-tight text-foreground">{L("صمّم كابينتك", "Design your cabin")}</h1>
          {catalog?.manufacturer && (
            <p className="mt-1 inline-flex items-center gap-1.5 text-sm text-muted-foreground">
              <Boxes className="size-3.5" />
              {catalog.manufacturer.companyName}
              <Link href="/design-cabin/manufacturer" className="ms-2 text-primary underline-offset-2 hover:underline">
                {L("تغيير", "change")}
              </Link>
            </p>
          )}
        </div>
        <Button asChild variant="ghost" size="sm">
          <Link href="/design-cabin/manufacturer">
            <ArrowLeft className="size-4 rtl:rotate-180" />
            {L("رجوع", "Back")}
          </Link>
        </Button>
      </div>

      <GuidancePanel
        storageKey="cabin"
        title={t.guidance.cabin.title}
        steps={[
          t.guidance.cabin.step1,
          t.guidance.cabin.step2,
          t.guidance.cabin.step3,
          t.guidance.cabin.step4,
        ]}
        learnMoreHref="/how-it-works#cabin"
        className="mb-6"
      />

      {catalogError && (
        <Card className="border-destructive/30 bg-destructive-soft">
          <CardContent className="flex items-center justify-between p-5">
            <span className="text-sm text-destructive">{catalogError}</span>
            <div className="flex gap-2">
              <Button variant="outline" size="sm" onClick={() => resolvedId && loadCatalog(resolvedId)}>
                {L("إعادة المحاولة", "Retry")}
              </Button>
              <Button asChild size="sm">
                <Link href="/design-cabin/manufacturer">{L("اختر مُصنّعًا آخر", "Choose another")}</Link>
              </Button>
            </div>
          </CardContent>
        </Card>
      )}

      {loading && !catalogError && (
        <div className="grid gap-6 lg:grid-cols-[1fr_360px]">
          <Skeleton className="h-[420px] w-full rounded-xl" />
          <Skeleton className="h-[420px] w-full rounded-xl" />
        </div>
      )}

      {catalog && !catalogLoading && (
        <CabinConfigurator onContinue={() => router.push("/design-cabin/review")} />
      )}
    </div>
  );
}
