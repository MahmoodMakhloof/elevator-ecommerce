"use client";

import { useEffect, useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { apiClient } from "@/lib/api/client";
import { useRouter } from "next/navigation";
import {
  ShieldAlert,
  RefreshCw,
  TrendingDown,
  UserX,
  Eye,
  AlertTriangle,
  Building2,
} from "lucide-react";

/**
 * Disintermediation / circumvention monitoring (docs/BREAK-THE-SYSTEM-CASES.md,
 * case 2). Surfaces two off-platform-deal patterns:
 *  - customers who took offers and never converted (BOM harvesting), and
 *  - suppliers with a high post-award cancellation rate (likely direct deals).
 */
interface AbandonedEntry {
  projectId: string;
  projectName: string;
  status: string;
  customer: { id: string; name: string; email: string; phone?: string };
  offersCount: number;
  bestOfferTotal: number | null;
  currency: string;
  offersGeneratedAt: string | null;
  daysSinceOffers: number | null;
}

interface RepeatCustomer {
  customer: { id: string; name: string; email: string; phone?: string };
  count: number;
}

interface SupplierStat {
  trader: { id: string; companyName?: string; isVerified?: boolean; rating?: number };
  awardedOrders: number;
  cancelledOrders: number;
  cancellationRate: number;
  flagged: boolean;
}

interface SignalsResponse {
  staleDays: number;
  abandonedAfterOffers: AbandonedEntry[];
  repeatCustomers: RepeatCustomer[];
  supplierCancellationStats: SupplierStat[];
  flaggedSuppliers: SupplierStat[];
}

export default function ProjectRiskSignalsPage() {
  const router = useRouter();
  const [data, setData] = useState<SignalsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [staleDays, setStaleDays] = useState(14);

  const load = async () => {
    try {
      setLoading(true);
      const response = await apiClient.get("/admin/projects/disintermediation-signals", {
        params: { staleDays },
      });
      setData(response);
    } catch (error) {
      console.error("Failed to load risk signals:", error);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [staleDays]);

  const fmt = (n: number | null, currency = "EGP") =>
    n == null ? "—" : `${n.toLocaleString()} ${currency}`;

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3">
          <div className="flex size-11 items-center justify-center rounded-xl bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-400">
            <ShieldAlert className="size-6" />
          </div>
          <div>
            <h1 className="text-2xl font-bold tracking-tight">Project Risk Signals</h1>
            <p className="text-sm text-muted-foreground">
              Possible off-platform deals: abandoned-after-offer projects and
              suppliers with high post-award cancellation rates.
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <select
            value={staleDays}
            onChange={(e) => setStaleDays(parseInt(e.target.value))}
            className="rounded-md border border-border bg-background px-3 py-2 text-sm"
          >
            <option value={7}>Abandoned &gt; 7 days</option>
            <option value={14}>Abandoned &gt; 14 days</option>
            <option value={30}>Abandoned &gt; 30 days</option>
          </select>
          <Button variant="outline" size="sm" onClick={load} disabled={loading}>
            <RefreshCw className={`size-4 ${loading ? "animate-spin" : ""}`} />
            Refresh
          </Button>
        </div>
      </div>

      {/* Summary tiles */}
      <div className="grid gap-4 sm:grid-cols-3">
        <Card>
          <CardContent className="flex items-center gap-4 p-5">
            <div className="flex size-11 items-center justify-center rounded-lg bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-400">
              <Eye className="size-5" />
            </div>
            <div>
              <p className="text-2xl font-bold tabular-nums">
                {data?.abandonedAfterOffers.length ?? 0}
              </p>
              <p className="text-xs text-muted-foreground">Abandoned after offers</p>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="flex items-center gap-4 p-5">
            <div className="flex size-11 items-center justify-center rounded-lg bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-400">
              <UserX className="size-5" />
            </div>
            <div>
              <p className="text-2xl font-bold tabular-nums">
                {data?.repeatCustomers.length ?? 0}
              </p>
              <p className="text-xs text-muted-foreground">Repeat abandoners</p>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="flex items-center gap-4 p-5">
            <div className="flex size-11 items-center justify-center rounded-lg bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-400">
              <TrendingDown className="size-5" />
            </div>
            <div>
              <p className="text-2xl font-bold tabular-nums">
                {data?.flaggedSuppliers.length ?? 0}
              </p>
              <p className="text-xs text-muted-foreground">Flagged suppliers</p>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Repeat abandoners */}
      {data && data.repeatCustomers.length > 0 && (
        <Card className="border-red-200 dark:border-red-900/40">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <AlertTriangle className="size-4 text-red-600" />
              Customers abandoning repeatedly
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-2">
            {data.repeatCustomers.map((rc) => (
              <div
                key={rc.customer.id}
                className="flex items-center justify-between rounded-lg border border-border p-3 text-sm"
              >
                <div>
                  <p className="font-medium">{rc.customer.name}</p>
                  <p className="text-xs text-muted-foreground">
                    {rc.customer.email}
                    {rc.customer.phone ? ` • ${rc.customer.phone}` : ""}
                  </p>
                </div>
                <Badge variant="destructive">{rc.count} projects abandoned</Badge>
              </div>
            ))}
          </CardContent>
        </Card>
      )}

      {/* Abandoned after offers */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Projects abandoned after offers</CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          {loading ? (
            <div className="p-8 text-center text-sm text-muted-foreground">Loading…</div>
          ) : !data || data.abandonedAfterOffers.length === 0 ? (
            <div className="p-8 text-center text-sm text-muted-foreground">
              No abandoned-after-offer projects in this window.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="border-b border-border bg-muted/40 text-xs uppercase tracking-wide text-muted-foreground">
                  <tr>
                    <th className="px-4 py-3 text-start font-medium">Project</th>
                    <th className="px-4 py-3 text-start font-medium">Customer</th>
                    <th className="px-4 py-3 text-end font-medium">Offers</th>
                    <th className="px-4 py-3 text-end font-medium">Best offer</th>
                    <th className="px-4 py-3 text-end font-medium">Days idle</th>
                    <th className="px-4 py-3 text-end font-medium"></th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {data.abandonedAfterOffers.map((row) => (
                    <tr key={row.projectId} className="hover:bg-muted/30">
                      <td className="px-4 py-3">
                        <div className="font-medium">{row.projectName}</div>
                        <Badge variant="secondary" className="mt-1">
                          {row.status}
                        </Badge>
                      </td>
                      <td className="px-4 py-3">
                        <div>{row.customer.name}</div>
                        <div className="text-xs text-muted-foreground">
                          {row.customer.email}
                          {row.customer.phone ? ` • ${row.customer.phone}` : ""}
                        </div>
                      </td>
                      <td className="px-4 py-3 text-end tabular-nums">{row.offersCount}</td>
                      <td className="px-4 py-3 text-end tabular-nums">
                        {fmt(row.bestOfferTotal, row.currency)}
                      </td>
                      <td className="px-4 py-3 text-end tabular-nums">
                        {row.daysSinceOffers ?? "—"}
                      </td>
                      <td className="px-4 py-3 text-end">
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() =>
                            router.push(`/dashboard/projects/${row.projectId}`)
                          }
                        >
                          <Eye className="size-4" />
                        </Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Supplier cancellation rates */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Building2 className="size-4" />
            Supplier post-award cancellation rates
          </CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          {loading ? (
            <div className="p-8 text-center text-sm text-muted-foreground">Loading…</div>
          ) : !data || data.supplierCancellationStats.length === 0 ? (
            <div className="p-8 text-center text-sm text-muted-foreground">
              No awarded project orders yet.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="border-b border-border bg-muted/40 text-xs uppercase tracking-wide text-muted-foreground">
                  <tr>
                    <th className="px-4 py-3 text-start font-medium">Supplier</th>
                    <th className="px-4 py-3 text-end font-medium">Awarded</th>
                    <th className="px-4 py-3 text-end font-medium">Cancelled</th>
                    <th className="px-4 py-3 text-end font-medium">Rate</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {data.supplierCancellationStats.map((s) => (
                    <tr
                      key={s.trader.id}
                      className={s.flagged ? "bg-red-50 dark:bg-red-900/10" : "hover:bg-muted/30"}
                    >
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-2 font-medium">
                          {s.trader.companyName || s.trader.id}
                          {s.flagged && (
                            <Badge variant="destructive" className="gap-1">
                              <AlertTriangle className="size-3" />
                              Flagged
                            </Badge>
                          )}
                        </div>
                      </td>
                      <td className="px-4 py-3 text-end tabular-nums">{s.awardedOrders}</td>
                      <td className="px-4 py-3 text-end tabular-nums">{s.cancelledOrders}</td>
                      <td className="px-4 py-3 text-end tabular-nums font-semibold">
                        {(s.cancellationRate * 100).toFixed(0)}%
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
