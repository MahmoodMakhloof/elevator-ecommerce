"use client";

import * as React from "react";
import Link from "next/link";
import { ChevronLeft } from "lucide-react";

import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { cn } from "@/lib/utils";

export interface ResponsiveColumn<T> {
  /** Stable key for React. */
  key: string;
  /** Translated column header. */
  header: React.ReactNode;
  /** Cell renderer. */
  cell: (row: T) => React.ReactNode;
  /** Extra classes for <th>/<td> (e.g. "text-end" for money). */
  className?: string;
  /**
   * Mobile card role:
   *  "title"    — big line at the top of the card
   *  "subtitle" — muted line under the title
   *  "badge"    — top end corner (status)
   *  "field"    — label/value row (default)
   *  "hidden"   — desktop only
   */
  mobile?: "title" | "subtitle" | "badge" | "field" | "hidden";
}

export interface ResponsiveTableProps<T> {
  data: T[];
  columns: ResponsiveColumn<T>[];
  getRowKey: (row: T) => string;
  /** Whole row/card navigates here. */
  rowHref?: (row: T) => string;
  /** Alternative to rowHref for non-navigation clicks. */
  onRowClick?: (row: T) => void;
  /** Replace the generated mobile card entirely. */
  renderMobileCard?: (row: T) => React.ReactNode;
  /** Rendered instead of the table when data is empty (e.g. <EmptyState>). */
  empty?: React.ReactNode;
  /**
   * v2 DataTable: rows that are new to the user get the amber 3 px start bar
   * (the only amber in the list). Keep it for unseen / needs-reply rows.
   */
  rowAccent?: (row: T) => boolean;
  /** Accessible name of the table (screen readers announce it). */
  caption?: string;
  className?: string;
}

/**
 * The portal's DataTable (v2 «dense»): table on md+ and stacked cards below md,
 * from one column definition — no horizontal page scroll on phones. Money
 * columns use `className: "text-end"` + <Money/> so prices sit on one vertical
 * line; `rowAccent` marks new rows with the amber start bar.
 *
 *   <ResponsiveTable
 *     data={orders}
 *     getRowKey={(o) => o.id}
 *     rowHref={(o) => `/dashboard/orders/${o.id}`}
 *     columns={[
 *       { key: "no", header: t.orders.orderNumber, cell: (o) => o.number, mobile: "title" },
 *       { key: "status", header: t.common.status, cell: (o) => <StatusBadge kind="subOrder" status={o.status} />, mobile: "badge" },
 *       { key: "total", header: t.common.total, cell: (o) => <Money amount={o.total} />, className: "text-end" },
 *     ]}
 *   />
 */
export function ResponsiveTable<T>({
  data,
  columns,
  getRowKey,
  rowHref,
  onRowClick,
  renderMobileCard,
  empty,
  rowAccent,
  caption,
  className,
}: ResponsiveTableProps<T>) {
  if (data.length === 0 && empty) return <>{empty}</>;

  const interactive = Boolean(rowHref || onRowClick);
  const titleCol = columns.find((c) => c.mobile === "title");
  const subtitleCol = columns.find((c) => c.mobile === "subtitle");
  const badgeCol = columns.find((c) => c.mobile === "badge");
  const fieldCols = columns.filter((c) => !c.mobile || c.mobile === "field");

  return (
    <div className={className}>
      {/* md+ : table */}
      {/* v2 DataTable: one shadow-1 surface (no border), radius 16, quiet header, dividers inside. */}
      <div className="hidden overflow-hidden rounded-2xl bg-card shadow-1 md:block">
        <Table aria-label={caption}>
          <TableHeader>
            <TableRow className="hover:bg-transparent">
              {columns.map((col) => (
                <TableHead key={col.key} className={col.className}>
                  {col.header}
                </TableHead>
              ))}
              {rowHref ? <TableHead className="w-8" aria-hidden="true" /> : null}
            </TableRow>
          </TableHeader>
          <TableBody>
            {data.map((row) => {
              const href = rowHref?.(row);
              const accent = rowAccent?.(row) ?? false;
              return (
                <TableRow
                  key={getRowKey(row)}
                  data-flip={getRowKey(row)}
                  data-accent={accent || undefined}
                  className={cn("border-divider", interactive && "cursor-pointer", href && "relative")}
                  onClick={onRowClick ? () => onRowClick(row) : undefined}
                >
                  {columns.map((col, index) => (
                    <TableCell
                      key={col.key}
                      className={cn(
                        col.className,
                        index === 0 && "border-s-[3px] border-s-transparent",
                        index === 0 && accent && "border-s-signal",
                      )}
                    >
                      {href && index === 0 ? (
                        <Link
                          href={href}
                          className="font-medium text-foreground after:absolute after:inset-0 hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                        >
                          {col.cell(row)}
                        </Link>
                      ) : (
                        col.cell(row)
                      )}
                    </TableCell>
                  ))}
                  {href ? (
                    <TableCell className="w-8 text-muted-foreground">
                      <ChevronLeft className="size-4 ltr:rotate-180" aria-hidden="true" />
                    </TableCell>
                  ) : null}
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </div>

      {/* < md : cards */}
      <ul className="flex flex-col gap-3 md:hidden">
        {data.map((row) => {
          const key = getRowKey(row);
          if (renderMobileCard) return <li key={key} data-flip={key}>{renderMobileCard(row)}</li>;
          const href = rowHref?.(row);
          const card = (
            <div
              className={cn(
                "flex flex-col gap-3 rounded-2xl border-s-[3px] border-s-transparent bg-card p-4 shadow-1",
                rowAccent?.(row) && "border-s-signal",
              )}
            >
              {(titleCol || badgeCol) && (
                <div className="flex items-start justify-between gap-3">
                  <div className="flex min-w-0 flex-col gap-0.5">
                    {titleCol ? (
                      <span className="truncate font-semibold text-foreground">{titleCol.cell(row)}</span>
                    ) : null}
                    {subtitleCol ? (
                      <span className="truncate text-sm text-muted-foreground">{subtitleCol.cell(row)}</span>
                    ) : null}
                  </div>
                  {badgeCol ? <div className="shrink-0">{badgeCol.cell(row)}</div> : null}
                </div>
              )}
              {fieldCols.length > 0 && (
                <dl className="grid grid-cols-1 gap-2 text-sm">
                  {fieldCols.map((col) => (
                    <div key={col.key} className="flex items-center justify-between gap-3">
                      <dt className="text-muted-foreground">{col.header}</dt>
                      <dd className="min-w-0 text-end font-medium text-foreground">{col.cell(row)}</dd>
                    </div>
                  ))}
                </dl>
              )}
            </div>
          );
          return (
            <li key={key} data-flip={key}>
              {href ? (
                <Link
                  href={href}
                  className="block rounded-2xl transition-shadow duration-200 ease-[var(--ease-v2)] hover:shadow-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  {card}
                </Link>
              ) : onRowClick ? (
                <button type="button" onClick={() => onRowClick(row)} className="block w-full text-start">
                  {card}
                </button>
              ) : (
                card
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}

/** v2 name for the same component (docs/DESIGN_PREMIUM.md, «DataTable pattern»). */
export { ResponsiveTable as DataTable };
