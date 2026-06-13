"use client";

import { useCallback, useEffect, useState } from "react";
import toast from "react-hot-toast";
import {
  AlertTriangle,
  CheckCircle,
  Loader2,
  ShieldAlert,
  XCircle,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { apiClient } from "@/lib/api/client";

interface PriceHistoryEntry {
  id: string;
  source: string;
  oldPrice: number | null;
  newPrice: number;
  deviationPct: number | null;
  verdict: string;
  createdAt: string;
}

interface PendingListing {
  id: string;
  supplierPrice: number;
  stock: number;
  status: string;
  updatedAt: string;
  item?: {
    id: string;
    name: string;
    nameAr?: string | null;
    category?: { name: string };
  };
  supplier?: { id: string; companyName?: string | null };
  priceHistory?: PriceHistoryEntry[];
}

function fmtPct(pct: number | null | undefined) {
  if (pct === null || pct === undefined) return "—";
  return `${pct > 0 ? "+" : ""}${Math.round(pct)}%`;
}

export default function PendingPriceReviewPage() {
  const [listings, setListings] = useState<PendingListing[]>([]);
  const [loading, setLoading] = useState(true);
  const [actingId, setActingId] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const data = await apiClient.getPendingReviewListings();
      setListings(data || []);
    } catch (error: any) {
      toast.error(
        error?.response?.data?.message || "Failed to load pending reviews"
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const review = async (id: string, action: "APPROVE" | "REJECT") => {
    setActingId(id);
    try {
      await apiClient.reviewListing(id, action);
      toast.success(
        action === "APPROVE" ? "Listing approved & activated" : "Listing rejected"
      );
      setListings((prev) => prev.filter((l) => l.id !== id));
    } catch (error: any) {
      toast.error(error?.response?.data?.message || "Action failed");
    } finally {
      setActingId(null);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-[400px]">
        <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-3">
        <ShieldAlert className="h-7 w-7 text-amber-500" />
        <div>
          <h1 className="text-3xl font-bold">Price Reviews</h1>
          <p className="text-muted-foreground mt-1">
            Listings the deviation guard held because their price is far from the
            market. Approve to activate, or reject to deactivate.
          </p>
        </div>
      </div>

      {listings.length === 0 ? (
        <Card>
          <CardContent className="py-12 text-center">
            <CheckCircle className="h-12 w-12 mx-auto text-green-500 mb-4" />
            <h3 className="text-lg font-semibold mb-1">All clear</h3>
            <p className="text-muted-foreground">
              No listings are currently held for price review.
            </p>
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-4">
          {listings.map((listing) => {
            const latest = listing.priceHistory?.[0];
            return (
              <Card key={listing.id}>
                <CardContent className="p-6">
                  <div className="flex flex-wrap items-start justify-between gap-4">
                    <div className="flex-1 min-w-[240px]">
                      <div className="flex items-center gap-2 mb-1">
                        <h3 className="font-semibold text-lg">
                          {listing.item?.name ?? "Item"}
                        </h3>
                        <Badge
                          variant="outline"
                          className="border-amber-500 text-amber-600 dark:text-amber-400"
                        >
                          <AlertTriangle className="h-3 w-3 mr-1" />
                          {fmtPct(latest?.deviationPct)} vs market
                        </Badge>
                      </div>
                      <p className="text-sm text-muted-foreground">
                        {listing.supplier?.companyName ?? "Supplier"}
                        {listing.item?.category
                          ? ` · ${listing.item.category.name}`
                          : ""}
                      </p>

                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 text-sm mt-4">
                        <div>
                          <p className="text-muted-foreground">Submitted price</p>
                          <p className="font-semibold">
                            {listing.supplierPrice} EGP
                          </p>
                        </div>
                        <div>
                          <p className="text-muted-foreground">Previous price</p>
                          <p className="font-semibold">
                            {latest?.oldPrice != null
                              ? `${latest.oldPrice} EGP`
                              : "— (new)"}
                          </p>
                        </div>
                        <div>
                          <p className="text-muted-foreground">Deviation</p>
                          <p className="font-semibold text-amber-600 dark:text-amber-400">
                            {fmtPct(latest?.deviationPct)}
                          </p>
                        </div>
                        <div>
                          <p className="text-muted-foreground">Source</p>
                          <p className="font-semibold">
                            {latest?.source ?? "MANUAL"}
                          </p>
                        </div>
                      </div>
                    </div>

                    <div className="flex gap-2">
                      <Button
                        variant="default"
                        size="sm"
                        onClick={() => review(listing.id, "APPROVE")}
                        disabled={actingId === listing.id}
                      >
                        {actingId === listing.id ? (
                          <Loader2 className="h-4 w-4 animate-spin" />
                        ) : (
                          <>
                            <CheckCircle className="h-4 w-4 mr-2" />
                            Approve
                          </>
                        )}
                      </Button>
                      <Button
                        variant="destructive"
                        size="sm"
                        onClick={() => review(listing.id, "REJECT")}
                        disabled={actingId === listing.id}
                      >
                        <XCircle className="h-4 w-4 mr-2" />
                        Reject
                      </Button>
                    </div>
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
