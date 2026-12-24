"use client";

import { arabicName } from "@/lib/i18n";

import Link from "next/link";
import Image from "next/image";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Checkbox } from "@/components/ui/checkbox";
import { Switch } from "@/components/ui/switch";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  Edit,
  Package,
  Trash2,
  TriangleAlert,
} from "lucide-react";
import { Item, ItemSortField } from "@/lib/types";

interface ItemsTableProps {
  items: Item[];
  selected: Set<string>;
  onToggleRow: (id: string) => void;
  onToggleAllOnPage: (checked: boolean) => void;
  sortBy: ItemSortField;
  sortDir: "asc" | "desc";
  onSortChange: (field: ItemSortField) => void;
  onToggleActive: (item: Item) => void;
  onDelete: (item: Item) => void;
  pendingId: string | null;
}

const COLUMNS: Array<{ field: ItemSortField; label: string }> = [
  { field: "name", label: "المنتج" },
  { field: "category", label: "التصنيف" },
];

export function ItemsTable({
  items,
  selected,
  onToggleRow,
  onToggleAllOnPage,
  sortBy,
  sortDir,
  onSortChange,
  onToggleActive,
  onDelete,
  pendingId,
}: ItemsTableProps) {
  const allOnPageSelected =
    items.length > 0 && items.every((item) => selected.has(item.id));

  const SortIcon = ({ field }: { field: ItemSortField }) => {
    if (sortBy !== field) {
      return <ArrowUpDown className="h-3.5 w-3.5 opacity-40" />;
    }
    return sortDir === "asc" ? (
      <ArrowUp className="h-3.5 w-3.5" />
    ) : (
      <ArrowDown className="h-3.5 w-3.5" />
    );
  };

  return (
    // Wide tables scroll inside their own container so the page body never
    // scrolls sideways on a laptop screen.
    <div className="overflow-x-auto rounded-md border">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead className="w-[44px]">
              <Checkbox
                checked={allOnPageSelected}
                onCheckedChange={(checked) => onToggleAllOnPage(!!checked)}
                aria-label="تحديد جميع منتجات هذه الصفحة"
              />
            </TableHead>
            <TableHead className="w-[64px]" />
            {COLUMNS.map((column) => (
              <TableHead key={column.field}>
                <button
                  type="button"
                  onClick={() => onSortChange(column.field)}
                  className="inline-flex items-center gap-1.5 font-medium hover:text-foreground"
                >
                  {column.label}
                  <SortIcon field={column.field} />
                </button>
              </TableHead>
            ))}
            <TableHead>العلامة التجارية</TableHead>
            <TableHead className="w-[110px]">الحالة</TableHead>
            <TableHead className="w-[110px] text-end">الإجراءات</TableHead>
          </TableRow>
        </TableHeader>

        <TableBody>
          {items.map((item) => {
            const image = Array.isArray(item.images) ? item.images[0] : null;
            // No parent means the product sits directly on a main category —
            // unbrowsable on the storefront, and what the ⚠ filter finds.
            const isOrphan = !item.category?.parentId;

            return (
              <TableRow
                key={item.id}
                data-state={selected.has(item.id) ? "selected" : undefined}
                className={item.isActive ? undefined : "opacity-60"}
              >
                <TableCell>
                  <Checkbox
                    checked={selected.has(item.id)}
                    onCheckedChange={() => onToggleRow(item.id)}
                    aria-label={`تحديد ${item.name}`}
                  />
                </TableCell>

                <TableCell>
                  <Link
                    href={`/dashboard/items/${item.id}`}
                    tabIndex={-1}
                    aria-hidden="true"
                    className={`relative block size-12 overflow-hidden rounded ${image ? "bg-photo" : "bg-muted"}`}
                  >
                    {image ? (
                      <Image
                        src={String(image)}
                        alt=""
                        fill
                        sizes="48px"
                        className="object-contain"
                      />
                    ) : (
                      <span className="flex h-full items-center justify-center">
                        <Package className="h-4 w-4 text-muted-foreground" />
                      </span>
                    )}
                  </Link>
                </TableCell>

                <TableCell>
                  <Link href={`/dashboard/items/${item.id}`} className="group block rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                    <span className="block font-medium group-hover:underline">{item.name}</span>
                    {item.nameAr && (
                      <span className="block text-sm text-muted-foreground" dir="rtl">
                        {item.nameAr}
                      </span>
                    )}
                  </Link>
                </TableCell>

                <TableCell>
                  {isOrphan ? (
                    <Badge
                      variant="destructive"
                      className="gap-1 whitespace-nowrap"
                      title="مضاف إلى تصنيف رئيسي — لا يمكن للعملاء تصفحه"
                    >
                      <TriangleAlert className="h-3 w-3" />
                      {item.category ? arabicName(item.category) : "بدون تصنيف"}
                    </Badge>
                  ) : (
                    <span className="whitespace-nowrap text-sm">
                      <span className="text-muted-foreground">
                        {arabicName(item.category?.parent)}
                      </span>
                      <span className="mx-1 text-muted-foreground">›</span>
                      {arabicName(item.category)}
                    </span>
                  )}
                </TableCell>

                <TableCell className="text-sm text-muted-foreground">
                  {/* Prefer the linked brand; fall back to the denormalised text
                      for the products the backfill could not match. */}
                  {item.brandRef?.name ?? item.brand ?? "—"}
                </TableCell>

                <TableCell>
                  <div className="flex items-center gap-2">
                    <Switch
                      checked={item.isActive}
                      disabled={pendingId === item.id}
                      onCheckedChange={() => onToggleActive(item)}
                      aria-label={
                        item.isActive
                          ? `إخفاء ${item.name} من المتجر`
                          : `إظهار ${item.name} في المتجر`
                      }
                    />
                    <span className="text-xs text-muted-foreground">
                      {item.isActive ? "نشط" : "مخفي"}
                    </span>
                  </div>
                </TableCell>

                <TableCell className="text-end">
                  <div className="flex justify-end gap-1">
                    <Button variant="ghost" size="sm" asChild>
                      <Link href={`/dashboard/items/${item.id}/edit`}>
                        <Edit className="h-4 w-4" />
                        <span className="sr-only">تعديل {item.name}</span>
                      </Link>
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => onDelete(item)}
                      disabled={pendingId === item.id}
                    >
                      <Trash2 className="h-4 w-4 text-destructive" />
                      <span className="sr-only">حذف {item.name}</span>
                    </Button>
                  </div>
                </TableCell>
              </TableRow>
            );
          })}
        </TableBody>
      </Table>
    </div>
  );
}
