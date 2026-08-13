"use client";

import { useState, useEffect, useMemo } from "react";
import Link from "next/link";
import { TraderProfile } from "@/lib/types";
import { apiClient } from "@/lib/api/client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Loader2, Search, Users, X, CheckCircle2, XCircle, Plus, FileText } from "lucide-react";
import { toast } from "react-hot-toast";
import Image from "next/image";

function reliabilityBadgeClass(score: number): string {
  if (score >= 80) return "bg-green-50 text-green-700 border-green-300";
  if (score >= 50) return "bg-amber-50 text-amber-700 border-amber-300";
  return "bg-red-50 text-red-700 border-red-300";
}

export default function TradersPage() {
  const [traders, setTraders] = useState<TraderProfile[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [verificationFilter, setVerificationFilter] = useState<string>("all");
  const [currentPage, setCurrentPage] = useState(1);
  const [itemsPerPage, setItemsPerPage] = useState(10);
  const [accruedCommissions, setAccruedCommissions] = useState<Record<string, { hasAccrued: boolean; count: number }>>({});
  const [generatingInvoice, setGeneratingInvoice] = useState<string | null>(null);

  useEffect(() => {
    loadTraders();
  }, []);

  useEffect(() => {
    // Load accrued commissions info for all traders
    const loadAccruedCommissions = async () => {
      const accruedMap: Record<string, { hasAccrued: boolean; count: number }> = {};
      for (const trader of traders) {
        try {
          const data = await apiClient.checkTraderHasAccruedCommissions(trader.id);
          accruedMap[trader.id] = data;
        } catch (error) {
          // Ignore errors, just set to false
          accruedMap[trader.id] = { hasAccrued: false, count: 0 };
        }
      }
      setAccruedCommissions(accruedMap);
    };

    if (traders.length > 0) {
      loadAccruedCommissions();
    }
  }, [traders]);

  const loadTraders = async () => {
    setLoading(true);
    try {
      const data = await apiClient.getTraders();
      setTraders(data || []);
    } catch (error) {
      console.error("Error loading traders:", error);
      toast.error("Failed to load traders");
    } finally {
      setLoading(false);
    }
  };

  const filteredTraders = useMemo(() => {
    let filtered = [...traders];

    // Search filter
    if (search) {
      const searchLower = search.toLowerCase();
      filtered = filtered.filter(
        (t) =>
          t.companyName.toLowerCase().includes(searchLower) ||
          t.user?.name.toLowerCase().includes(searchLower) ||
          t.user?.email.toLowerCase().includes(searchLower)
      );
    }

    // Status filter
    if (statusFilter === "active") {
      filtered = filtered.filter((t) => t.isActive !== false);
    } else if (statusFilter === "inactive") {
      filtered = filtered.filter((t) => t.isActive === false);
    }

    // Verification filter. Unverified suppliers are invisible to customers —
    // the pricing engine drops their listings — but the list only badges the
    // verified ones, so without this there is no way to find who is waiting.
    if (verificationFilter === "verified") {
      filtered = filtered.filter((t) => t.isVerified === true);
    } else if (verificationFilter === "unverified") {
      filtered = filtered.filter((t) => t.isVerified !== true);
    }

    return filtered;
  }, [traders, search, statusFilter, verificationFilter]);

  const unverifiedCount = useMemo(
    () => traders.filter((t) => t.isVerified !== true).length,
    [traders]
  );

  // Pagination
  const totalPages = Math.ceil(filteredTraders.length / itemsPerPage);
  const startIndex = (currentPage - 1) * itemsPerPage;
  const endIndex = startIndex + itemsPerPage;
  const paginatedTraders = filteredTraders.slice(startIndex, endIndex);

  useEffect(() => {
    setCurrentPage(1);
  }, [search, statusFilter, verificationFilter]);

  const handleToggleStatus = async (traderId: string, currentStatus: boolean) => {
    try {
      // Note: This endpoint might need to be added to backend
      await apiClient.updateTrader(traderId, { isActive: !currentStatus });
      toast.success(`Trader ${!currentStatus ? "activated" : "deactivated"} successfully`);
      loadTraders();
    } catch (error: any) {
      const message = error.response?.data?.message || error.message || "Failed to update trader";
      toast.error(message);
    }
  };

  const handleGenerateInvoice = async (traderId: string) => {
    if (!accruedCommissions[traderId]?.hasAccrued) {
      toast.error("لا توجد مستحقات متاحة لإصدار فاتورة");
      return;
    }

    setGeneratingInvoice(traderId);
    try {
      const invoice = await apiClient.generateCommissionInvoiceForTrader(traderId);
      toast.success(`تم إصدار الفاتورة ${invoice.invoiceNumber} بنجاح`);
      // Reload accrued commissions info
      const data = await apiClient.checkTraderHasAccruedCommissions(traderId);
      setAccruedCommissions((prev) => ({ ...prev, [traderId]: data }));
    } catch (error: any) {
      const message = error.response?.data?.message || error.message || "فشل إصدار الفاتورة";
      toast.error(message);
    } finally {
      setGeneratingInvoice(null);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center py-12">
        <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl md:text-4xl font-bold tracking-tight bg-gradient-to-r from-foreground to-foreground/70 bg-clip-text text-transparent">
            Traders Management
          </h1>
          <p className="text-muted-foreground text-base md:text-lg mt-2">
            Manage all traders on the platform
          </p>
        </div>
        <Button asChild>
          <Link href="/dashboard/traders/new">
            <Plus className="mr-2 h-4 w-4" />
            Create Trader
          </Link>
        </Button>
      </div>

      {/* Filters */}
      <Card className="border-2 shadow-lg">
        <CardHeader className="pb-4">
          <CardTitle className="text-lg">Filters</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="flex flex-col sm:flex-row items-start sm:items-center gap-4">
            <div className="flex-1 space-y-2">
              <div className="relative">
                <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                <Input
                  placeholder="Search traders..."
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  className="pl-9"
                />
              </div>
            </div>
            <div className="flex items-center gap-2">
              <label
                className="text-sm text-muted-foreground"
                htmlFor="verification-filter"
              >
                Verification:
              </label>
              <select
                id="verification-filter"
                value={verificationFilter}
                onChange={(e) => setVerificationFilter(e.target.value)}
                className="rounded-md border border-input bg-background px-3 py-1 text-sm"
              >
                <option value="all">All</option>
                <option value="verified">Verified</option>
                <option value="unverified">
                  Unverified{unverifiedCount > 0 ? ` (${unverifiedCount})` : ""}
                </option>
              </select>
            </div>
            <div className="flex items-center gap-2">
              <label className="text-sm text-muted-foreground">Items per page:</label>
              <select
                value={itemsPerPage}
                onChange={(e) => {
                  setItemsPerPage(Number(e.target.value));
                  setCurrentPage(1);
                }}
                className="rounded-md border border-input bg-background px-3 py-1 text-sm"
              >
                <option value="10">10</option>
                <option value="20">20</option>
                <option value="50">50</option>
              </select>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Results Count */}
      <div className="text-sm text-muted-foreground">
        Showing {startIndex + 1}-{Math.min(endIndex, filteredTraders.length)} of{" "}
        {filteredTraders.length} traders
      </div>

      {filteredTraders.length === 0 ? (
        <Card className="border-2 shadow-lg">
          <CardContent className="flex flex-col items-center justify-center py-16">
            <Users className="h-16 w-16 text-muted-foreground/50 mb-4" />
            <p className="text-lg text-muted-foreground">No traders found</p>
          </CardContent>
        </Card>
      ) : (
        <>
          <div className="grid gap-4">
            {paginatedTraders.map((trader) => {
              const logoUrl = trader.logo || null;
              return (
                <Card key={trader.id} className="border-2 hover:shadow-lg transition-all duration-300">
                  <CardContent className="p-6">
                    <div className="flex gap-4">
                      {logoUrl && (
                        <div className="relative h-16 w-16 rounded-lg overflow-hidden border-2 border-primary/20 flex-shrink-0 bg-muted">
                          {logoUrl.startsWith("http") || logoUrl.startsWith("/") ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img
                              src={logoUrl}
                              alt={trader.companyName}
                              className="w-full h-full object-cover"
                            />
                          ) : (
                            <Image
                              src={logoUrl}
                              alt={trader.companyName}
                              fill
                              className="object-cover"
                              unoptimized
                            />
                          )}
                        </div>
                      )}
                      <div className="flex-1">
                        <div className="flex items-start justify-between">
                          <div>
                            <h3 className="font-semibold text-lg">{trader.companyName}</h3>
                            <p className="text-sm text-muted-foreground">
                              {trader.user?.name} • {trader.user?.email}
                            </p>
                            {trader.city && trader.governorate && (
                              <p className="text-sm text-muted-foreground">
                                {trader.city}, {trader.governorate}
                              </p>
                            )}
                            <div className="mt-2 flex items-center gap-2 flex-wrap">
                              <Badge variant={trader.isActive !== false ? "default" : "secondary"}>
                                {trader.isActive !== false ? "Active" : "Inactive"}
                              </Badge>
                              {((trader as any).isCabinManufacturer ||
                                (trader as any).user?.role === "CABIN_MANUFACTURER") && (
                                <Badge variant="outline" className="bg-blue-50">
                                  Cabin Manufacturer
                                </Badge>
                              )}
                              {trader.isVerified ? (
                                <Badge variant="outline" className="bg-green-50">
                                  Verified
                                </Badge>
                              ) : (
                                // Stated explicitly, not just omitted: an
                                // unverified supplier's listings never reach a
                                // customer, which is easy to miss as an absence.
                                <Badge
                                  variant="outline"
                                  className="bg-amber-50 text-amber-700 border-amber-300"
                                >
                                  Unverified
                                </Badge>
                              )}
                              {typeof trader.reliabilityScore === "number" && (
                                <Badge
                                  variant="outline"
                                  className={reliabilityBadgeClass(
                                    trader.reliabilityScore
                                  )}
                                >
                                  Reliability: {trader.reliabilityScore}
                                </Badge>
                              )}
                              {trader.creditBlocked && (
                                <Badge variant="destructive">
                                  محظور ائتمانياً / Credit blocked
                                </Badge>
                              )}
                              {typeof trader.commissionBalance === "number" && (
                                <Badge
                                  variant="outline"
                                  className={
                                    trader.commissionBalance > 0
                                      ? "bg-amber-50 text-amber-700 border-amber-300"
                                      : "text-muted-foreground"
                                  }
                                >
                                  Balance:{" "}
                                  {trader.commissionBalance.toLocaleString()}{" "}
                                  EGP
                                </Badge>
                              )}
                            </div>
                          </div>
                          <div className="flex gap-2">
                            {accruedCommissions[trader.id]?.hasAccrued && (
                              <Button
                                variant="default"
                                size="sm"
                                onClick={() => handleGenerateInvoice(trader.id)}
                                disabled={generatingInvoice === trader.id}
                              >
                                {generatingInvoice === trader.id ? (
                                  <>
                                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                                    جاري الإصدار...
                                  </>
                                ) : (
                                  <>
                                    <FileText className="mr-2 h-4 w-4" />
                                    إصدار فاتورة ({accruedCommissions[trader.id]?.count})
                                  </>
                                )}
                              </Button>
                            )}
                            <Button
                              variant="outline"
                              size="sm"
                              onClick={() => handleToggleStatus(trader.id, trader.isActive !== false)}
                            >
                              {trader.isActive !== false ? (
                                <>
                                  <XCircle className="mr-2 h-4 w-4" />
                                  Deactivate
                                </>
                              ) : (
                                <>
                                  <CheckCircle2 className="mr-2 h-4 w-4" />
                                  Activate
                                </>
                              )}
                            </Button>
                            <Button variant="outline" size="sm" asChild>
                              <Link href={`/dashboard/traders/${trader.id}`}>
                                View Details
                              </Link>
                            </Button>
                          </div>
                        </div>
                      </div>
                    </div>
                  </CardContent>
                </Card>
              );
            })}
          </div>

          {/* Pagination */}
          {totalPages > 1 && (
            <div className="flex items-center justify-center gap-2 mt-6">
              <Button
                variant="outline"
                size="sm"
                onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                disabled={currentPage === 1}
              >
                Previous
              </Button>
              <div className="flex items-center gap-1">
                {Array.from({ length: Math.min(5, totalPages) }, (_, i) => {
                  let pageNum;
                  if (totalPages <= 5) {
                    pageNum = i + 1;
                  } else if (currentPage <= 3) {
                    pageNum = i + 1;
                  } else if (currentPage >= totalPages - 2) {
                    pageNum = totalPages - 4 + i;
                  } else {
                    pageNum = currentPage - 2 + i;
                  }
                  return (
                    <Button
                      key={pageNum}
                      variant={currentPage === pageNum ? "default" : "outline"}
                      size="sm"
                      onClick={() => setCurrentPage(pageNum)}
                      className="min-w-[40px]"
                    >
                      {pageNum}
                    </Button>
                  );
                })}
              </div>
              <Button
                variant="outline"
                size="sm"
                onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                disabled={currentPage === totalPages}
              >
                Next
              </Button>
            </div>
          )}
        </>
      )}
    </div>
  );
}

