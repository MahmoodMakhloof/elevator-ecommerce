"use client";

import { useState, useEffect, useCallback } from "react";
import Link from "next/link";
import { apiClient } from "@/lib/api/client";
import { CabinManufacturerRow } from "@/lib/types/cabin-manufacturer";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Loader2,
  Search,
  Factory,
  Plus,
  Eye,
  EyeOff,
  Power,
  X,
} from "lucide-react";
import { toast } from "react-hot-toast";

export default function CabinManufacturersPage() {
  const [rows, setRows] = useState<CabinManufacturerRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [togglingId, setTogglingId] = useState<string | null>(null);

  const load = useCallback(async (term: string) => {
    setLoading(true);
    try {
      const data = await apiClient.getCabinManufacturers(term.trim() || undefined);
      setRows(data || []);
    } catch (error: any) {
      toast.error(
        error?.response?.data?.message || "Failed to load cabin factories"
      );
    } finally {
      setLoading(false);
    }
  }, []);

  // Debounced so typing in the search box doesn't fire a request per keystroke.
  useEffect(() => {
    const timer = setTimeout(() => load(search), 300);
    return () => clearTimeout(timer);
  }, [search, load]);

  const toggleActive = async (row: CabinManufacturerRow) => {
    setTogglingId(row.id);
    try {
      await apiClient.updateCabinManufacturer(row.id, { isActive: !row.isActive });
      toast.success(row.isActive ? "Factory deactivated" : "Factory activated");
      await load(search);
    } catch (error: any) {
      toast.error(
        error?.response?.data?.message || "Failed to update the factory"
      );
    } finally {
      setTogglingId(null);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-3xl font-bold">Cabin Factories</h1>
          <p className="text-muted-foreground mt-1">
            Cabin manufacturers customers can design a cabin with
          </p>
        </div>
        <Button asChild>
          <Link href="/dashboard/cabin-manufacturers/new">
            <Plus className="h-4 w-4 mr-2" />
            New Factory
          </Link>
        </Button>
      </div>

      <div className="relative max-w-md">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
        <Input
          placeholder="Search by company or email"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="pl-9 pr-9"
        />
        {search && (
          <button
            type="button"
            onClick={() => setSearch("")}
            className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
            aria-label="Clear search"
          >
            <X className="h-4 w-4" />
          </button>
        )}
      </div>

      {loading ? (
        <div className="flex items-center justify-center min-h-[300px]">
          <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
        </div>
      ) : rows.length === 0 ? (
        <Card>
          <CardContent className="flex flex-col items-center gap-3 py-16 text-center">
            <Factory className="h-10 w-10 text-muted-foreground" />
            <p className="text-muted-foreground">
              {search
                ? "No cabin factory matches this search."
                : "No cabin factories yet."}
            </p>
            {!search && (
              <Button asChild>
                <Link href="/dashboard/cabin-manufacturers/new">
                  <Plus className="h-4 w-4 mr-2" />
                  Add the first factory
                </Link>
              </Button>
            )}
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-3">
          {rows.map((row) => (
            <Card key={row.id}>
              <CardContent className="flex flex-wrap items-start justify-between gap-4 py-5">
                <div className="min-w-[240px] space-y-2">
                  <Link
                    href={`/dashboard/cabin-manufacturers/${row.id}`}
                    className="text-lg font-semibold hover:underline"
                  >
                    {row.companyName}
                  </Link>
                  <p className="text-sm text-muted-foreground">
                    {row.user?.email}
                    {row.city ? ` · ${row.city}` : ""}
                    {row.governorate ? `, ${row.governorate}` : ""}
                  </p>

                  <div className="flex flex-wrap items-center gap-2">
                    <Badge variant={row.isActive ? "default" : "secondary"}>
                      {row.isActive ? "Active" : "Inactive"}
                    </Badge>
                    {row.isVerified && (
                      <Badge variant="outline" className="bg-green-50 text-green-700 border-green-300">
                        Verified
                      </Badge>
                    )}
                    {row.hasPricing && (
                      <Badge variant="outline" className="bg-blue-50 text-blue-700 border-blue-300">
                        Pricing set
                      </Badge>
                    )}
                    {row.publiclyVisible ? (
                      <Badge variant="outline" className="bg-green-50 text-green-700 border-green-300">
                        <Eye className="h-3 w-3 mr-1" />
                        Visible to customers
                      </Badge>
                    ) : (
                      <Badge variant="outline" className="bg-amber-50 text-amber-700 border-amber-300">
                        <EyeOff className="h-3 w-3 mr-1" />
                        Hidden
                      </Badge>
                    )}
                  </div>

                  {!row.publiclyVisible && row.visibilityBlockers.length > 0 && (
                    <p className="text-xs text-muted-foreground">
                      Hidden because: {row.visibilityBlockers.join(", ")}
                    </p>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-6 text-sm text-muted-foreground">
                  <span>{row.counts.materials} materials</span>
                  <span>{row.counts.floorOptions} floors</span>
                  <span>{row.counts.doorStyles} door styles</span>
                  <span>{row.counts.orders} orders</span>
                </div>

                <div className="flex items-center gap-2">
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => toggleActive(row)}
                    disabled={togglingId === row.id}
                  >
                    {togglingId === row.id ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <>
                        <Power className="h-4 w-4 mr-2" />
                        {row.isActive ? "Deactivate" : "Activate"}
                      </>
                    )}
                  </Button>
                  <Button variant="outline" size="sm" asChild>
                    <Link href={`/dashboard/cabin-manufacturers/${row.id}`}>
                      Manage
                    </Link>
                  </Button>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
