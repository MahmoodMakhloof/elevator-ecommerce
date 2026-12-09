"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { CheckCircle2, FileText, Loader2, Plus, Store, X, XCircle } from "lucide-react";
import { toast } from "react-hot-toast";

import { TraderProfile } from "@/lib/types";
import { apiClient } from "@/lib/api/client";
import { useAsync } from "@/lib/use-async";
import { apiErrorText } from "@/lib/i18n";
import { formatNumber } from "@/lib/format/format";
import { accountStatus, isCabinManufacturerProfile, reliabilityVariant } from "@/lib/accounts";
import { cn } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  EmptyState,
  ErrorState,
  FilterTabs,
  LoadingState,
  Money,
  PageHeader,
  Pagination,
  ResponsiveTable,
  SearchInput,
  StatusBadge,
} from "@/components/admin";

type Accrued = { hasAccrued: boolean; count: number };

const ALL = "all";

export default function TradersPage() {
  const { data, error, loading, refreshing, reload } = useAsync(
    async () => ((await apiClient.getTraders()) as TraderProfile[] | null) ?? [],
    [],
  );
  const traders = useMemo(() => data ?? [], [data]);

  // A failed reload (e.g. right after toggling a trader) keeps the previous rows; say so.
  useEffect(() => {
    if (error && data) toast.error("تعذّر تحديث القائمة");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [error]);

  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>(ALL);
  const [verificationFilter, setVerificationFilter] = useState<string>(ALL);
  const [currentPage, setCurrentPage] = useState(1);
  const [itemsPerPage, setItemsPerPage] = useState(10);
  const [accruedCommissions, setAccruedCommissions] = useState<Record<string, Accrued>>({});
  const [generatingInvoice, setGeneratingInvoice] = useState<string | null>(null);
  const [togglingId, setTogglingId] = useState<string | null>(null);

  useEffect(() => {
    // Load accrued commissions info for all traders (one check per trader, as before).
    const loadAccruedCommissions = async () => {
      const accruedMap: Record<string, Accrued> = {};
      for (const trader of traders) {
        try {
          accruedMap[trader.id] = await apiClient.checkTraderHasAccruedCommissions(trader.id);
        } catch {
          // Ignore errors, just set to false
          accruedMap[trader.id] = { hasAccrued: false, count: 0 };
        }
      }
      setAccruedCommissions(accruedMap);
    };

    if (traders.length > 0) void loadAccruedCommissions();
  }, [traders]);

  const filteredTraders = useMemo(() => {
    let filtered = [...traders];

    if (search) {
      const searchLower = search.toLowerCase();
      filtered = filtered.filter(
        (t) =>
          t.companyName.toLowerCase().includes(searchLower) ||
          t.user?.name.toLowerCase().includes(searchLower) ||
          t.user?.email.toLowerCase().includes(searchLower),
      );
    }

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

  const verifiedCount = useMemo(() => traders.filter((t) => t.isVerified === true).length, [traders]);
  const unverifiedCount = traders.length - verifiedCount;

  const totalPages = Math.max(1, Math.ceil(filteredTraders.length / itemsPerPage));
  const page = Math.min(currentPage, totalPages);
  const paginatedTraders = filteredTraders.slice((page - 1) * itemsPerPage, page * itemsPerPage);

  const hasFilters = !!search || statusFilter !== ALL || verificationFilter !== ALL;
  const clearFilters = () => {
    setSearch("");
    setStatusFilter(ALL);
    setVerificationFilter(ALL);
    setCurrentPage(1);
  };


  const handleToggleStatus = async (traderId: string, currentStatus: boolean) => {
    setTogglingId(traderId);
    try {
      await apiClient.updateTrader(traderId, { isActive: !currentStatus });
      toast.success(currentStatus ? "تم إلغاء تفعيل التاجر" : "تم تفعيل التاجر");
      await reload();
    } catch (e) {
      toast.error(`تعذّر تحديث التاجر: ${apiErrorText(e)}`);
    } finally {
      setTogglingId(null);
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
      const accrued = await apiClient.checkTraderHasAccruedCommissions(traderId);
      setAccruedCommissions((prev) => ({ ...prev, [traderId]: accrued }));
    } catch (e) {
      toast.error(`تعذّر إصدار الفاتورة: ${apiErrorText(e)}`);
    } finally {
      setGeneratingInvoice(null);
    }
  };

  const logo = (trader: TraderProfile) => {
    const logoUrl = trader.logo || null;
    if (!logoUrl) return null;
    return (
      <div className="relative size-10 shrink-0 overflow-hidden rounded-md border border-border bg-muted">
        {logoUrl.startsWith("http") || logoUrl.startsWith("/") ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={logoUrl} alt={trader.companyName} className="size-full object-cover" />
        ) : (
          <Image src={logoUrl} alt={trader.companyName} fill className="object-cover" unoptimized />
        )}
      </div>
    );
  };

  const identity = (trader: TraderProfile) => (
    <div className="flex min-w-0 items-center gap-3">
      {logo(trader)}
      <div className="flex min-w-0 flex-col">
        <span className="truncate font-semibold text-foreground">{trader.companyName}</span>
        <span className="truncate text-xs text-muted-foreground">
          {trader.user?.name}
          {trader.user?.email ? (
            <>
              {" · "}
              <bdi dir="ltr">{trader.user.email}</bdi>
            </>
          ) : null}
        </span>
        {trader.city && trader.governorate ? (
          <span className="truncate text-xs text-muted-foreground">
            {trader.city}، {trader.governorate}
          </span>
        ) : null}
      </div>
    </div>
  );

  /** Account kind + trust signals. Cabin manufacturers share the portal with suppliers, so the kind stays visible. */
  const flags = (trader: TraderProfile) => (
    <div className="flex flex-wrap items-center gap-1.5">
      <Badge variant={isCabinManufacturerProfile(trader) ? "info" : "neutral"}>
        {isCabinManufacturerProfile(trader) ? "مصنع كبائن" : "مورد"}
      </Badge>
      {trader.isVerified ? (
        <Badge variant="success">موثّق</Badge>
      ) : (
        // Stated explicitly, not just omitted: an unverified supplier's
        // listings never reach a customer, which is easy to miss as an absence.
        <Badge variant="warning">غير موثّق</Badge>
      )}
      {typeof trader.reliabilityScore === "number" ? (
        <Badge variant={reliabilityVariant(Math.round(trader.reliabilityScore))}>
          الموثوقية: <span className="numeric">{formatNumber(trader.reliabilityScore)}</span>
        </Badge>
      ) : null}
      {trader.creditBlocked ? <Badge variant="danger">محظور ائتمانيًا</Badge> : null}
      {trader.isLight ? <Badge variant="info">خفيف · واتساب</Badge> : null}
      {trader.replyChannel ? (
        <Badge variant="neutral">
          الرد: {trader.replyChannel === "LINK" ? "بالرابط" : trader.replyChannel === "APP" ? "بالتطبيق" : "رابط + تطبيق"}
        </Badge>
      ) : null}
    </div>
  );

  const balance = (trader: TraderProfile) =>
    typeof trader.commissionBalance === "number" ? (
      <Money
        amount={trader.commissionBalance}
        className={cn("font-semibold", Math.round(trader.commissionBalance) > 0 ? "text-warning-text" : "text-muted-foreground")}
      />
    ) : (
      <span className="text-muted-foreground">—</span>
    );

  /** Desktop rows link to the trader via rowHref; the phone card has no row link, so it shows a details button. */
  const actions = (trader: TraderProfile, withDetails = false) => {
    const active = trader.isActive !== false;
    const accrued = accruedCommissions[trader.id];
    return (
      <div className={cn("relative z-10 flex items-center gap-2", withDetails ? "flex-wrap" : "flex-nowrap")}>
        {accrued?.hasAccrued ? (
          <Button
            size="sm"
            onClick={() => void handleGenerateInvoice(trader.id)}
            disabled={generatingInvoice === trader.id || refreshing}
          >
            {generatingInvoice === trader.id ? (
              <>
                <Loader2 className="animate-spin" aria-hidden="true" />
                جارٍ الإصدار…
              </>
            ) : (
              <>
                <FileText aria-hidden="true" />
                {`إصدار فاتورة (${formatNumber(accrued.count)})`}
              </>
            )}
          </Button>
        ) : null}
        <Button
          variant="outline"
          size="sm"
          onClick={() => void handleToggleStatus(trader.id, active)}
          disabled={togglingId === trader.id || refreshing}
        >
          {togglingId === trader.id ? (
            <Loader2 className="animate-spin" aria-hidden="true" />
          ) : active ? (
            <XCircle aria-hidden="true" />
          ) : (
            <CheckCircle2 aria-hidden="true" />
          )}
          {active ? "إلغاء التفعيل" : "تفعيل"}
        </Button>
        {withDetails ? (
          <Button variant="outline" size="sm" asChild>
            <Link href={`/dashboard/traders/${trader.id}`}>التفاصيل</Link>
          </Button>
        ) : null}
      </div>
    );
  };

  return (
    <div>
      <PageHeader
        title="التجار"
        description="حسابات الموردين ومصانع الكبائن على المنصة. يُنشئ المسؤول هذه الحسابات فقط"
        actions={
          <Button variant="electric" asChild>
            <Link href="/dashboard/traders/new">
              <Plus aria-hidden="true" />
              تاجر جديد
            </Link>
          </Button>
        }
      />

      {loading && !data ? (
        <LoadingState variant="table" />
      ) : error && !data ? (
        <ErrorState error={error} onRetry={reload} />
      ) : (
        <>
          <div className="mb-4 flex flex-col gap-3">
            <FilterTabs
              value={verificationFilter}
              onChange={(v) => {
                setVerificationFilter(v);
                setCurrentPage(1);
              }}
              ariaLabel="تصفية التجار حسب التوثيق"
              options={[
                { value: ALL, label: "الكل", count: traders.length },
                { value: "verified", label: "موثّق", count: verifiedCount },
                { value: "unverified", label: "غير موثّق", count: unverifiedCount },
              ]}
            />
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
              <SearchInput
                value={search}
                onChange={(v) => {
                  setSearch(v);
                  setCurrentPage(1);
                }}
                placeholder="ابحث باسم الشركة أو المالك أو البريد"
                className="sm:max-w-sm sm:flex-1"
              />
              <Select
                value={statusFilter}
                onValueChange={(v) => {
                  setStatusFilter(v);
                  setCurrentPage(1);
                }}
              >
                <SelectTrigger className="h-10 sm:w-[160px]" aria-label="تصفية التجار حسب الحالة">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={ALL}>كل الحالات</SelectItem>
                  <SelectItem value="active">نشط</SelectItem>
                  <SelectItem value="inactive">غير نشط</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>

          <div
            aria-busy={refreshing}
            className={cn("transition-opacity", refreshing && "opacity-60")}
          >
            <ResponsiveTable
              data={paginatedTraders}
              getRowKey={(t) => t.id}
              rowHref={(t) => `/dashboard/traders/${t.id}`}
              empty={
                traders.length === 0 ? (
                  <EmptyState
                    icon={<Store />}
                    title="لا يوجد تجار بعد"
                    description="أنشئ حساب المورد أو مصنع الكبائن ليبدأ العمل من بوابة الموردين."
                    action={
                      <Button variant="outline" size="sm" asChild>
                        <Link href="/dashboard/traders/new">
                          <Plus aria-hidden="true" />
                          تاجر جديد
                        </Link>
                      </Button>
                    }
                  />
                ) : (
                  <EmptyState
                    icon={<Store />}
                    title="لا يوجد تجار مطابقون"
                    description="جرّب تعديل البحث أو اختيار تصفية أخرى."
                    action={
                      hasFilters ? (
                        <Button variant="outline" size="sm" onClick={clearFilters}>
                          <X aria-hidden="true" />
                          مسح الفلاتر
                        </Button>
                      ) : null
                    }
                  />
                )
              }
              renderMobileCard={(t) => (
                <div className="flex flex-col gap-3 rounded-md border border-border bg-card p-4 shadow-sm">
                  <div className="flex items-start justify-between gap-3">
                    {identity(t)}
                    <StatusBadge status={accountStatus(t.isActive)} className="shrink-0" />
                  </div>
                  {flags(t)}
                  <div className="flex items-center justify-between gap-3 text-sm">
                    <span className="text-muted-foreground">رصيد العمولات</span>
                    {balance(t)}
                  </div>
                  <div className="border-t border-border pt-3">{actions(t, true)}</div>
                </div>
              )}
              columns={[
                { key: "trader", header: "التاجر", cell: identity, mobile: "title" },
                {
                  key: "status",
                  header: "الحالة",
                  cell: (t) => <StatusBadge status={accountStatus(t.isActive)} />,
                  mobile: "badge",
                },
                { key: "flags", header: "النوع والتوثيق", cell: flags },
                { key: "balance", header: "رصيد العمولات", cell: balance, className: "text-end" },
                { key: "actions", header: "الإجراءات", cell: (t) => actions(t), mobile: "hidden" },
              ]}
            />
          </div>

          <Pagination
            className="mt-4"
            page={page}
            pageSize={itemsPerPage}
            total={filteredTraders.length}
            onPageChange={setCurrentPage}
            onPageSizeChange={(size) => {
              setItemsPerPage(size);
              setCurrentPage(1);
            }}
            pageSizeOptions={[10, 20, 50]}
          />
        </>
      )}
    </div>
  );
}
