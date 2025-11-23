"use client";

import Link from "next/link";
import Image from "next/image";
import { ShieldCheck, MapPin } from "lucide-react";
import { TraderProfile } from "@/lib/types";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";

type DisplayTrader = TraderProfile & {
  logo?: string | null;
  isVerified?: boolean;
  companySlug?: string;
};

interface TraderCardProps {
  trader: DisplayTrader;
}

export function TraderCard({ trader }: TraderCardProps) {
  return (
    <Card className="border border-border/60 transition hover:-translate-y-1 hover:shadow-xl">
      <CardContent className="flex gap-4 p-5">
        <div className="relative h-16 w-16 overflow-hidden rounded-2xl bg-muted">
          <Image
            src={trader.logo || "/placeholder-company.svg"}
            alt={trader.companyName}
            fill
            className="object-cover"
          />
        </div>
        <div className="flex-1">
          <div className="flex items-center gap-2">
            <Link
              href={`/traders/${trader.slug || trader.companySlug}`}
              className="text-lg font-semibold"
            >
              {trader.companyName}
            </Link>
            {trader.isVerified && (
              <Badge variant="success" className="gap-1">
                <ShieldCheck className="h-3 w-3" /> Verified
              </Badge>
            )}
          </div>
          <p className="line-clamp-2 text-sm text-muted-foreground">
            {trader.description || "Specialized elevator supplier"}
          </p>
          {trader.city && (
            <p className="mt-2 flex items-center gap-1 text-xs text-muted-foreground">
              <MapPin className="h-3 w-3" />
              {trader.city}, {trader.governorate}
            </p>
          )}
        </div>
      </CardContent>
    </Card>
  );
}

