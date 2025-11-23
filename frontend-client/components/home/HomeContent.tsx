"use client";

import Link from "next/link";
import { motion } from "framer-motion";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { BannersCarousel } from "@/components/home/BannersCarousel";
import { ProductGrid } from "@/components/product/ProductGrid";
import { TraderSpotlight } from "@/components/traders/TraderSpotlight";
import { formatCurrency } from "@/lib/utils";
import type { Product, TraderProfile } from "@/lib/types";

interface HomeContentProps {
  banners: Array<{
    id: string;
    title: string;
    description?: string;
    image: string;
    link?: string;
  }>;
  featuredProducts: Product[];
  featuredTraders: TraderProfile[];
}

const stats = [
  { value: "250+", label: "Certified suppliers" },
  { value: "12k+", label: "Skus available" },
  { value: "24h", label: "Fulfillment SLA" }
];

export function HomeContent({
  banners,
  featuredProducts,
  featuredTraders
}: HomeContentProps) {
  return (
    <div className="space-y-16">
      <section className="grid gap-10 lg:grid-cols-[2fr,1fr]">
        <BannersCarousel banners={banners} />
        <Card className="glass-panel flex flex-col justify-between border-none bg-gradient-to-br from-primary/10 to-primary/5">
          <CardContent className="space-y-3 p-6">
            <Badge variant="default" className="w-fit bg-primary text-white">
              New
            </Badge>
            <h3 className="text-2xl font-semibold">
              Smart sourcing for elevator projects
            </h3>
            <p className="text-sm text-muted-foreground">
              Compare suppliers, check availability, lock shipping dates, and secure
              your order with a 30% deposit.
            </p>
            <div className="flex flex-wrap gap-4 pt-4">
              {stats.map((stat) => (
                <div key={stat.label}>
                  <p className="text-xl font-bold">{stat.value}</p>
                  <p className="text-xs uppercase tracking-wide text-muted-foreground">
                    {stat.label}
                  </p>
                </div>
              ))}
            </div>
            <div className="flex gap-2 pt-4">
              <Button asChild>
                <Link href="/products">Browse catalog</Link>
              </Button>
              <Button variant="outline" asChild>
                <Link href="/traders">Meet suppliers</Link>
              </Button>
            </div>
          </CardContent>
        </Card>
      </section>

      <section className="grid gap-6 lg:grid-cols-[1fr,320px]">
        <div>
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm uppercase tracking-[0.3em] text-primary">
                Featured
              </p>
              <h3 className="text-2xl font-semibold">Top performing products</h3>
            </div>
            <Button variant="ghost" asChild>
              <Link href="/products">View all →</Link>
            </Button>
          </div>
          <ProductGrid products={featuredProducts} />
        </div>
        <TraderSpotlight traders={featuredTraders} />
      </section>
    </div>
  );
}

