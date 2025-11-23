"use client";

import Image from "next/image";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { TraderProfile } from "@/lib/types";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";

type DisplayTrader = TraderProfile & {
  logo?: string | null;
  isVerified?: boolean;
  companySlug?: string;
};

interface TraderSpotlightProps {
  traders: DisplayTrader[];
}

export function TraderSpotlight({ traders }: TraderSpotlightProps) {
  return (
    <Card className="h-full border border-border/70 bg-gradient-to-br from-primary/5 to-primary/10 p-6">
      <div className="flex items-center justify-between">
        <div>
          <p className="text-xs uppercase tracking-[0.3em] text-primary">
            Supplier focus
          </p>
          <h3 className="text-xl font-semibold">Trusted partners</h3>
        </div>
        <Button variant="ghost" size="sm" asChild>
          <Link href="/traders">
            View all
            <ArrowRight className="ml-1 h-4 w-4" />
          </Link>
        </Button>
      </div>
      <div className="mt-6 space-y-4">
        {traders.slice(0, 4).map((trader) => (
          <Link
            key={trader.id}
            href={`/traders/${trader.slug || trader.companySlug}`}
            className="flex items-center gap-3 rounded-2xl border border-border/50 bg-white/70 p-3 transition hover:border-primary"
          >
            <div className="relative h-12 w-12 overflow-hidden rounded-xl">
              <Image
                src={trader.logo || "/placeholder-company.svg"}
                alt={trader.companyName}
                fill
                className="object-cover"
              />
            </div>
            <div className="flex-1">
              <p className="text-sm font-semibold">{trader.companyName}</p>
              <p className="text-xs text-muted-foreground line-clamp-1">
                {trader.description || "Specialized supplier"}
              </p>
            </div>
          </Link>
        ))}
        {traders.length === 0 && (
          <p className="text-sm text-muted-foreground">No traders available.</p>
        )}
      </div>
    </Card>
  );
}

