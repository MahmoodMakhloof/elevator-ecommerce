"use client";

import { useEffect, useMemo, useState } from "react";
import { MessageSquare, X } from "lucide-react";
import { toast } from "react-hot-toast";

import { apiClient } from "@/lib/api/client";
import { useAsync } from "@/lib/use-async";
import { cn } from "@/lib/utils";
import { TICKET_REF_AR } from "@/lib/seller-ops";
import { Button } from "@/components/ui/button";
import {
  DateText,
  EmptyState,
  ErrorState,
  FilterTabs,
  LoadingState,
  PageHeader,
  Pagination,
  ResponsiveTable,
  SearchInput,
  StatusBadge,
} from "@/components/admin";

interface SupportTicket {
  id: string;
  title: string;
  message: string;
  status: string;
  /** What the ticket is about, when opened from that page. */
  refType?: string | null;
  refId?: string | null;
  user: {
    id: string;
    name: string;
    email: string;
  };
  createdAt: string;
}

const ALL = "all";
/** Filter labels (unchanged from the previous status dropdown). */
const STATUSES = [
  { value: "OPEN", label: "مفتوحة" },
  { value: "PENDING", label: "قيد الانتظار" },
  { value: "RESOLVED", label: "تم الحل" },
  { value: "CLOSED", label: "مغلقة" },
] as const;

export default function SupportPage() {
  const { data, error, loading, refreshing, reload } = useAsync<SupportTicket[]>(
    async () => (await apiClient.getSupportTickets()) || [],
    [],
  );
  const tickets = useMemo(() => data ?? [], [data]);

  useEffect(() => {
    if (error) toast.error("تعذّر تحميل تذاكر الدعم");
  }, [error]);

  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>(ALL);
  const [currentPage, setCurrentPage] = useState(1);
  const [itemsPerPage, setItemsPerPage] = useState(10);

  const statusCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const t of tickets) counts[t.status] = (counts[t.status] ?? 0) + 1;
    return counts;
  }, [tickets]);

  const filteredTickets = useMemo(() => {
    let filtered = [...tickets];
    if (search) {
      const searchLower = search.toLowerCase();
      filtered = filtered.filter(
        (t) =>
          t.title.toLowerCase().includes(searchLower) ||
          t.message.toLowerCase().includes(searchLower) ||
          t.user.name.toLowerCase().includes(searchLower) ||
          t.user.email.toLowerCase().includes(searchLower),
      );
    }
    if (statusFilter !== ALL) filtered = filtered.filter((t) => t.status === statusFilter);
    return filtered;
  }, [tickets, search, statusFilter]);

  const pages = Math.max(1, Math.ceil(filteredTickets.length / itemsPerPage));
  const page = Math.min(currentPage, pages);
  const paginatedTickets = filteredTickets.slice((page - 1) * itemsPerPage, page * itemsPerPage);

  const hasFilters = !!search || statusFilter !== ALL;
  const clearFilters = () => {
    setSearch("");
    setStatusFilter(ALL);
    setCurrentPage(1);
  };

  return (
    <div>
      <PageHeader title="الدعم" description="إدارة تذاكر دعم العملاء والرد عليها" />

      {loading && !data ? (
        <LoadingState variant="table" />
      ) : error && !data ? (
        <ErrorState error={error} onRetry={reload} />
      ) : (
        <div aria-busy={refreshing} className={cn("transition-opacity", refreshing && "opacity-60")}>
          <div className="mb-4 flex flex-col gap-3">
            <FilterTabs
              value={statusFilter}
              onChange={(v) => {
                setStatusFilter(v);
                setCurrentPage(1);
              }}
              ariaLabel="تصفية التذاكر حسب الحالة"
              options={[
                { value: ALL, label: "الكل", count: tickets.length },
                ...STATUSES.map((s) => ({ value: s.value, label: s.label, count: statusCounts[s.value] ?? 0 })),
              ]}
            />
            <SearchInput
              value={search}
              onChange={(v) => {
                setSearch(v);
                setCurrentPage(1);
              }}
              placeholder="ابحث بالعنوان أو الرسالة أو اسم العميل أو البريد"
              className="sm:max-w-sm"
            />
          </div>

          <ResponsiveTable
            data={paginatedTickets}
            getRowKey={(t) => t.id}
            rowHref={(t) => `/dashboard/support/${t.id}`}
            empty={
              <EmptyState
                icon={<MessageSquare />}
                title={tickets.length === 0 ? "لا توجد تذاكر" : "لا توجد تذاكر مطابقة"}
                description={
                  tickets.length === 0
                    ? "ستظهر تذاكر دعم العملاء هنا فور إرسالها."
                    : "جرّب تعديل البحث أو اختيار حالة أخرى."
                }
                action={
                  hasFilters ? (
                    <Button variant="outline" size="sm" onClick={clearFilters}>
                      <X aria-hidden="true" />
                      مسح الفلاتر
                    </Button>
                  ) : null
                }
              />
            }
            columns={[
              {
                key: "title",
                header: "العنوان",
                mobile: "title",
                cell: (t) => (
                  <span className="flex flex-col items-start gap-1">
                    <span>{t.title}</span>
                    {t.refType && (
                      <span className="rounded-full bg-muted px-2 py-0.5 text-xs text-muted-foreground">
                        بخصوص {TICKET_REF_AR[t.refType] ?? t.refType}
                      </span>
                    )}
                  </span>
                ),
              },
              {
                key: "message",
                header: "الرسالة",
                cell: (t) => <span className="line-clamp-2 text-muted-foreground">{t.message}</span>,
                className: "max-w-[20rem]",
              },
              {
                key: "customer",
                header: "العميل",
                cell: (t) => (
                  <span className="flex min-w-0 flex-col">
                    <span className="truncate">{t.user.name}</span>
                    <bdi dir="ltr" className="truncate text-start text-xs text-muted-foreground">
                      {t.user.email}
                    </bdi>
                  </span>
                ),
                mobile: "subtitle",
              },
              { key: "status", header: "الحالة", cell: (t) => <StatusBadge status={t.status} />, mobile: "badge" },
              {
                key: "date",
                header: "التاريخ",
                cell: (t) => <DateText value={t.createdAt} className="text-muted-foreground" />,
              },
            ]}
          />

          <Pagination
            className="mt-4"
            page={page}
            pageSize={itemsPerPage}
            total={filteredTickets.length}
            onPageChange={setCurrentPage}
            onPageSizeChange={(size) => {
              setItemsPerPage(size);
              setCurrentPage(1);
            }}
            pageSizeOptions={[10, 20, 50]}
          />
        </div>
      )}
    </div>
  );
}
