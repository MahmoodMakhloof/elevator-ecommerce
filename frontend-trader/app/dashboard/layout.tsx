"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import * as DialogPrimitive from "@radix-ui/react-dialog";
import { Lock, LogOut, Menu, MessageCircle, MoreHorizontal, X } from "lucide-react";
import { toast } from "react-hot-toast";

import { NotificationAlerts } from "@/components/NotificationAlerts";
import { AssistantWidget } from "@/components/assistant/AssistantWidget";
import { MontraMark } from "@/components/brand/MontraLogo";
import { LanguageSwitcher } from "@/components/layout/LanguageSwitcher";
import { ActingBar } from "@/components/shell/ActingBar";
import { NotificationBell } from "@/components/shell/NotificationBell";
import { ThemeToggle } from "@/components/shell/ThemeToggle";
import { NAV_GROUP_ORDER, getNavigation, hasStickyBar, isBlockedForRole, isNavItemActive, type NavItem } from "@/components/shell/nav-config";
import { EmptyState } from "@/components/portal";
import { Button } from "@/components/ui/button";
import { useBusinessRole } from "@/lib/business-role";
import { useAssistantCopy } from "@/lib/chat/copy";
import { openAssistant } from "@/lib/chat/open";
import { usePilot } from "@/lib/use-pilot";
import { interpolate, useI18n } from "@/lib/i18n";
import type { NavCounts } from "@/lib/nav-counts";
import { useNavCounts } from "@/lib/use-nav-counts";
import { useAuthStore } from "@/lib/store/auth.store";
import { cn } from "@/lib/utils";

