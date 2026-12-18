"use client";

/**
 * «طلباتي» is one hub (docs/UX_IA.md §1): store orders and quote requests were
 * two pages with the same title and no link between them (W-07). This segmented
 * switch sits at the top of both, so the tab bar's «طلباتي» reaches either.
 * Plain links: both URLs keep working and the browser back button behaves.
 */
import Link from "next/link";
import { useI18n } from "@/lib/i18n";
import { cn } from "@/lib/utils";

export function OrdersSwitch({ active }: { active: "orders" | "requests" }) {
  const { locale } = useI18n();
  const ar = locale === "ar";
  const items = [
    { key: "orders" as const, href: "/orders", label: ar ? "طلبات الشراء" : "Store orders" },
    { key: "requests" as const, href: "/market/requests", label: ar ? "طلبات عروض الأسعار" : "Quote requests" },
  ];
  return (
    <nav aria-label={ar ? "طلباتي" : "My orders"} className="mb-4 grid grid-cols-2 gap-1 rounded-lg bg-muted p-1">
      {items.map((it) => {
        const on = it.key === active;
        return (
          <Link
            key={it.key}
            href={it.href}
            aria-current={on ? "page" : undefined}
            className={cn(
              "focus-ring flex min-h-11 items-center justify-center rounded-md px-3 text-center text-sm font-semibold transition-colors",
              on ? "bg-card text-action-text shadow-1" : "text-muted-foreground hover:text-foreground",
            )}
          >
            {it.label}
          </Link>
        );
      })}
    </nav>
  );
}
