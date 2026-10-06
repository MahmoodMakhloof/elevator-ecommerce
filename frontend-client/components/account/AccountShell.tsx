"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  LayoutDashboard,
  Package,
  FileText,
  Box,
  Wrench,
  Wallet,
  Heart,
  LifeBuoy,
  UserRound,
  ArrowRight,
  type LucideIcon,
} from "lucide-react";
import { useAuthStore } from "@/lib/store/auth.store";
import { useMounted } from "@/lib/hooks/useMounted";
import { useI18n } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import {
  ACCOUNT_NAV,
  activeAccountItem,
  shouldShowAccountShell,
  type AccountIconKey,
} from "@/lib/navigation/account-nav";
import { pick } from "@/lib/navigation/site-nav";
import { InsideAccountShell } from "@/components/layout/PageContainer";

export const ACCOUNT_ICONS: Record<AccountIconKey, LucideIcon> = {
  overview: LayoutDashboard,
  orders: Package,
  projects: FileText,
  designs: Box,
  services: Wrench,
  wallet: Wallet,
  favorites: Heart,
  support: LifeBuoy,
  profile: UserRound,
};

/**
 * Shared chrome for every signed-in account page: sidebar on desktop, a
 * "back to my account" link on mobile, and section tabs (orders / services /
 * wallet). Logged-out visitors and focused flows (new project, new return,
 * new ticket, invoice/print) get the page bare — the shell never redirects;
 * each page keeps its own auth gate.
 *
 * The shell owns the padded container. It tells `PageContainer` (via the
 * `InsideAccountShell` context) when the chrome is on, so pages don't add a
 * second container and the content column isn't double-inset.
 *
 * `children` always sits at the same position in the tree; only the chrome
 * (sidebar, back link, tabs) and the wrappers' classes toggle. Auth resolves
 * after hydration, so returning bare `children` first and a wrapped tree later
 * would unmount and remount the whole page (lost state, refetch, layout jump).
 * For the same reason the context provider is always rendered; only its value
 * follows `show`.
 * While the shell is off the wrappers are `display: contents`, so the page
 * lays out exactly as if it were rendered bare.
 */
export function AccountShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname() ?? "";
  const { user } = useAuthStore();
  const mounted = useMounted();
  const { locale } = useI18n();
  const show = mounted && shouldShowAccountShell(pathname, !!user);

  const active = activeAccountItem(pathname);
  const isOverview = pathname === "/account";
  const accountLabel = locale === "ar" ? "حسابي" : "My account";

  return (
    <div className={show ? "container px-4 py-6 sm:px-6 md:py-10 lg:px-8" : "contents"}>
      <div className={show ? "lg:grid lg:grid-cols-[16rem_1fr] lg:gap-8" : "contents"}>
        {show ? (
          <nav aria-label={accountLabel} className="hidden lg:block">
            <ul className="sticky top-[calc(var(--header-h)+1.5rem)] space-y-1 rounded-md border border-border bg-card p-2">
              {ACCOUNT_NAV.map((item) => {
                const Icon = ACCOUNT_ICONS[item.icon];
                const on = active?.id === item.id;
                return (
                  <li key={item.id}>
                    <Link
                      href={item.href}
                      aria-current={on ? "page" : undefined}
                      className={cn(
                        "flex h-11 items-center gap-3 rounded px-3 text-small font-medium transition-colors",
                        on
                          ? "bg-accent text-accent-foreground"
                          : "text-muted-foreground hover:bg-muted hover:text-foreground"
                      )}
                    >
                      <Icon className="h-4 w-4" aria-hidden />
                      {pick(item.label, locale)}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </nav>
        ) : null}
        <div className={show ? "min-w-0" : "contents"}>
          {show && !isOverview ? (
            <Link
              href="/account"
              className="mb-4 inline-flex h-11 items-center gap-2 text-small font-medium text-muted-foreground hover:text-foreground lg:hidden"
            >
              <ArrowRight className="h-4 w-4 ltr:rotate-180" aria-hidden />
              {accountLabel}
            </Link>
          ) : null}
          {show && active?.tabs ? (
            <div className="-mx-4 mb-6 overflow-x-auto px-4 sm:mx-0 sm:px-0">
              <div role="tablist" className="inline-flex gap-1 rounded-md border border-border bg-surface p-1">
                {active.tabs.map((t) => {
                  const on = pathname === t.href || pathname.startsWith(t.href + "/");
                  return (
                    <Link
                      key={t.href}
                      href={t.href}
                      role="tab"
                      aria-selected={on}
                      className={cn(
                        "inline-flex h-10 items-center whitespace-nowrap rounded px-4 text-small font-medium",
                        on ? "bg-card text-foreground shadow-xs" : "text-muted-foreground hover:text-foreground"
                      )}
                    >
                      {pick(t.label, locale)}
                    </Link>
                  );
                })}
              </div>
            </div>
          ) : null}
          <InsideAccountShell.Provider value={show}>{children}</InsideAccountShell.Provider>
        </div>
      </div>
    </div>
  );
}
