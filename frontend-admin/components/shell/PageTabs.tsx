"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useMemo, useRef } from "react";
import { cn } from "@/lib/utils";
import { getNavItems, tabsFor } from "@/lib/nav/nav-config";
import { useAuthStore } from "@/lib/store/auth.store";
import { useNavBadges } from "./use-nav-badges";
import { WaitingCount } from "./WaitingCount";

/** Pages that belong together, on top of each of them (one menu entry, several tabs). */
export function PageTabs() {
  const pathname = usePathname();
  const { isSuperAdmin, staffRole } = useAuthStore();
  const superAdmin = isSuperAdmin();
  const role = staffRole();
  const tabs = useMemo(() => tabsFor(pathname, getNavItems(superAdmin, role)), [pathname, superAdmin, role]);
  const { waiting } = useNavBadges();

  // On a phone the bar scrolls sideways: keep the current tab in view.
  const current = useRef<HTMLAnchorElement>(null);
  useEffect(() => {
    // Braces: scrollIntoView returns a promise in current browsers, and an effect may only return its clean-up.
    void current.current?.scrollIntoView({ block: "nearest", inline: "center" });
  }, [pathname]);

  if (!tabs.length) return null;
  return (
    <nav aria-label="صفحات مرتبطة" className="-mx-4 mb-6 overflow-x-auto border-b border-border px-4 [scrollbar-width:none] sm:mx-0 sm:px-0 [&::-webkit-scrollbar]:hidden">
      <ul className="flex min-w-max gap-1">
        {tabs.map((t) => {
          const on = t.href === pathname;
          return (
            <li key={t.key}>
              <Link
                ref={on ? current : undefined}
                href={t.href}
                aria-current={on ? "page" : undefined}
                className={cn(
                  "-mb-px flex min-h-11 items-center gap-2 border-b-2 px-3 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring",
                  on ? "border-primary text-foreground" : "border-transparent text-muted-foreground hover:border-border-strong hover:text-foreground",
                )}
              >
                {t.tab ?? t.label}
                <WaitingCount count={waiting[t.href] ?? 0} />
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