export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const { isAuthenticated, canAccessDashboard, logout, user, portalRole, memberships, activeBusiness, setActiveBusiness } =
    useAuthStore();
  const { t } = useI18n();
  const assistant = useAssistantCopy();
  const [mobileOpen, setMobileOpen] = useState(false);
  // Team role (GET /business/me): trims the sidebar like the app's tabs.
  const teamRole = useBusinessRole();
  // Sections the admin closed for the pilot (docs/PILOT.md): hidden like the team-role ones.
  const pilot = usePilot();
  const counts = useNavCounts(isAuthenticated && canAccessDashboard());

  // AuthProvider owns the redirect once checkAuth() has resolved.
  if (!isAuthenticated || !canAccessDashboard()) {
    return null;
  }

  // Owners: their account role. Team members: the audience of the business they act for.
  const audience = portalRole() ?? undefined;
  const isMember = activeBusiness !== null;
  const navigation = getNavigation(audience, t, teamRole, isMember, pilot);
  // A hidden section or an owner-only page opened by URL: a clear note, never a page of 403s.
  const blocked = isBlockedForRole(pathname, audience, t, teamRole, isMember, pilot);
  // Phone tab bar: the daily destinations; hidden on pages with their own sticky action bar.
  const tabKeys = audience === "CABIN_MANUFACTURER" ? ["home", "inbox", "cabin-orders", "cabin-catalog"] : ["home", "inbox", "orders", "listings"];
  const tabItems = tabKeys.map((k) => navigation.find((i) => i.key === k)).filter((i): i is NavItem => !!i);
  const showTabBar = !hasStickyBar(pathname);
  const portalName = audience === "CABIN_MANUFACTURER" ? t.shell.portalCabin : t.shell.portalSupplier;

  const handleLogout = async () => {
    const serverEnded = logout();
    router.push("/login");
    if (await serverEnded) toast.success(t.shell.loggedOut);
    else toast.error(t.shell.logoutServerFailed);
  };

  const brand = (
    <Link href="/dashboard" className="flex items-center gap-2.5 rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
      <MontraMark className="h-8 w-8" />
      <span className="flex flex-col leading-tight">
        <span className="text-sm font-bold uppercase tracking-[0.14em] text-foreground">Montra</span>
        <span className="text-xs text-muted-foreground">{portalName}</span>
      </span>
    </Link>
  );

  const userCard = (
    <div className="flex items-center gap-3 rounded-md border border-border bg-surface px-3 py-2.5">
      <span
        aria-hidden="true"
        className="flex size-9 shrink-0 items-center justify-center rounded-full bg-accent text-sm font-semibold text-accent-foreground"
      >
        {(user?.name ?? "?").trim().charAt(0).toUpperCase()}
      </span>
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="truncate text-sm font-medium text-foreground">{user?.name}</span>
        <bdi dir="ltr" className="truncate text-start text-xs text-muted-foreground">{user?.email}</bdi>
      </span>
      <Button
        variant="ghost"
        size="icon-sm"
        onClick={handleLogout}
        aria-label={t.shell.logout}
        title={t.shell.logout}
        className="text-muted-foreground hover:bg-destructive-soft hover:text-destructive"
      >
        <LogOut className="rtl:rotate-180" aria-hidden="true" />
      </Button>
    </div>
  );

  // Team members see which business they act for, and pick another when they belong to several.
  const businessCard = activeBusiness ? (
    <div className="mb-2 flex flex-col gap-1.5 rounded-md border border-border bg-surface px-3 py-2.5">
      <span className="text-xs text-muted-foreground">
        {t.shell.actingFor} · {t.business.team.roles[activeBusiness.role]}
      </span>
      {memberships.length > 1 ? (
        <select
          value={activeBusiness.id}
          onChange={(e) => {
            setActiveBusiness(e.target.value);
            router.push("/dashboard");
          }}
          aria-label={t.shell.switchBusiness}
          className="min-h-11 w-full rounded-md border border-border bg-card px-2 text-sm font-medium text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          {memberships.map((m) => (
            <option key={m.id} value={m.id}>
              {m.companyName} · {t.business.team.roles[m.role]}
            </option>
          ))}
        </select>
      ) : (
        <span className="truncate text-sm font-medium text-foreground">{activeBusiness.companyName}</span>
      )}
    </div>
  ) : null;

  return (
    <div className="flex min-h-dvh bg-background">
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:fixed focus:start-4 focus:top-4 focus:z-[70] focus:rounded focus:bg-card focus:px-3 focus:py-2 focus:shadow-md"
      >
        {t.shell.skipToContent}
      </a>
      <NotificationAlerts />
      {/* «مساعد مونترا»: acts for this business within the member's role. */}
      <AssistantWidget />

      {/* Desktop sidebar */}
      <aside className="sticky top-0 hidden h-dvh w-64 shrink-0 flex-col border-e border-border bg-card lg:flex">
        <div className="flex h-16 items-center border-b border-border px-5">{brand}</div>
        <SidebarNav items={navigation} pathname={pathname} label={t.shell.mainNav} counts={counts} t={t} />
        <div className="border-t border-border p-3">
          {businessCard}
          {userCard}
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <ActingBar />
        {/* Top bar */}
        <header className="sticky top-0 z-40 flex h-16 items-center gap-2 border-b border-border bg-card/95 px-4 backdrop-blur supports-[backdrop-filter]:bg-card/80 sm:px-6">
          <DialogPrimitive.Root open={mobileOpen} onOpenChange={setMobileOpen}>
            <DialogPrimitive.Trigger asChild>
              <Button
                variant="ghost"
                size="icon-sm"
                className="-ms-2 lg:hidden"
                aria-label={t.common.openMenu}
              >
                <Menu aria-hidden="true" />
              </Button>
            </DialogPrimitive.Trigger>
            <DialogPrimitive.Portal>
              <DialogPrimitive.Overlay className="fixed inset-0 z-50 bg-foreground/40 data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0 lg:hidden" />
              <DialogPrimitive.Content className="fixed inset-y-0 start-0 z-50 flex w-[18rem] max-w-[85vw] flex-col border-e border-border bg-card shadow-lg data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0 lg:hidden">
                <DialogPrimitive.Title className="sr-only">{t.shell.mainNav}</DialogPrimitive.Title>
                <div className="flex h-16 items-center justify-between border-b border-border px-4">
                  {brand}
                  <DialogPrimitive.Close asChild>
                    <Button variant="ghost" size="icon-sm" aria-label={t.common.closeMenu}>
                      <X aria-hidden="true" />
                    </Button>
                  </DialogPrimitive.Close>
                </div>
                <SidebarNav
                  items={navigation}
                  pathname={pathname}
                  label={t.shell.mainNav}
                  counts={counts}
                  t={t}
                  onNavigate={() => setMobileOpen(false)}
                />
                <div className="border-t border-border p-3">
                  <div className="mb-2 flex items-center justify-between sm:hidden">
                    <LanguageSwitcher />
                    <ThemeToggle />
                  </div>
                  {businessCard}
                  {userCard}
                </div>
              </DialogPrimitive.Content>
            </DialogPrimitive.Portal>
          </DialogPrimitive.Root>

          <div className="lg:hidden">{brand}</div>

          <div className="ms-auto flex items-center gap-1">
            {/* Phones: language and appearance are in the menu; the assistant takes their place. */}
            <LanguageSwitcher className="hidden sm:inline-flex" />
            <span className="hidden sm:inline-flex">
              <ThemeToggle />
            </span>
            <Button
              variant="ghost"
              size="icon-sm"
              onClick={openAssistant}
              aria-label={assistant.open}
              title={assistant.open}
              className="text-muted-foreground hover:text-foreground lg:hidden"
            >
              <MessageCircle aria-hidden="true" />
            </Button>
            <NotificationBell />
          </div>
        </header>

        <main
          id="main"
          className={cn(
            "mx-auto w-full max-w-7xl flex-1 px-4 py-6 sm:px-6 md:py-8 lg:px-8",
            showTabBar && "max-lg:pb-[calc(5.5rem+env(safe-area-inset-bottom))]",
          )}
        >
          {blocked ? (
            <EmptyState
              icon={<Lock />}
              title={t.shell.roleBlockedTitle}
              description={t.shell.roleBlockedBody}
              action={
                <Button asChild variant="outline">
                  <Link href="/dashboard">{t.shell.backHome}</Link>
                </Button>
              }
            />
          ) : (
            children
          )}
        </main>
      </div>

      {showTabBar && tabItems.length > 0 ? (
        <nav
          aria-label={t.shell.tabBar}
          className="fixed inset-x-0 bottom-0 z-40 border-t border-border bg-card/95 pb-[env(safe-area-inset-bottom)] backdrop-blur supports-[backdrop-filter]:bg-card/80 lg:hidden"
        >
          <ul className="mx-auto flex max-w-xl items-stretch">
            {tabItems.map((item) => {
              const Icon = item.icon;
              const active = isNavItemActive(item, pathname);
              const n = counts[item.key];
              return (
                <li key={item.key} className="min-w-0 flex-1">
                  <Link
                    href={item.href}
                    aria-current={active ? "page" : undefined}
                    className={cn(
                      "relative flex min-h-14 flex-col items-center justify-center gap-0.5 px-1 text-xs font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                      active ? "text-primary" : "text-muted-foreground",
                    )}
                  >
                    <span className="relative">
                      <Icon className="size-5" aria-hidden="true" />
                      {n ? <CountBadge n={n} label={interpolate(t.shell.pending, { count: n })} className="absolute -top-1.5 -end-2.5" /> : null}
                    </span>
                    <span className="max-w-full truncate">{t.shell.tabShort[item.key] ?? item.label}</span>
                  </Link>
                </li>
              );
            })}
            <li className="min-w-0 flex-1">
              <button
                type="button"
                onClick={() => setMobileOpen(true)}
                className="flex min-h-14 w-full flex-col items-center justify-center gap-0.5 px-1 text-xs font-medium text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <MoreHorizontal className="size-5" aria-hidden="true" />
                <span>{t.shell.more}</span>
              </button>
            </li>
          </ul>
        </nav>
      ) : null}
    </div>
  );
}

