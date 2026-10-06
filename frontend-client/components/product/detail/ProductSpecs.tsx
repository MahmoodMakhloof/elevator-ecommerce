"use client";

import Link from "next/link";
import type { BrandRef } from "@/lib/types";
import type { SpecRow as SpecRowData } from "@/lib/catalog/specs";
import { Card } from "@/components/ui/card";
import { useI18n } from "@/lib/i18n";
import { brandPath } from "@/lib/seo/site";
import { cn } from "@/lib/utils";

/** Description, plus a specs card only when real specs exist. */
export function ProductSpecs({
  itemDescription,
  brandRef,
  brandLabel,
  categoryName,
  specRows,
}: {
  itemDescription?: string;
  brandRef?: BrandRef | null;
  brandLabel: string | null;
  categoryName?: string;
  specRows: SpecRowData[];
}) {
  const { t, locale } = useI18n();
  const isAr = locale === "ar";

  return (
    <section
      className={cn(
        "mt-12 grid gap-10 border-t border-border pt-10 md:mt-16",
        specRows.length > 0 && "lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)] lg:gap-14"
      )}
    >
      <div>
        <h2 className="mb-4 text-h3 text-foreground">{t.items.description}</h2>
        {itemDescription ? (
          <p className="max-w-[68ch] whitespace-pre-line text-body leading-8 text-muted-foreground">
            {itemDescription}
          </p>
        ) : (
          <p className="text-small text-muted-foreground">
            {isAr ? "لا يتوفر وصف لهذا المنتج." : "No description available for this product."}
          </p>
        )}
        {brandRef && brandLabel && (
          <Link
            href={brandPath(brandRef)}
            className="mt-5 inline-flex min-h-11 items-center text-small font-medium text-primary hover:underline"
          >
            {isAr ? `كل منتجات ${brandLabel} وأسعارها ←` : `All ${brandLabel} products →`}
          </Link>
        )}
      </div>

      {specRows.length > 0 && (
        <div>
          <h2 className="mb-4 text-h3 text-foreground">{t.items.specifications}</h2>
          <Card className="overflow-hidden">
            <dl className="divide-y divide-border text-small">
              {categoryName && <SpecRow label={t.items.category} value={categoryName} />}
              {brandLabel && (
                <SpecRow label={isAr ? "العلامة التجارية" : "Brand"} value={brandLabel} />
              )}
              {specRows.map((row) => (
                <SpecRow key={row.key} label={row.label} value={row.value} />
              ))}
            </dl>
          </Card>
        </div>
      )}
    </section>
  );
}

function SpecRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-start justify-between gap-4 px-4 py-3 odd:bg-surface/60">
      <dt className="capitalize text-muted-foreground">{label}</dt>
      {/* dir=auto keeps Latin values like "1 m/s" from flipping in RTL */}
      <dd dir="auto" className="text-end font-medium text-foreground">{value}</dd>
    </div>
  );
}
