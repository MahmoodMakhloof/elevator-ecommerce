"use client";

/**
 * «طلباتي» is one hub (docs/UX_IA.md §1). Owner 2026-12-21: «طلباتي خلي فيها كل
 * انواع الطلبات» — «الكل» (/requests, where every «طلباتي» link goes) merges them,
 * and each kind has its own list behind this one row of tabs: quote requests, store
 * orders, technician and company requests, tenders, cabins and maintenance
 * contracts. Plain links:
 * every URL keeps working and the browser back button behaves. Sections closed in
 * the pilot are left out. Scrolls sideways on phones, with the current tab in view.
 */
import { useEffect, useRef } from "react";
import Link from "next/link";
import { usePilot } from "@/components/providers/site-config-provider";
import { isHrefOpen } from "@/lib/pilot";
import { proRole } from "@/lib/home/pro";
import { useI18n } from "@/lib/i18n";
import { useAuthStore } from "@/lib/store/auth.store";
import { cn } from "@/lib/utils";

export type OrdersTab = "all" | "requests" | "orders" | "jobs" | "tenders" | "cabins" | "contracts";

export function OrdersSwitch({ active }: { active: OrdersTab }) {
  const { locale } = useI18n();
  const pilot = usePilot();
  const ar = locale === "ar";
  const items: Array<{ key: OrdersTab; href: string; label: string }> = [
    { key: "all", href: "/requests", label: ar ? "الكل" : "All" },
    { key: "requests", href: "/market/requests", label: ar ? "عروض الأسعار" : "Quote requests" },
    { key: "orders", href: "/orders", label: ar ? "المشتريات" : "Store orders" },
    { key: "jobs", href: "/technicians/jobs", label: ar ? "الفنيون والشركات" : "Technicians & companies" },
    { key: "tenders", href: "/tenders", label: ar ? "المناقصات" : "Tenders" },
    { key: "cabins", href: "/cabin-orders", label: ar ? "الكبائن" : "Cabins" },
    { key: "contracts", href: "/technicians/contracts", label: ar ? "عقود الصيانة" : "Maintenance contracts" },
  ];
  // Maintenance contracts run between a company and a building: a technician has none (owner, 2026-12-21).
  const technician = useAuthStore((s) => proRole(s.user) === "TECHNICIAN");
  const shown = items.filter((it) => it.key === active || (isHrefOpen(pilot, it.href) && !(technician && it.key === "contracts")));

  // The current tab can be the last of seven: centre it on phones. Measured on screen, so it works in both directions.
  const nav = useRef<HTMLElement>(null);
  useEffect(() => {
    const row = nav.current;
    const tab = row?.querySelector('[aria-current="page"]');
    if (!row || !tab) return;
    const t = tab.getBoundingClientRect();
    const r = row.getBoundingClientRect();
    row.scrollBy({ left: t.left + t.width / 2 - (r.left + r.width / 2) });
  }, [active, locale, shown.length]);

  return (
    <nav ref={nav} aria-label={ar ? "طلباتي" : "My requests"} className="-mx-4 mb-4 overflow-x-auto px-4 [scrollbar-width:none] sm:mx-0 sm:px-0">
      <ul className="m-0 flex w-max list-none gap-2 p-0">
        {shown.map((it) => {
          const on = it.key === active;
          return (
            <li key={it.key}>
              <Link
                href={it.href}
                aria-current={on ? "page" : undefined}
                className={cn(
                  "focus-ring press flex min-h-11 items-center whitespace-nowrap rounded-full px-4 text-sm font-semibold transition-colors",
                  on ? "bg-ink text-ink-foreground" : "bg-card text-foreground shadow-1 hover:text-action-text",
                )}
              >
                {it.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
