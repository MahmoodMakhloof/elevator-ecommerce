"use client";

import { useEffect, useState } from "react";
import { apiClient } from "@/lib/api/client";
import type { TraderProfile, Category, Item } from "@/lib/types";
import { TraderCard } from "@/components/traders/TraderCard";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectTrigger,
  SelectValue,
  SelectContent,
  SelectItem
} from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";

type TraderWithProducts = TraderProfile & { supplierListings?: any[] };

export default function TradersPage() {
  const [traders, setTraders] = useState<TraderWithProducts[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [search, setSearch] = useState("");
  const [categoryId, setCategoryId] = useState("all");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const load = async () => {
      setLoading(true);
      try {
        const [tradersRes, categoriesRes] = await Promise.all([
          apiClient.getTraders(),
          apiClient.getCategories()
        ]);
        setTraders(tradersRes.data ?? tradersRes);
        setCategories(categoriesRes);
      } finally {
        setLoading(false);
      }
    };
    load();
  }, []);

  const filtered = traders.filter((trader) => {
    const matchesSearch =
      trader.companyName.toLowerCase().includes(search.toLowerCase()) ||
      trader.description?.toLowerCase().includes(search.toLowerCase());

    const matchesCategory =
      categoryId === "all" ||
      trader.supplierListings?.some((sl: any) => sl.item?.category?.id === categoryId);

    return matchesSearch && matchesCategory;
  });

  return (
    <div className="space-y-8">
      <header className="space-y-2">
        <p className="text-xs uppercase tracking-[0.3em] text-primary">Suppliers</p>
        <h1 className="text-3xl font-semibold">Trusted traders network</h1>
        <p className="text-sm text-muted-foreground">
          Source directly from verified suppliers across Egypt and the region.
        </p>
      </header>

      <section className="grid gap-4 md:grid-cols-[2fr,1fr]">
        <Input
          placeholder="Search supplier or capability…"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />

        <Select value={categoryId} onValueChange={setCategoryId}>
          <SelectTrigger>
            <SelectValue placeholder="Category" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All categories</SelectItem>
            {categories.map((category) => (
              <SelectItem key={category.id} value={category.id}>
                {category.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </section>

      {loading ? (
        <div className="grid gap-4 md:grid-cols-2">
          {Array.from({ length: 4 }).map((_, idx) => (
            <Skeleton key={idx} className="h-40 rounded-2xl" />
          ))}
        </div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {filtered.map((trader) => (
            <TraderCard key={trader.id} trader={trader} />
          ))}
          {filtered.length === 0 && (
            <div className="rounded-3xl border border-dashed border-border/70 p-10 text-center text-muted-foreground">
              No suppliers match your filters.
            </div>
          )}
        </div>
      )}
    </div>
  );
}

