"use client";

import type { SupplierOffer } from "@/lib/types";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";

interface OfferListProps {
  offers: SupplierOffer[];
  onGenerateOffers?: () => Promise<void> | void;
  generating?: boolean;
}

export function OfferList({ offers, onGenerateOffers, generating }: OfferListProps) {
  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-lg font-semibold text-foreground">Supplier offers</h2>
          <p className="text-xs text-muted-foreground">
            Automatically generated from existing supplier product catalogs.
          </p>
        </div>
        {onGenerateOffers && (
          <Button
            size="sm"
            className="rounded-full"
            onClick={onGenerateOffers}
            disabled={generating}
          >
            {generating ? "Generating..." : "Generate offers"}
          </Button>
        )}
      </div>

      {offers.length === 0 ? (
        <Card className="border border-gray-800 bg-gray-950">
          <CardContent className="py-8 text-center text-sm text-gray-400">
            No offers yet. Click &quot;Generate offers&quot; to build supplier offers based on
            your BOM.
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-3">
          {offers.map((offer) => (
            <Card
              key={offer.id}
              className="border border-gray-800 bg-gradient-to-r from-gray-950 via-gray-900 to-slate-900"
            >
              <CardContent className="flex flex-col gap-2 p-4 text-xs text-gray-200 md:flex-row md:items-center md:justify-between">
                <div className="space-y-1">
                  <p className="text-[11px] uppercase text-gray-500">
                    Rank #{offer.rank}
                  </p>
                  <p className="text-sm font-semibold">
                    {offer.supplier?.companyName || "Supplier"}
                  </p>
                  <p className="text-[11px] text-gray-400">
                    Coverage:{" "}
                    <span className="font-semibold text-emerald-300">
                      {(offer.coverageRatio * 100).toFixed(0)}%
                    </span>{" "}
                    • Availability score:{" "}
                    <span className="font-semibold text-blue-300">
                      {offer.availabilityScore.toFixed(0)}
                    </span>
                  </p>
                </div>
                <div className="space-y-1 text-right md:text-left">
                  <p className="text-[11px] uppercase text-gray-500">
                    Total price
                  </p>
                  <p className="text-sm font-semibold text-primary">
                    {offer.totalPrice.toFixed(2)} {offer.currency}
                  </p>
                  <p className="text-[11px] text-gray-400">
                    Delivery estimate:{" "}
                    <span className="font-semibold">
                      {offer.deliveryEstimateDays} days
                    </span>
                  </p>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}


