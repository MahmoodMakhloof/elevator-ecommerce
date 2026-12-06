"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { formatNumber } from "@/lib/format/format";
import { cn } from "@/lib/utils";

export interface PaginationProps {
  page: number; // 1-based
  pageSize: number;
  total: number;
  onPageChange: (page: number) => void;
  onPageSizeChange?: (size: number) => void;
  pageSizeOptions?: number[];
  className?: string;
}

/** "عرض ١–٢٠ من ٣٤٠" + prev/next + optional page size. Renders nothing when total is 0. */
export function Pagination({
  page, pageSize, total, onPageChange, onPageSizeChange, pageSizeOptions = [10, 20, 50], className,
}: PaginationProps) {
  if (total <= 0) return null;
  const pages = Math.max(1, Math.ceil(total / pageSize));
  const current = Math.min(Math.max(1, page), pages);
  const from = (current - 1) * pageSize + 1;
  const to = Math.min(current * pageSize, total);
  return (
    <nav aria-label="التنقل بين الصفحات" className={cn("flex flex-wrap items-center justify-between gap-3 text-sm", className)}>
      <p className="text-muted-foreground numeric">
        عرض {formatNumber(from)}–{formatNumber(to)} من {formatNumber(total)}
      </p>
      <div className="flex items-center gap-2">
        {onPageSizeChange && (
          <Select value={String(pageSize)} onValueChange={(v) => onPageSizeChange(Number(v))}>
            <SelectTrigger className="h-10 w-[84px]" aria-label="عدد الصفوف في الصفحة"><SelectValue /></SelectTrigger>
            <SelectContent>
              {pageSizeOptions.map((n) => <SelectItem key={n} value={String(n)}>{formatNumber(n)}</SelectItem>)}
            </SelectContent>
          </Select>
        )}
        <Button variant="outline" size="icon-sm" onClick={() => onPageChange(current - 1)} disabled={current <= 1} aria-label="الصفحة السابقة">
          <ChevronRight className="rtl:rotate-0 ltr:rotate-180" />
        </Button>
        <span className="min-w-16 text-center numeric">{formatNumber(current)} / {formatNumber(pages)}</span>
        <Button variant="outline" size="icon-sm" onClick={() => onPageChange(current + 1)} disabled={current >= pages} aria-label="الصفحة التالية">
          <ChevronLeft className="rtl:rotate-0 ltr:rotate-180" />
        </Button>
      </div>
    </nav>
  );
}
