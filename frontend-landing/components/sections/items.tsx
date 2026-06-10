"use client";

import { useEffect, useState } from "react";
import { motion } from "framer-motion";
import Link from "next/link";
import { ArrowLeft, Package, ShoppingCart, ImageOff } from "lucide-react";
import { useI18n } from "@/lib/i18n/context";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorState } from "@/components/ui/error-state";
import {
  MarketingSection,
  Eyebrow,
  SkeletonBlock,
  revealContainer,
  revealItem,
} from "./_marketing-kit";

type Item = {
  id: string;
  name: string;
  nameAr?: string;
  description?: string;
  descriptionAr?: string;
  image?: string;
  sku?: string;
};

export function ItemsSection() {
  const { t, locale } = useI18n();
  const [items, setItems] = useState<Item[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);

  const fetchItems = async () => {
    setLoading(true);
    setError(false);
    try {
      const apiUrl =
        process.env.NEXT_PUBLIC_API_URL || "https://montralift.com/api/v1";
      const res = await fetch(`${apiUrl}/client/items?limit=10`, {
        headers: {
          "Content-Type": "application/json",
        },
      });

      if (!res.ok) {
        console.error("Failed to fetch items:", res.status);
        throw new Error("Failed to fetch");
      }

      const data = await res.json();
      const itemsArray = data.items || data.data || data;

      if (Array.isArray(itemsArray) && itemsArray.length > 0) {
        setItems(
          itemsArray.slice(0, 10).map((i: any) => ({
            id: i.id,
            name: i.name || i.title,
            nameAr: i.nameAr || i.titleAr,
            description: i.description || i.descriptionAr || "",
            descriptionAr: i.descriptionAr,
            image: i.images?.[0]?.url || i.image || i.images?.[0],
            sku: i.sku,
          }))
        );
      } else {
        setItems([]);
      }
    } catch (e) {
      console.error("Error fetching items:", e);
      setItems([]);
      setError(true);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchItems();
  }, []);

  return (
    <MarketingSection id="items" tone="surface">
      <div className="container-custom">
        <div className="mb-12 flex flex-col items-start justify-between gap-6 sm:flex-row sm:items-end">
          <div className="flex flex-col gap-3">
            <Eyebrow icon={Package}>{t.items.badge}</Eyebrow>
            <h2 className="text-3xl font-bold tracking-tight text-foreground md:text-4xl">
              {t.items.title}{" "}
              <span className="text-electric">{t.items.titleHighlight}</span>{" "}
              {t.items.titleSuffix}
            </h2>
          </div>
          <Button asChild variant="outline" className="group shrink-0">
            <Link href="/marketplace">
              {t.items.viewMarketplace}
              <ArrowLeft className="size-4 transition-transform group-hover:-translate-x-1 rtl:rotate-180 rtl:group-hover:translate-x-1" />
            </Link>
          </Button>
        </div>

        {loading ? (
          <div className="scrollbar-hide overflow-x-auto pb-2">
            <div className="grid min-w-full auto-cols-[minmax(260px,1fr)] grid-flow-col gap-6">
              {Array.from({ length: 4 }).map((_, i) => (
                <div
                  key={i}
                  className="min-w-[260px] rounded-lg border border-border bg-card p-4 shadow-sm"
                >
                  <SkeletonBlock className="h-48 w-full rounded-md" />
                  <SkeletonBlock className="mt-4 h-6 w-3/4" />
                  <SkeletonBlock className="mt-2 h-4 w-1/3" />
                </div>
              ))}
            </div>
          </div>
        ) : error && items.length === 0 ? (
          <ErrorState onRetry={fetchItems} />
        ) : items.length === 0 ? (
          <EmptyState
            icon={Package}
            title={t.items.noItems}
            action={
              <Button asChild variant="electric">
                <Link href="/marketplace">{t.items.browseMarketplace}</Link>
              </Button>
            }
          />
        ) : (
          <motion.div
            variants={revealContainer}
            initial="hidden"
            whileInView="visible"
            viewport={{ once: true, amount: 0.15 }}
            className="scrollbar-hide overflow-x-auto pb-2"
          >
            <div className="grid min-w-full auto-cols-[minmax(260px,1fr)] grid-flow-col gap-6">
              {items.map((item) => {
                const name =
                  locale === "ar" && item.nameAr ? item.nameAr : item.name;
                const description =
                  locale === "ar" && item.descriptionAr
                    ? item.descriptionAr
                    : item.description;

                return (
                  <motion.div
                    key={item.id}
                    variants={revealItem}
                    className="hover-lift group flex h-full min-w-[260px] flex-col overflow-hidden rounded-lg border border-border bg-card shadow-sm"
                  >
                    <Link
                      href={`/marketplace/items/${item.id}`}
                      className="flex h-full flex-col"
                    >
                      <div className="relative h-48 w-full overflow-hidden bg-surface">
                        {item.image ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            src={item.image}
                            alt={name}
                            className="size-full object-cover transition-transform duration-500 group-hover:scale-110"
                          />
                        ) : (
                          <div className="flex size-full items-center justify-center bg-engineered-grid text-muted-foreground">
                            <ImageOff className="size-7" />
                          </div>
                        )}
                      </div>

                      <div className="flex flex-grow flex-col p-5">
                        <h3 className="line-clamp-2 text-base font-semibold leading-tight tracking-tight text-card-foreground transition-colors group-hover:text-primary">
                          {name}
                        </h3>
                        {description && (
                          <p className="mt-2 line-clamp-2 text-sm leading-relaxed text-muted-foreground">
                            {description}
                          </p>
                        )}
                        {item.sku && (
                          <p className="mt-1 text-xs text-muted-foreground">
                            {t.items.productCode}:{" "}
                            <span className="font-mono text-electric">
                              {item.sku}
                            </span>
                          </p>
                        )}
                      </div>

                      <div className="mt-auto flex items-center justify-between border-t border-border p-5">
                        <span className="text-sm font-medium text-muted-foreground">
                          {t.items.buyNow}
                        </span>
                        <span
                          className="inline-flex size-9 items-center justify-center rounded-md bg-electric text-electric-foreground shadow-electric transition-colors group-hover:bg-electric-hover"
                          aria-label={t.items.buyNow}
                        >
                          <ShoppingCart className="size-4" />
                        </span>
                      </div>
                    </Link>
                  </motion.div>
                );
              })}
            </div>
          </motion.div>
        )}
      </div>
    </MarketingSection>
  );
}