function CountBadge({ n, label, className }: { n: number; label: string; className?: string }) {
  return (
    <span
      role="img"
      aria-label={label}
      className={cn(
        "inline-flex min-w-5 items-center justify-center rounded-full bg-primary px-1.5 text-xs font-semibold leading-5 text-primary-foreground",
        className,
      )}
    >
      {n > 99 ? "99+" : n}
    </span>
  );
}

function SidebarNav({
  items,
  pathname,
  label,
  counts,
  t,
  onNavigate,
}: {
  items: NavItem[];
  pathname: string | null;
  label: string;
  counts: NavCounts;
  t: ReturnType<typeof useI18n>["t"];
  onNavigate?: () => void;
}) {
  const renderItem = (item: NavItem) => {
    const Icon = item.icon;
    const active = isNavItemActive(item, pathname);
    const n = counts[item.key];
    return (
      <li key={item.key}>
        <Link
          href={item.href}
          aria-current={active ? "page" : undefined}
          onClick={onNavigate}
          className={cn(
            "flex items-center gap-3 rounded px-3 py-2.5 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
            active ? "bg-accent text-accent-foreground" : "text-muted-foreground hover:bg-muted hover:text-foreground",
          )}
        >
          <Icon className={cn("size-[18px] shrink-0", active && "text-primary")} aria-hidden="true" />
          <span className="min-w-0 flex-1 truncate">{item.label}</span>
          {n ? <CountBadge n={n} label={interpolate(t.shell.pending, { count: n })} /> : null}
        </Link>
      </li>
    );
  };
  const top = items.filter((i) => !i.group);
  return (
    <nav aria-label={label} className="flex-1 overflow-y-auto p-3">
      {top.length > 0 ? <ul className="flex flex-col gap-0.5">{top.map(renderItem)}</ul> : null}
      {NAV_GROUP_ORDER.map((g) => {
        const group = items.filter((i) => i.group === g);
        if (group.length === 0) return null;
        return (
          <div key={g} role="group" aria-label={t.shell.groups[g]} className="mt-4">
            <p className="m-0 px-3 pb-1 text-xs font-semibold text-muted-foreground">{t.shell.groups[g]}</p>
            <ul className="flex flex-col gap-0.5">{group.map(renderItem)}</ul>
          </div>
        );
      })}
    </nav>
  );
}
