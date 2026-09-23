"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { apiClient } from "@/lib/api/client";
import {
  SERVICE_STATUS_META,
  SERVICE_STATUS_TABS,
  SERVICE_TYPE_LABELS,
  SERVICE_TYPE_OPTIONS,
  ServiceRequest,
  ServiceRequestStatus,
  ServiceType,
  formatCairoDate,
  serviceStatusBadgeClass,
} from "@/lib/service-requests";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Loader2, Search, Wrench } from "lucide-react";
import { toast } from "react-hot-toast";
import { isAxiosError } from "axios";

const PAGE_SIZES = [10, 20, 50];
const ALL = "ALL";

export default function ServiceRequestsPage() {
  const [requests, setRequests] = useState<ServiceRequest[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);

  const [statusTab, setStatusTab] = useState<ServiceRequestStatus | "ALL">(
    "ALL",
  );
  const [type, setType] = useState<ServiceType | "ALL">("ALL");
  const [searchInput, setSearchInput] = useState("");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(20);

  // Debounce typing so each keystroke does not hit the API.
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
      // "محتاج مراجعة" isn't a single status: an ACCEPTED request with a
      // deposit receipt waiting also needs review, so that tab asks for
      // needsAction instead of filtering on status — the same set the
      // sidebar badge (action-count) counts.
      const needsAction = statusTab === "RECEIPT_SUBMITTED" ? true : undefined;
      const result = await apiClient.getServiceRequests({
        status: needsAction || statusTab === ALL ? undefined : statusTab,
        needsAction,
        type: type === ALL ? undefined : type,
        q: search || undefined,
        page,
        limit,
      });
      setRequests(result.data || []);
      setTotal(result.total || 0);
    } catch (error) {
      const message = isAxiosError(error)
        ? (error.response?.data as { message?: string })?.message
        : null;
      toast.error(message || "تعذر تحميل طلبات الخدمة");
    } finally {
      setLoading(false);
    }
  }, [statusTab, type, search, page, limit]);

  useEffect(() => {
    void load();
  }, [load]);

  const totalPages = Math.max(1, Math.ceil(total / limit));
  const firstRow = total === 0 ? 0 : (page - 1) * limit + 1;
  const lastRow = Math.min(page * limit, total);

  const money = useMemo(
    () =>
      new Intl.NumberFormat("ar-EG", {
        style: "currency",
        currency: "EGP",
        minimumFractionDigits: 0,
        maximumFractionDigits: 0,
      }),
    [],
  );

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-bold">طلبات الخدمة</h1>
        <p className="mt-1 text-muted-foreground">
          {total.toLocaleString("ar-EG")} طلب معاينة وتركيب وصيانة
        </p>
      </div>

      <Tabs
        value={statusTab}
        onValueChange={(value) => {
          setStatusTab(value as ServiceRequestStatus | "ALL");
          setPage(1);
        }}
      >
        <TabsList className="flex h-auto w-full flex-wrap justify-start gap-1">
          {SERVICE_STATUS_TABS.map((tab) => (
            <TabsTrigger key={tab.value} value={tab.value}>
              {tab.label}
            </TabsTrigger>
          ))}
        </TabsList>
      </Tabs>

      <Card>
        <CardContent className="pt-6">
          <div className="flex flex-wrap gap-3">
            <div className="relative min-w-[220px] flex-1">
              <Search className="absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                placeholder="ابحث بالمرجع أو الاسم أو رقم التليفون..."
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                className="ps-10"
              />
            </div>

            <Select
              value={type}
              onValueChange={(value) => {
                setType(value as ServiceType | "ALL");
                setPage(1);
              }}
            >
              <SelectTrigger className="w-[200px]">
                <SelectValue placeholder="كل الأنواع" />
              </SelectTrigger>
              <SelectContent>
                {SERVICE_TYPE_OPTIONS.map((opt) => (
                  <SelectItem key={opt.value} value={opt.value}>
                    {opt.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </CardContent>
      </Card>

      {loading ? (
        <div className="flex min-h-[300px] items-center justify-center">
          <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
        </div>
      ) : requests.length === 0 ? (
        <Card>
          <CardContent className="flex flex-col items-center justify-center py-16">
            <Wrench className="mb-4 h-12 w-12 text-muted-foreground/50" />
            <p className="text-lg text-muted-foreground">
              لا توجد طلبات خدمة
            </p>
          </CardContent>
        </Card>
      ) : (
        <>
          <Card>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>المرجع</TableHead>
                  <TableHead>النوع</TableHead>
                  <TableHead>العميل</TableHead>
                  <TableHead>الموقع</TableHead>
                  <TableHead>رسوم المعاينة</TableHead>
                  <TableHead>الحالة</TableHead>
                  <TableHead>تاريخ الإنشاء</TableHead>
                  <TableHead />
                </TableRow>
              </TableHeader>
              <TableBody>
                {requests.map((req) => {
                  const status = SERVICE_STATUS_META[req.status];
                  return (
                    <TableRow key={req.id}>
                      <TableCell className="font-medium">
                        {req.referenceCode}
                      </TableCell>
                      <TableCell>{SERVICE_TYPE_LABELS[req.type]}</TableCell>
                      <TableCell>
                        <div>{req.contactName || req.customer?.name}</div>
                        <div className="text-xs text-muted-foreground" dir="ltr">
                          {req.contactPhone || req.customer?.phone}
                        </div>
                      </TableCell>
                      <TableCell>
                        {req.governorate} — {req.city}
                      </TableCell>
                      <TableCell>{money.format(req.inspectionFee)}</TableCell>
                      <TableCell>
                        <Badge className={serviceStatusBadgeClass(status.tone)}>
                          {status.label}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-sm text-muted-foreground">
                        {formatCairoDate(req.createdAt, {
                          timeStyle: undefined,
                        })}
                      </TableCell>
                      <TableCell>
                        <Button variant="outline" size="sm" asChild>
                          <Link href={`/dashboard/service-requests/${req.id}`}>
                            فتح
                          </Link>
                        </Button>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </Card>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-sm text-muted-foreground">
              عرض {firstRow.toLocaleString("ar-EG")}–
              {lastRow.toLocaleString("ar-EG")} من {total.toLocaleString("ar-EG")}
            </p>

            <div className="flex items-center gap-2">
              <Select
                value={String(limit)}
                onValueChange={(value) => {
                  setLimit(Number(value));
                  setPage(1);
                }}
              >
                <SelectTrigger className="w-[100px]">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {PAGE_SIZES.map((size) => (
                    <SelectItem key={size} value={String(size)}>
                      {size}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>

              <Button
                variant="outline"
                size="sm"
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                disabled={page === 1}
              >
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
          </div>
        </>
      )}
    </div>
  );
}
