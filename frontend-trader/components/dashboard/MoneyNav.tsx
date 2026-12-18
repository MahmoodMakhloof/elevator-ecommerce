"use client";

/**
 * One money story across the two pages that used to read as unrelated:
 * «الحساب مع المنصة» (order balance + dues invoices) and «فواتير مونترا»
 * (paid-service invoices, payable from the wallet). Rendered at the top of both.
 */

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useI18n } from "@/lib/i18n";
import { cn } from "@/lib/utils";

export function MoneyNav() {
  const { t } = useI18n();
  const pathname = usePathname() ?? "";
  const items = [
    { href: "/dashboard/balance", label: t.balance.moneyNavBalance },
    { href: "/dashboard/charges", label: t.balance.moneyNavCharges },
  ];

  return (
    <nav aria-label={t.balance.moneyNavLabel} className="flex flex-col gap-2 rounded-md border border-border bg-card px-4 py-3 shadow-sm">
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-sm font-semibold text-foreground">{t.balance.moneyNavLabel}</span>
        <span className="flex gap-1">
          {items.map((item) => {
            const active = pathname.startsWith(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "rounded-sm px-3 py-1.5 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                  active ? "bg-primary text-primary-foreground" : "bg-muted text-foreground/80 hover:bg-muted/70",
                )}
              >
                {item.label}
              </Link>
            );
          })}
        </span>
      </div>
      <p className="text-xs leading-relaxed text-muted-foreground">{t.balance.moneyNavHint}</p>
    </nav>
  );
}
