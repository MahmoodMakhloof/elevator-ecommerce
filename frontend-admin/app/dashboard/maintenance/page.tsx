"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { isAxiosError } from "axios";
import { toast } from "react-hot-toast";
import { Loader2, Search, Wrench } from "lucide-react";
import { apiClient } from "@/lib/api/client";
import {
  MaintenanceSubscription,
  MaintenanceSubscriptionStatus,
  SUBSCRIPTION_STATUS_META,
  formatContractDate,
} from "@/lib/maintenance";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { formatCurrency } from "@/lib/utils";

type Tab = MaintenanceSubscriptionStatus | "ALL" | "NEEDS_ACTION";

const TABS: Array<{ value: Tab; label: string }> = [
  { value: "ALL", label: "الكل" },
  { value: "NEEDS_ACTION", label: "إيصالات للمراجعة" },
  { value: "ACTIVE", label: "ساري" },
  { value: "PAUSED", label: "متوقف مؤقتاً" },
  { value: "EXPIRED", label: "منتهي" },
  { value: "CANCELLED", label: "ملغي" },
];

const LIMIT = 20;

export default function MaintenanceContractsPage() {
  const [rows, setRows] = useState<MaintenanceSubscription[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<Tab>("ALL");
  const [searchInput, setSearchInput] = useState("");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);

  useEffect(() => {
    const timer = setTimeout(() => {
      setSearch(searchInput);
      setPage(1);
    }, 300);
    return () => clearTimeout(timer);
  }, [searchInput]);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const result = await apiClient.getMaintenanceContracts({
        status: tab === "ALL" || tab === "NEEDS_ACTION" ? undefined : tab,
        needsAction: tab === "NEEDS_ACTION" ? true : undefined,
        q: search || undefined,
        page,
        limit: LIMIT,
      });
      setRows(result.data || []);
      setTotal(result.total || 0);
    } catch (error) {
      const message = isAxiosError(error) ? (error.response?.data as { message?: string })?.message : null;
      toast.error(message || "تعذر تحميل عقود الصيانة");
    } finally {
      setLoading(false);
    }
  }, [tab, search, page]);

  useEffect(() => {
    void load();
  }, [load]);

  const totalPages = Math.max(1, Math.ceil(total / LIMIT));

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-bold">عقود الصيانة</h1>
        <p className="mt-1 text-muted-foreground">{total.toLocaleString("ar-EG")} عقد صيانة شهري</p>
      </div>

      <Tabs
        value={tab}
        onValueChange={(value) => {
          setTab(value as Tab);
          setPage(1);
        }}
      >
        <TabsList className="flex h-auto w-full flex-wrap justify-start gap-1">
          {TABS.map((t) => (
            <TabsTrigger key={t.value} value={t.value}>
              {t.label}
            </TabsTrigger>
          ))}
        </TabsList>
      </Tabs>

      <Card>
        <CardContent className="pt-6">
          <div className="relative">
            <Search className="absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              placeholder="ابحث بالمرجع أو الاسم أو رقم التليفون..."
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              className="ps-10"
            />
          </div>
        </CardContent>
      </Card>

      {loading ? (
        <div className="flex min-h-[300px] items-center justify-center">
          <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
        </div>
      ) : rows.length === 0 ? (
        <Card>
          <CardContent className="flex flex-col items-center justify-center py-16">
            <Wrench className="mb-4 h-12 w-12 text-muted-foreground/50" />
            <p className="text-lg text-muted-foreground">لا توجد عقود صيانة</p>
          </CardContent>
        </Card>
      ) : (
        <>
          <Card>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>المرجع</TableHead>
                  <TableHead>العميل</TableHead>
                  <TableHead>الموقع</TableHead>
                  <TableHead>الشهري</TableHead>
                  <TableHead>المدة</TableHead>
                  <TableHead>الحالة</TableHead>
                  <TableHead />
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.map((row) => {
                  const meta = SUBSCRIPTION_STATUS_META[row.status];
                  const pending = row._count?.invoices ?? 0;
                  return (
                    <TableRow key={row.id}>
                      <TableCell className="font-medium">
                        {row.referenceCode}
                        {row.autoRenew && <Badge variant="outline" className="ms-2">طلب تجديد</Badge>}
                      </TableCell>
                      <TableCell>
                        <div>{row.contactName || row.customer?.name}</div>
                        <div className="text-xs text-muted-foreground" dir="ltr">
                          {row.contactPhone || row.customer?.phone}
                        </div>
                      </TableCell>
                      <TableCell>
                        {row.governorate} — {row.city}
                      </TableCell>
                      <TableCell>{formatCurrency(row.monthlyPrice)}</TableCell>
                      <TableCell className="text-sm text-muted-foreground">
                        {formatContractDate(row.startDate)} → {formatContractDate(row.endDate)}
                      </TableCell>
                      <TableCell>
                        <div className="flex flex-wrap gap-1">
                          <Badge className={meta.className}>{meta.label}</Badge>
                          {pending > 0 && <Badge variant="destructive">{pending} إيصال</Badge>}
                        </div>
                      </TableCell>
                      <TableCell>
                        <Button variant="outline" size="sm" asChild>
                          <Link href={`/dashboard/maintenance/${row.id}`}>فتح</Link>
                        </Button>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </Card>

          <div className="flex items-center justify-end gap-2">
            <Button variant="outline" size="sm" onClick={() => setPage((p) => Math.max(1, p - 1))} disabled={page === 1}>
              السابق
            </Button>
            <span className="text-sm text-muted-foreground">
              {page} / {totalPages}
            </span>
            <Button
              variant="outline"
              size="sm"
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              disabled={page >= totalPages}
            >
              التالي
            </Button>
          </div>
        </>
      )}
    </div>
  );
}
