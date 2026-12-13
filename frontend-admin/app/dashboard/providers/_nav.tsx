"use client";

/** OWNER: agent "PROVIDERS". Sub-navigation of the services admin pages. */
import Link from "next/link";
import { usePathname } from "next/navigation";

const LINKS: Array<[string, string]> = [
  ["/dashboard/providers", "مقدّمو الخدمة"],
  ["/dashboard/providers/categories", "أقسام الخدمات"],
  ["/dashboard/providers/jobs", "طلبات الفنيين"],
  ["/dashboard/providers/instant", "الطلبات الفورية"],
  ["/dashboard/providers/contracts", "عقود الصيانة"],
  ["/dashboard/providers/subscriptions", "الاشتراكات"],
  ["/dashboard/providers/reviews", "التقييمات"],
  ["/dashboard/providers/reports", "البلاغات"],
  ["/dashboard/providers/settings", "المؤشرات والإعدادات"],
];

export function ServicesNav() {
  const path = usePathname();
  return (
    <nav className="flex flex-wrap gap-2 border-b pb-2" aria-label="خدمات الفنيين">
      {LINKS.map(([href, label]) => {
        const active = href === "/dashboard/providers" ? path === href : path?.startsWith(href);
        return (
          <Link key={href} href={href} className={`rounded px-3 py-1.5 text-sm ${active ? "bg-primary text-primary-foreground" : "hover:bg-muted"}`}>
            {label}
          </Link>
        );
      })}
    </nav>
  );
}
