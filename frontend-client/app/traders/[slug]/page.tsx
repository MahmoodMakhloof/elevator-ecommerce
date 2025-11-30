import { notFound } from "next/navigation";
import Image from "next/image";
import Link from "next/link";
import { fetchFromApi } from "@/lib/api/server";
import type { Item, TraderProfile } from "@/lib/types";
import { ProductGrid } from "@/components/product/ProductGrid";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";

interface TraderWithProducts extends TraderProfile {
  products: Item[];
  supplierListings?: any[];
  phone?: string;
  isVerified?: boolean;
  companySlug?: string;
}

interface PageProps {
  params: Promise<{ slug: string }>;
}

async function getTrader(slug: string) {
  try {
    const trader = await fetchFromApi<TraderWithProducts>(
      `/traders/slug/${slug}`
    );
    return trader;
  } catch (error) {
    console.error("Error fetching trader:", error);
    return null;
  }
}

export default async function TraderProfilePage({ params }: PageProps) {
  const { slug } = await params;
  const trader = await getTrader(slug);
  if (!trader) {
    notFound();
  }

  return (
    <div className="space-y-12">
      <section className="flex flex-col gap-6 rounded-2xl border border-gray-700/50 bg-gradient-to-br from-gray-900 via-gray-800 to-gray-900 p-8 lg:flex-row lg:items-center">
        <div className="relative h-28 w-28 overflow-hidden rounded-2xl border-2 border-gray-700/50 bg-gray-800/50">
          <img
            src={trader.logo || "/placeholder-company.svg"}
            alt={trader.companyName}
            className="h-full w-full object-cover"
          />
        </div>
        <div className="flex-1 space-y-3">
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="text-3xl font-bold text-white">
              {trader.companyName}
            </h1>
            {trader.isVerified && (
              <Badge
                variant="success"
                className="gap-1 bg-primary/20 text-primary border-primary/30"
              >
                Verified supplier
              </Badge>
            )}
          </div>
          <p className="max-w-3xl text-sm text-gray-300">
            {trader.description || "Specialized elevator components supplier."}
          </p>
          <div className="flex flex-wrap gap-4 text-sm text-gray-400">
            {trader.city && <span>{trader.city}</span>}
            {trader.phone && (
              <span>
                <strong className="text-gray-300">Phone:</strong> {trader.phone}
              </span>
            )}
          </div>
        </div>
        <Button
          variant="outline"
          asChild
          className="border-gray-700/50 bg-gray-800/50 text-white hover:bg-gray-700/50 hover:text-white"
        >
          <Link href={`/items?supplier=${trader.id}`}>View catalog</Link>
        </Button>
      </section>

      <section>
        <div className="flex items-center justify-between">
          <div>
            <p className="text-xs uppercase tracking-[0.3em] text-primary">
              Catalog
            </p>
            <h2 className="text-2xl font-semibold">Items</h2>
          </div>
        </div>
        <ProductGrid
          items={
            trader.supplierListings
              ?.map((sl: any) => sl.item)
              .filter(Boolean) || []
          }
        />
      </section>
    </div>
  );
}
