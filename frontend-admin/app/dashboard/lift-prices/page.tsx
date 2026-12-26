"use client";

import { ExternalLink } from "lucide-react";
import { ErrorState, LoadingState, PageHeader } from "@/components/admin";
import { LiftPricesEditor } from "@/components/lift-prices/LiftPricesEditor";
import { Button } from "@/components/ui/button";
import { apiClient } from "@/lib/api/client";
import { LIFT_PRICES_KEY, storedList } from "@/lib/calculator/editor";
import { emptyPriceList, priceListOf } from "@/lib/calculator/price";
import { siteOrigin } from "@/lib/site-origin";
import { useAsync } from "@/lib/use-async";

/** The stored list; an older card arrives from the server already in today's shape. */
async function load() {
  const [{ values, versions }, published] = await Promise.all([apiClient.getRegistryValues([LIFT_PRICES_KEY]), apiClient.getLiftPriceList()]);
  return {
    list: storedList(values[LIFT_PRICES_KEY]) ?? (published.enabled ? priceListOf(published) : emptyPriceList()),
    savedAt: versions[LIFT_PRICES_KEY] ?? null,
  };
}

/** Lift prices: the one screen that fills the calculator and the price pages, on the site and in the app. */
export default function LiftPricesPage() {
  const { data, error, reload } = useAsync(load, []);
  return (
    <div>
      <PageHeader
        title="أسعار المصاعد"
        description="اكتب سعر عمارة من 5 أدوار لكل فئة، والباقي يُحسب أمامك. هذه الأسعار تظهر في الحاسبة وصفحات الأسعار على الموقع والتطبيق."
        actions={
          <Button asChild variant="outline">
            <a href={`${siteOrigin()}/elevator-price-calculator`} target="_blank" rel="noreferrer">
              <ExternalLink className="size-4" />
              افتح الحاسبة
            </a>
          </Button>
        }
      />
      {/* No form while the list is not known: an empty one would let «حفظ» wipe the real prices. */}
      {error ? <ErrorState error={error} onRetry={() => void reload()} /> : data ? <LiftPricesEditor initial={data.list} savedAt={data.savedAt} /> : <LoadingState variant="detail" />}
    </div>
  );
}
