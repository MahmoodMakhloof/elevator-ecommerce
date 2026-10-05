"use client";

import { useState, useEffect, useCallback, useRef } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  ShoppingCart,
  Menu,
  Heart,
  LogOut,
  Search,
  ChevronDown,
  UserRound,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { MontraLogo } from "@/components/brand/MontraLogo";
import { toast } from "react-hot-toast";
import { useAuthStore } from "@/lib/store/auth.store";
import { useCartStore } from "@/lib/store/cart.store";
import { useMounted } from "@/lib/hooks/useMounted";
import { useI18n } from "@/lib/i18n";
import { useSiteConfig } from "@/components/providers/site-config-provider";
import { MAIN_NAV, PRIMARY_CTA, pick, type NavGroup } from "@/lib/navigation/site-nav";
import { cn } from "@/lib/utils";
import { CategoriesMenu } from "./CategoriesMenu";
import { HeaderSearch } from "./HeaderSearch";
import { MobileDrawer } from "./MobileDrawer";
import { NAV_ICONS } from "./nav-icons";
import { UtilityBar } from "./UtilityBar";

/** The path part of a nav href (`/services/book?type=REPAIR` → `/services/book`). */
const hrefPath = (href: string) => href.split(/[?#]/)[0];

/**
 * Storefront header. Three tiers on desktop:
 *
 *   utility strip  — phone, WhatsApp, help, about, language, theme (scrolls away)
 *   main bar       — logo · search · favourites, cart, account · the one CTA
 *   navigation row — the six intent groups from `lib/navigation/site-nav`
 *
 * The main bar (h-16) and the navigation row (h-10) are one sticky block of
 * 6.5rem; on phones it is the h-14 main bar alone (3.5rem). Both heights are
 * published as `--header-h` in globals.css for anything that sticks under it.
 * Phones get menu · logo · search · cart · account; the search opens as a
 * sheet under the bar and everything else lives in the drawer.
 */
export function Header() {
  const pathname = usePathname();
  const router = useRouter();
  const { user, logout, sessionState } = useAuthStore();
  const { items } = useCartStore();
  const { t, locale } = useI18n();
  const salesPhone = useSiteConfig().contact.phonePrimary;
  const mounted = useMounted();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const menuButtonRef = useRef<HTMLButtonElement>(null);
  const searchButtonRef = useRef<HTMLButtonElement>(null);
  const desktopSearchRef = useRef<HTMLInputElement>(null);
  const closeMobile = useCallback(() => setMobileOpen(false), []);
  const closeSearch = useCallback(() => setSearchOpen(false), []);
  const ar = locale === "ar";

  // Navigating closes the drawer and the search sheet. Adjusting state
  // while rendering (the "previous prop" pattern) avoids a flash of the
  // old overlay on the new page that an effect would leave.
  const [lastPath, setLastPath] = useState(pathname);
  if (lastPath !== pathname) {
    setLastPath(pathname);
    setMobileOpen(false);
    setSearchOpen(false);
  }

  // Elevate the bar only once content scrolls under it.
  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 4);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  // "/" focuses the inline search box (tablets and up); on phones it opens
  // the search sheet.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "/" || e.metaKey || e.ctrlKey || e.altKey) return;
      const el = e.target as HTMLElement | null;
      if (el?.closest("input, textarea, select, [contenteditable='true']")) return;
      e.preventDefault();
      if (window.matchMedia("(min-width: 768px)").matches) {
        desktopSearchRef.current?.focus();
      } else {
        setSearchOpen(true);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  // Escape closes the mobile search sheet and hands focus back.
  useEffect(() => {
    if (!searchOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      setSearchOpen(false);
      searchButtonRef.current?.focus();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [searchOpen]);

  const itemCount = mounted
    ? items.reduce((count, cartItem) => count + cartItem.quantity, 0)
    : 0;

  const handleLogout = async () => {
    const serverEnded = logout();
    router.push("/");
    if (!(await serverEnded)) toast.error(t.nav.logoutServerFailed);
  };

  const isActive = (href: string) => {
    const path = hrefPath(href);
    return path === "/" ? pathname === "/" : pathname.startsWith(path);
  };

  // A group is active on its own page or on any page it links to.
  const groupActive = (group: NavGroup) =>
    isActive(group.href) ||
    group.links.some((l) => isActive(l.href)) ||
    (group.id === "parts" && isActive("/items"));

  const firstName = (user?.name || "").trim().split(/\s+/)[0];

  const iconBtn =
    "relative grid h-11 w-11 shrink-0 place-items-center rounded text-foreground/80 transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";

  // Active section: a 2px electric rule at the bottom of the row.
  const navItem = (active: boolean, open = false) =>
    cn(
      "relative flex h-10 shrink-0 items-center gap-1 rounded px-3 text-small font-semibold transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring",
      "after:absolute after:inset-x-3 after:bottom-0 after:h-0.5 after:rounded-full after:bg-electric after:transition-opacity",
      active || open
        ? "text-foreground"
        : "text-foreground/70 hover:text-foreground",
      active ? "after:opacity-100" : "after:opacity-0",
    );

  const chevron = (open = false) => (
    <ChevronDown
      aria-hidden
      className={cn(
        "h-3.5 w-3.5 text-muted-foreground transition-transform duration-200",
        open && "rotate-180",
      )}
    />
  );

  const cartBadge = itemCount > 0 && (
    <span className="absolute -end-0.5 top-0.5 grid h-4.5 min-w-4.5 place-items-center rounded-full bg-electric px-1 text-caption font-bold leading-none text-electric-foreground ring-2 ring-background">
      {itemCount > 99 ? "99+" : itemCount}
    </span>
  );

  const accountMenu = user ? (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          data-testid="account-menu"
          aria-label={user.name || (ar ? "حسابي" : "My account")}
          className="flex h-11 min-w-11 shrink-0 items-center justify-center gap-2.5 rounded text-start transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring lg:px-1.5 lg:pe-2.5"
        >
          <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-gradient-to-br from-electric to-primary text-caption font-bold text-primary-foreground">
            {(user.name || "U").charAt(0).toUpperCase()}
          </span>
          <span className="hidden min-w-0 leading-tight xl:block">
            <span className="block max-w-32 truncate text-caption text-muted-foreground">
              {ar ? `أهلاً، ${firstName}` : `Hi, ${firstName}`}
            </span>
            <span className="flex items-center gap-1 text-small font-semibold text-foreground">
              {ar ? "حسابي" : "My account"}
              {chevron()}
            </span>
          </span>
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-60">
        <div className="px-2 py-2">
          <p className="text-small font-semibold">{user.name}</p>
          <p className="truncate text-caption text-muted-foreground" dir="ltr">
            {user.email}
          </p>
        </div>
        <DropdownMenuSeparator />
        <DropdownMenuItem asChild className="py-2.5">
          <Link href="/account">{ar ? "نظرة عامة" : "Overview"}</Link>
        </DropdownMenuItem>
        <DropdownMenuItem asChild className="py-2.5">
          <Link href="/orders">{ar ? "طلباتي" : "My orders"}</Link>
        </DropdownMenuItem>
        <DropdownMenuItem asChild className="py-2.5">
          <Link href="/service-requests">{ar ? "خدماتي" : "My services"}</Link>
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem
          onClick={handleLogout}
          className="gap-2 py-2.5 text-destructive focus:text-destructive"
        >
          <LogOut className="h-4 w-4" />
          {t.nav.logout}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  ) : (
    <>
      <Link
        href="/login"
        aria-label={t.nav.login}
        className="flex h-11 min-w-11 shrink-0 items-center justify-center gap-2 rounded text-small font-semibold text-foreground transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring lg:px-3"
      >
        <UserRound className="h-5 w-5 text-foreground/80" />
        <span className="hidden lg:inline">{t.nav.login}</span>
      </Link>
      <Button variant="outline" asChild className="hidden h-10 shrink-0 xl:inline-flex">
        <Link href="/register">{t.nav.register}</Link>
      </Button>
    </>
  );

  return (
    <>
      <UtilityBar className="hidden lg:block" />

      <header
        className={cn(
          "sticky top-0 z-50 border-b bg-background transition-[border-color,box-shadow] duration-300",
          scrolled ? "border-border shadow-md" : "border-border/70",
        )}
      >
        {/* main bar */}
        <div className="container mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex h-14 items-center gap-1 md:gap-4 lg:h-16 lg:gap-6">
            <button
              type="button"
              ref={menuButtonRef}
              aria-label={ar ? "القائمة" : "Menu"}
              aria-expanded={mobileOpen}
              aria-haspopup="dialog"
              onClick={() => setMobileOpen(true)}
              className={cn(iconBtn, "-ms-2.5 lg:hidden")}
            >
              <Menu className="h-5 w-5" />
            </button>

            <Link
              href="/"
              aria-label={ar ? "مونترا — الرئيسية" : "Montra — home"}
              className="shrink-0 rounded outline-none transition-opacity hover:opacity-90 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
            >
              <MontraLogo size="sm" className="lg:hidden" />
              <MontraLogo size="md" className="hidden lg:inline-flex" />
            </Link>

            <HeaderSearch
              ref={desktopSearchRef}
              className="mx-auto hidden max-w-2xl flex-1 md:flex"
            />

            <div className="-me-2.5 ms-auto flex items-center gap-0.5 sm:gap-1 lg:me-0 lg:ms-0">
              <button
                type="button"
                ref={searchButtonRef}
                aria-label={t.common.search}
                aria-expanded={searchOpen}
                onClick={() => setSearchOpen((v) => !v)}
                className={cn(iconBtn, "md:hidden", searchOpen && "bg-muted text-foreground")}
              >
                {searchOpen ? <X className="h-5 w-5" /> : <Search className="h-5 w-5" />}
              </button>

              <Link
                href="/favorites"
                aria-label={t.nav.favorites}
                title={t.nav.favorites}
                className={cn(iconBtn, "hidden lg:grid")}
              >
                <Heart className="h-5 w-5" />
              </Link>

              <Link href="/cart" aria-label={t.nav.cart} title={t.nav.cart} className={iconBtn}>
                <ShoppingCart className="h-5 w-5" />
                {cartBadge}
              </Link>

              {sessionState === "unknown" ? (
                // Session not resolved yet: reserve the space instead of
                // flashing "Login" at a signed-in customer on every load.
                <span className="inline-block h-11 w-11 rounded bg-muted/60 lg:w-28" aria-hidden />
              ) : (
                accountMenu
              )}

              <Button variant="electric" asChild className="ms-2 hidden h-10 lg:inline-flex">
                <Link href={PRIMARY_CTA.href}>{pick(PRIMARY_CTA.label, locale)}</Link>
              </Button>
            </div>
          </div>

          {/* navigation row — the six intent groups */}
          <nav
            aria-label={ar ? "أقسام الموقع" : "Site sections"}
            className="hidden h-10 items-center gap-1 border-t border-border/60 lg:flex"
          >
            {MAIN_NAV.map((group) => {
              const label = pick(group.label, locale);
              const active = groupActive(group);

              if (group.links.length === 0) {
                return (
                  <Link
                    key={group.id}
                    href={group.href}
                    aria-current={active ? "page" : undefined}
                    className={navItem(active)}
                  >
                    {label}
                  </Link>
                );
              }

              // Spare parts keeps the photo mega menu of categories; brands
              // and prices ride in its footer strip.
              if (group.id === "parts") {
                return (
                  <CategoriesMenu
                    key={group.id}
                    label={label}
                    triggerClassName={(open) => cn(navItem(active, open), "[&>svg]:ms-0.5")}
                    extraLinks={group.links
                      .filter((l) => l.href !== "/categories")
                      .map((l) => ({
                        href: l.href,
                        label: pick(l.label, locale),
                        icon: NAV_ICONS[l.icon],
                      }))}
                  />
                );
              }

              return (
                <DropdownMenu key={group.id} modal={false}>
                  <DropdownMenuTrigger asChild>
                    <button type="button" className={cn(navItem(active), "group")}>
                      {label}
                      <ChevronDown
                        aria-hidden
                        className="h-3.5 w-3.5 text-muted-foreground transition-transform duration-200 group-data-[state=open]:rotate-180"
                      />
                    </button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="start" className="min-w-72 p-1.5">
                    {group.links.map((link) => {
                      const Icon = NAV_ICONS[link.icon];
                      return (
                        <DropdownMenuItem key={link.href} asChild className="items-start gap-3 py-2.5">
                          <Link href={link.href}>
                            <span className="grid h-8 w-8 shrink-0 place-items-center rounded bg-electric/10 text-electric">
                              <Icon className="h-4 w-4" />
                            </span>
                            <span className="min-w-0">
                              <span className="block text-small font-semibold text-foreground">
                                {pick(link.label, locale)}
                              </span>
                              {link.description && (
                                <span className="block text-caption text-muted-foreground">
                                  {pick(link.description, locale)}
                                </span>
                              )}
                            </span>
                          </Link>
                        </DropdownMenuItem>
                      );
                    })}
                  </DropdownMenuContent>
                </DropdownMenu>
              );
            })}
          </nav>
        </div>

        {/* phone search sheet (tablets and up have the box inline) */}
        {searchOpen && (
          <>
            <div
              aria-hidden
              onClick={closeSearch}
              className="fixed inset-x-0 bottom-0 top-[var(--header-h)] z-40 bg-foreground/30 md:hidden"
            />
            <div className="absolute inset-x-0 top-full z-50 border-b border-border bg-background p-3 shadow-lg md:hidden">
              <HeaderSearch id="header-search-mobile" autoFocus onSubmitted={closeSearch} />
            </div>
          </>
        )}
      </header>

      {mounted && (
        <MobileDrawer
          open={mobileOpen}
          onClose={closeMobile}
          returnFocusRef={menuButtonRef}
          user={user}
          sessionState={sessionState}
          onLogout={handleLogout}
          isActive={isActive}
          salesPhone={salesPhone}
        />
      )}
    </>
  );
}
