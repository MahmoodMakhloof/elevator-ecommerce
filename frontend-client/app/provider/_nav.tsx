"use client";

/**
 * OWNER: agent "PROVIDERS". Navigation of the provider web dashboard
 * (/provider/*): jobs inbox, profile, subscription, reviews, tenders (built by
 * TENDERS at /provider/tenders) and the used market (/used). Rendered by
 * app/provider/layout.tsx so every /provider page, tenders included, shows it;
 * not for an account that cannot open them yet (ProviderGate asks to verify).
 */

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useMarket } from "@/components/market/shared";
import { isProvider } from "@/lib/home/pro";
import { useAuthStore } from "@/lib/store/auth.store";

const LINKS: Array<{ href: string; ar: string; en: string; exact?: boolean; companyOnly?: boolean }> = [
  { href: "/provider", ar: "الطلبات", en: "Jobs", exact: true },
  // Tenders and maintenance contracts are for companies (owner, 2026-12-21).
  { href: "/provider/tenders", ar: "المناقصات", en: "Tenders", companyOnly: true },
  { href: "/provider/contracts", ar: "عقود الصيانة", en: "Contracts", companyOnly: true },
  { href: "/provider/profile", ar: "ملفي", en: "My profile" },
  { href: "/provider/works", ar: "أعمال سابقة", en: "Past work" },
  { href: "/provider/reviews", ar: "التقييمات", en: "Reviews" },
  { href: "/provider/earnings", ar: "أرباحي", en: "Earnings" },
  { href: "/provider/subscription", ar: "الاشتراك", en: "Subscription" },
  { href: "/account/charges", ar: "فواتير مونترا", en: "Montra invoices" },
  { href: "/used", ar: "سوق المستعمل", en: "Used market" },
];

export function ProviderNav() {
  const { L } = useMarket();
  const path = usePathname() ?? "";
  const isCompany = useAuthStore((s) => s.user?.proType === "COMPANY");
  const locked = useAuthStore((s) => !!s.user && !isProvider(s.user));
  if (locked) return null;
  return (
    <nav aria-label={L("لوحة مقدّم الخدمة", "Provider dashboard")} className="border-b bg-card">
      <div className="mx-auto flex max-w-4xl gap-1 overflow-x-auto px-4 py-2">
        {LINKS.filter((l) => !l.companyOnly || isCompany).map((l) => {
          const active = l.exact ? path === l.href || path.startsWith("/provider/jobs") : path.startsWith(l.href);
          return (
            <Link
              key={l.href}
              href={l.href}
              aria-current={active ? "page" : undefined}
              className={`whitespace-nowrap rounded-md px-3 py-1.5 text-sm ${active ? "bg-primary text-primary-foreground" : "hover:bg-muted"}`}
            >
              {L(l.ar, l.en)}
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
