"use client";

import { Eye, Package } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { StatusBadge } from "@/components/ui/status-badge";
import { Table, THead, TBody, TR, TH, TD } from "@/components/ui/table";
import { useLanguage } from "@/components/providers/LanguageProvider";
import { formatCurrency } from "@/lib/utils";
import { formatDate, orderStatusLabel } from "@/lib/projects/project-meta";
import { DetailSectionTitle } from "./DetailSectionTitle";

export type ProjectOrder = {
  id: string;
  orderNumber: string;
  status: string;
  total: number;
  currency: string;
  createdAt: string;
  items?: Array<{
    id: string;
    quantity: number;
    unitPrice: number;
    totalPrice: number;
    item?: {
      id: string;
      name: string;
      nameAr?: string;
      images?: string[];
    };
  }>;
};

type OrderLine = NonNullable<ProjectOrder["items"]>[number];

/** 44px catalog thumbnail for an order line; neutral part icon when there is no photo. */
function LineThumb({ src }: { src?: string }) {
  return src ? (
    <img
      src={src}
      alt=""
      loading="lazy"
      className="size-11 shrink-0 rounded-md border border-border bg-card object-contain p-0.5"
    />
  ) : (
    <span className="flex size-11 shrink-0 items-center justify-center rounded-md border border-border bg-surface text-muted-foreground">
      <Package className="size-4" />
    </span>
  );
}

/**
 * Supply orders created once the customer accepted Montra's quote — one card
 * per order (composite awards create several). Supplier identity is never
 * part of this data and is never rendered.
 */
export function ProjectOrdersSection({
  orders,
  onViewFullOrder,
}: {
  orders: ProjectOrder[];
  onViewFullOrder: () => void;
}) {
  const { t, locale } = useLanguage();
  const loc = locale === "ar" ? "ar" : "en";
  const lineName = (item: OrderLine) =>
    (loc === "ar" ? item.item?.nameAr || item.item?.name : item.item?.name) ||
    t.projectDetails.projectOrder.item;

  return (
    <section className="space-y-4">
      <DetailSectionTitle
        icon={<Package className="size-5" />}
        title={
          orders.length > 1
            ? t.projectDetails.projectOrder.titleMultiple
            : t.projectDetails.projectOrder.title
        }
      />
      {orders.map((order) => (
        <Card key={order.id} className="overflow-hidden">
          <div className="flex flex-col gap-3 border-b border-border bg-surface/60 px-4 py-4 sm:flex-row sm:items-center sm:justify-between md:px-5">
            <div>
              <p className="font-mono text-small font-semibold" dir="ltr">
                {order.orderNumber}
              </p>
              <p className="mt-0.5 text-caption text-muted-foreground">
                {t.projectDetails.projectOrder.createdOn} {formatDate(order.createdAt, loc)}
              </p>
            </div>
            <div className="flex items-center justify-between gap-4 sm:justify-end">
              <StatusBadge status={order.status} label={orderStatusLabel(order.status, loc)} />
              <div className="text-end">
                <p className="text-caption uppercase tracking-wide text-muted-foreground">
                  {t.projectDetails.projectOrder.totalAmount}
                </p>
                <p className="text-h3 tabular-nums text-primary">
                  {formatCurrency(order.total, locale, order.currency)}
                </p>
              </div>
            </div>
          </div>

          {order.items && order.items.length > 0 && (
            <>
              {/* Phones: one stacked row per line */}
              <ul className="divide-y divide-border md:hidden">
                {order.items.map((item) => (
                  <li key={item.id} className="flex gap-3 p-4">
                    <LineThumb src={item.item?.images?.[0]} />
                    <div className="min-w-0 flex-1 space-y-1">
                      <p className="line-clamp-2 text-small font-medium text-foreground">
                        {lineName(item)}
                      </p>
                      <div className="flex items-center justify-between gap-3 text-small">
                        <span className="text-muted-foreground tabular-nums">
                          <span dir="ltr">{item.quantity}</span>
                          {" × "}
                          {formatCurrency(item.unitPrice, locale, order.currency)}
                        </span>
                        <span className="shrink-0 font-semibold tabular-nums text-foreground">
                          {formatCurrency(item.totalPrice, locale, order.currency)}
                        </span>
                      </div>
                    </div>
                  </li>
                ))}
              </ul>

              {/* Tablet and up: the table */}
              <Table wrapperClassName="hidden rounded-none border-0 md:block">
                <THead className="text-caption uppercase tracking-wide">
                  <TR className="hover:bg-transparent">
                    <TH className="px-5">{t.projectDetails.projectOrder.item}</TH>
                    <TH className="text-end">{t.projectDetails.projectOrder.quantity}</TH>
                    <TH className="text-end">{t.projectDetails.projectOrder.unitPrice}</TH>
                    <TH className="px-5 text-end">{t.projectDetails.projectOrder.total}</TH>
                  </TR>
                </THead>
                <TBody>
                  {order.items.map((item) => (
                    <TR key={item.id} className="transition-colors">
                      <TD className="px-5">
                        <div className="flex items-center gap-3">
                          <LineThumb src={item.item?.images?.[0]} />
                          <span className="font-medium text-foreground">{lineName(item)}</span>
                        </div>
                      </TD>
                      <TD className="text-end tabular-nums">{item.quantity}</TD>
                      <TD className="text-end tabular-nums">
                        {formatCurrency(item.unitPrice, locale, order.currency)}
                      </TD>
                      <TD className="px-5 text-end font-semibold tabular-nums">
                        {formatCurrency(item.totalPrice, locale, order.currency)}
                      </TD>
                    </TR>
                  ))}
                </TBody>
              </Table>
            </>
          )}
        </Card>
      ))}
      <Button onClick={onViewFullOrder} className="w-full" variant="outline" size="lg">
        <Eye className="size-5" />
        {t.projectDetails.projectOrder.viewFullOrderDetails}
      </Button>
    </section>
  );
}
