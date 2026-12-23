"use client";

/**
 * One store order in «المشتريات», said by what was bought (the app's OrderCard): the first
 * product's photo and name with how many more, then the number and the date, where it stands
 * and the total. A transfer still owed shows instead of the status: it is why one opens it.
 */
import Link from "next/link";
import { ProductThumb } from "@/components/product/ProductThumb";
import { Badge, type BadgeProps } from "@/components/ui/badge";
import { Price } from "@/components/v2/Price";
import type { Order } from "@/lib/types";

type StatusVariant = NonNullable<BadgeProps["variant"]>;

const VARIANT: Record<string, StatusVariant> = {
  DELIVERED: "success",
  COMPLETED: "success",
  PAID: "success",
  SHIPPED: "info",
  CANCELLED: "destructive",
  REJECTED: "destructive",
  FAILED: "destructive",
  DELIVERY_FAILED: "destructive",
};

const LABEL: Record<string, [string, string]> = {
  PENDING: ["قيد الانتظار", "Pending"],
  CONFIRMED: ["مؤكد", "Confirmed"],
  // Same words as the order page (lib/i18n/flows.ts order.status).
  PROCESSING: ["قيد التجهيز", "Preparing"],
  SHIPPED: ["تم الشحن", "Shipped"],
  DELIVERED: ["تم التسليم", "Delivered"],
  DELIVERY_FAILED: ["تعذّر التسليم", "Delivery failed"],
  COMPLETED: ["مكتمل", "Completed"],
  CANCELLED: ["ملغى", "Cancelled"],
};

export function orderStatusLabel(status: string, ar: boolean): string {
  const l = LABEL[status?.toUpperCase()];
  return l ? l[ar ? 0 : 1] : status;
}

interface OrderLine {
  item?: { name?: string | null; nameAr?: string | null; images?: string[] | null } | null;
}

export const orderLines = (order: Order): OrderLine[] => ((order.items ?? order.orderItems ?? []) as unknown as OrderLine[]);
export const orderRef = (order: Order): string => order.orderNumber || order.id.slice(-6).toUpperCase();

/** «كارت كنترول وقطعة أخرى»: said by what was bought; null when no line has a name. */
export function orderTitle(order: Order, ar: boolean): string | null {
  const lines = orderLines(order);
  const first = lines[0]?.item;
  const name = (ar ? first?.nameAr || first?.name : first?.name || first?.nameAr) || null;
  return name && lines.length > 1 ? `${name} ${more(lines.length - 1, ar)}` : name;
}

/** «وقطعة أخرى», «و3 قطع أخرى»: the products after the first. */
function more(n: number, ar: boolean): string {
  if (!ar) return `and ${n} more`;
  if (n === 1) return "وقطعة أخرى";
  if (n === 2) return "وقطعتان أخريان";
  return n <= 10 ? `و${n} قطع أخرى` : `و${n} قطعة أخرى`;
}

export function OrderRow({ order, locale }: { order: Order; locale: "ar" | "en" }) {
  const ar = locale === "ar";
  const lines = orderLines(order);
  const first = lines[0]?.item;
  const name = orderTitle(order, ar);
  const number = ar ? `طلب رقم ${orderRef(order)}` : `Order ${orderRef(order)}`;
  const status = (order.status || "").toUpperCase();
  const owes = status !== "CANCELLED" && order.depositStatus === "PENDING";
  return (
    <Link
      href={`/orders/${order.id}`}
      className="focus-ring press flex gap-3 rounded-lg bg-card p-3 shadow-1 transition-shadow hover:shadow-2 sm:items-center sm:gap-4 sm:p-4"
    >
      <ProductThumb src={first?.images?.[0]} sizes="64px" className="size-16 shrink-0 rounded-md" iconClassName="h-6 w-6" />
      <span className="flex min-w-0 flex-1 flex-col gap-1 sm:flex-row sm:items-center sm:gap-6">
        <span className="flex min-w-0 flex-1 flex-col gap-1">
          <span className="line-clamp-2 text-[15px] font-semibold leading-snug">{name ?? number}</span>
          <span className="text-[13px] text-muted-foreground">
            {name ? (
              <>
                {ar ? "طلب رقم" : "Order"} <bdi>{orderRef(order)}</bdi> ·{" "}
              </>
            ) : null}
            {order.createdAt ? new Intl.DateTimeFormat(ar ? "ar-EG-u-nu-latn" : "en-GB", { day: "numeric", month: "long", year: "numeric" }).format(new Date(order.createdAt)) : null}
          </span>
        </span>
        <span className="flex items-center justify-between gap-3 sm:gap-6">
          <Badge variant={owes ? "warning" : VARIANT[status] ?? "warning"}>{owes ? (ar ? "بانتظار التحويل" : "Transfer due") : orderStatusLabel(status, ar)}</Badge>
          <Price amount={order.total} currency={(order as { currency?: string }).currency ?? "EGP"} size="md" className="sm:min-w-28 sm:justify-end" />
        </span>
      </span>
    </Link>
  );
}
