"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { motion } from "framer-motion";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { BannersCarousel } from "@/components/home/BannersCarousel";
import { ProductGrid } from "@/components/product/ProductGrid";
import { TraderSpotlight } from "@/components/traders/TraderSpotlight";
import { formatCurrency } from "@/lib/utils";
import { apiClient } from "@/lib/api/client";
import {
  Plus,
  ArrowRight,
  Star,
  TrendingUp,
  Users,
  Package,
} from "lucide-react";
import type { Item, TraderProfile, Category } from "@/lib/types";

interface HomeContentProps {
  banners: Array<{
    id: string;
    title: string;
    description?: string;
    image: string;
    link?: string;
  }>;
  featuredItems: Item[];
  featuredTraders: TraderProfile[];
}

const stats = [
  { value: "250+", label: "Certified suppliers", icon: Users },
  { value: "12k+", label: "Skus available", icon: Package },
  { value: "24h", label: "Fulfillment SLA", icon: TrendingUp },
];

export function HomeContent({
  banners,
  featuredItems,
  featuredTraders,
}: HomeContentProps) {
  const [categories, setCategories] = useState<Category[]>([]);
  const [loadingCategories, setLoadingCategories] = useState(true);

  useEffect(() => {
    async function fetchCategories() {
      try {
        const data = await apiClient.getCategories();
        setCategories(data);
      } catch (error) {
        console.error("Failed to fetch categories:", error);
      } finally {
        setLoadingCategories(false);
      }
    }
    fetchCategories();
  }, []);

  return (
    <div className="space-y-8">
      {/* Compact Banner Section */}
      <section className="relative">
        <div className="rounded-2xl overflow-hidden border border-border/70 shadow-lg">
          <BannersCarousel banners={banners} />
        </div>
      </section>

      {/* Quick Actions & Stats */}
      <section className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
        <Card className="bg-gradient-to-br from-blue-50 to-blue-100 dark:from-blue-950/50 dark:to-blue-900/50 border-blue-200 dark:border-blue-800">
          <CardContent className="p-4">
            <div className="flex items-center gap-3">
              <div className="rounded-lg bg-blue-500 p-2">
                <Plus className="h-5 w-5 text-white" />
              </div>
              <div>
                <p className="text-sm font-medium text-blue-900 dark:text-blue-100">
                  New Project
                </p>
                <p className="text-xs text-blue-700 dark:text-blue-300">
                  Start sourcing
                </p>
              </div>
            </div>
            <Button
              size="sm"
              className="mt-3 w-full bg-blue-600 hover:bg-blue-700"
              asChild
            >
              <Link href="/projects/new">Create Project</Link>
            </Button>
          </CardContent>
        </Card>

        {stats.map((stat) => {
          const Icon = stat.icon;
          return (
            <Card key={stat.label} className="border-border/70">
              <CardContent className="p-4">
                <div className="flex items-center gap-3">
                  <div className="rounded-lg bg-primary/10 p-2">
                    <Icon className="h-5 w-5 text-primary" />
                  </div>
                  <div>
                    <p className="text-xl font-bold">{stat.value}</p>
                    <p className="text-xs text-muted-foreground">
                      {stat.label}
                    </p>
                  </div>
                </div>
              </CardContent>
            </Card>
          );
        })}
      </section>

      {/* Categories Section */}
      <section>
        <div className="flex items-center justify-between mb-6">
          <div>
            <p className="text-sm uppercase tracking-[0.3em] text-primary">
              Browse by Category
            </p>
            <h2 className="text-2xl font-semibold">Find what you need</h2>
          </div>
          <Button variant="ghost" asChild>
            <Link href="/categories">View all →</Link>
          </Button>
        </div>
        {loadingCategories ? (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {[1, 2, 3, 4, 5, 6].map((i) => (
              <Card key={i} className="border-border/70">
                <CardContent className="p-6">
                  <div className="flex items-center gap-4">
                    <div className="h-16 w-16 bg-muted animate-pulse rounded-lg" />
                    <div className="flex-1 space-y-2">
                      <div className="h-4 bg-muted animate-pulse rounded w-3/4" />
                      <div className="h-3 bg-muted animate-pulse rounded w-1/2" />
                    </div>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {categories.slice(0, 6).map((category) => (
              <Link key={category.id} href={`/items?category=${category.id}`}>
                <Card className="hover:shadow-md transition-all duration-200 hover:-translate-y-1 border-border/70 overflow-hidden group">
                  <CardContent className="p-6">
                    <div className="flex items-center gap-4">
                      <div className="h-16 w-16 rounded-lg overflow-hidden bg-muted flex-shrink-0">
                        {category.image ? (
                          <img
                            src={category.image}
                            alt={category.name}
                            className="h-full w-full object-cover group-hover:scale-110 transition-transform duration-200"
                          />
                        ) : (
                          <div className="h-full w-full bg-gradient-to-br from-primary/20 to-primary/10 flex items-center justify-center text-2xl">
                            📦
                          </div>
                        )}
                      </div>
                      <div className="flex-1 min-w-0">
                        <h3 className="font-semibold truncate">
                          {category.name}
                        </h3>
                        <p className="text-sm text-muted-foreground">
                          {category._count?.items || 0} items
                        </p>
                      </div>
                      <ArrowRight className="h-5 w-5 text-muted-foreground group-hover:translate-x-1 transition-transform" />
                    </div>
                  </CardContent>
                </Card>
              </Link>
            ))}
          </div>
        )}
      </section>

      {/* Top Requested Items */}
      <section>
        <div className="flex items-center justify-between mb-6">
          <div>
            <p className="text-sm uppercase tracking-[0.3em] text-primary flex items-center gap-2">
              <TrendingUp className="h-4 w-4" />
              Trending
            </p>
            <h2 className="text-2xl font-semibold">Most Requested Items</h2>
            <p className="text-sm text-muted-foreground">
              Popular choices among our customers
            </p>
          </div>
          <Button variant="ghost" asChild>
            <Link href="/items">View all →</Link>
          </Button>
        </div>
        <ProductGrid items={featuredItems} />
      </section>

      {/* Trusted Suppliers */}
      <section>
        <div className="flex items-center justify-between mb-6">
          <div>
            <p className="text-sm uppercase tracking-[0.3em] text-primary flex items-center gap-2">
              <Star className="h-4 w-4" />
              Verified
            </p>
            <h2 className="text-2xl font-semibold">Trusted Suppliers</h2>
            <p className="text-sm text-muted-foreground">
              Certified partners you can rely on
            </p>
          </div>
          <Button variant="ghost" asChild>
            <Link href="/traders">View all →</Link>
          </Button>
        </div>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {featuredTraders.slice(0, 4).map((trader) => (
            <Card
              key={trader.id}
              className="hover:shadow-md transition-all duration-200 hover:-translate-y-1 border-border/70"
            >
              <CardContent className="p-6">
                <div className="flex items-center gap-4">
                  <div className="w-12 h-12 rounded-xl bg-gradient-to-br from-primary/20 to-primary/10 flex items-center justify-center">
                    <span className="text-lg font-bold text-primary">
                      {trader.companyName.charAt(0)}
                    </span>
                  </div>
                  <div className="flex-1">
                    <h3 className="font-semibold text-sm">
                      {trader.companyName}
                    </h3>
                    <p className="text-xs text-muted-foreground line-clamp-2">
                      {trader.description || "Specialized supplier"}
                    </p>
                    <div className="flex items-center gap-1 mt-1">
                      <Star className="h-3 w-3 fill-yellow-400 text-yellow-400" />
                      <span className="text-xs text-muted-foreground">4.8</span>
                    </div>
                  </div>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      </section>

      {/* CTA Section */}
      <section className="rounded-2xl bg-gradient-to-r from-primary/10 via-primary/5 to-primary/10 p-8 text-center">
        <h2 className="text-2xl font-semibold mb-2">
          Ready to start your project?
        </h2>
        <p className="text-muted-foreground mb-6 max-w-md mx-auto">
          Get competitive quotes from verified suppliers and secure your
          elevator parts with confidence.
        </p>
        <div className="flex gap-4 justify-center flex-wrap">
          <Button size="lg" asChild>
            <Link href="/projects/new">Start New Project</Link>
          </Button>
          <Button size="lg" variant="outline" asChild>
            <Link href="/items">Browse Catalog</Link>
          </Button>
        </div>
      </section>
    </div>
  );
}
