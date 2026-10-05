"use client";

import { useMemo, useState } from "react";
import { Users, X } from "lucide-react";

import { User } from "@/lib/types";
import { apiClient } from "@/lib/api/client";
import { useAsync } from "@/lib/use-async";
import { cn } from "@/lib/utils";
import { arabicLabel } from "@/lib/i18n";
import { roleVariant } from "@/lib/accounts";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  EmptyState,
  ErrorState,
  LoadingState,
  PageHeader,
  Pagination,
  ResponsiveTable,
  SearchInput,
} from "@/components/admin";

export default function UsersPage() {
  const { data, error, loading, refreshing, reload } = useAsync(
    async () => ((await apiClient.getUsers()) as User[] | null) ?? [],
    [],
  );
  const users = useMemo(() => data ?? [], [data]);

  const [search, setSearch] = useState("");
  const [currentPage, setCurrentPage] = useState(1);
  const [itemsPerPage, setItemsPerPage] = useState(10);

  const filteredUsers = useMemo(() => {
    if (!search) return users;
    const searchLower = search.toLowerCase();
    return users.filter(
      (u) =>
        u.name?.toLowerCase().includes(searchLower) ||
        u.email?.toLowerCase().includes(searchLower) ||
        (u.phone && u.phone.toLowerCase().includes(searchLower)),
    );
  }, [users, search]);

  const totalPages = Math.max(1, Math.ceil(filteredUsers.length / itemsPerPage));
  const page = Math.min(currentPage, totalPages);
  const paginatedUsers = filteredUsers.slice((page - 1) * itemsPerPage, page * itemsPerPage);

  return (
    <div>
      <PageHeader title="المستخدمون" description="جميع الحسابات على المنصة: العملاء والتجار والمسؤولون" />

      {loading && !data ? (
        <LoadingState variant="table" />
      ) : error && !data ? (
        <ErrorState error={error} onRetry={reload} />
      ) : (
        <div aria-busy={refreshing} className={cn("transition-opacity", refreshing && "opacity-60")}>
          <div className="mb-4">
            <SearchInput
              value={search}
              onChange={(v) => {
                setSearch(v);
                setCurrentPage(1);
              }}
              placeholder="ابحث بالاسم أو البريد أو الهاتف"
              className="sm:max-w-sm"
            />
          </div>

          <ResponsiveTable
            data={paginatedUsers}
            getRowKey={(u) => u.id}
            rowHref={(u) => `/dashboard/users/${u.id}`}
            empty={
              users.length === 0 ? (
                <EmptyState
                  icon={<Users />}
                  title="لا يوجد مستخدمون بعد"
                  description="ستظهر الحسابات هنا فور تسجيلها."
                />
              ) : (
                <EmptyState
                  icon={<Users />}
                  title="لا يوجد مستخدمون مطابقون"
                  description="جرّب تعديل البحث."
                  action={
                    <Button variant="outline" size="sm" onClick={() => setSearch("")}>
                      <X aria-hidden="true" />
                      مسح البحث
                    </Button>
                  }
                />
              )
            }
            columns={[
              { key: "name", header: "الاسم", cell: (u) => u.name, mobile: "title" },
              {
                key: "email",
                header: "البريد الإلكتروني",
                cell: (u) => <bdi dir="ltr">{u.email}</bdi>,
                mobile: "subtitle",
              },
              {
                key: "phone",
                header: "الهاتف",
                cell: (u) => (u.phone ? <bdi dir="ltr">{u.phone}</bdi> : <span className="text-muted-foreground">—</span>),
              },
              {
                key: "role",
                header: "الدور",
                cell: (u) => <Badge variant={roleVariant(u.role)}>{arabicLabel(u.role)}</Badge>,
                mobile: "badge",
              },
            ]}
          />

          <Pagination
            className="mt-4"
            page={page}
            pageSize={itemsPerPage}
            total={filteredUsers.length}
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
