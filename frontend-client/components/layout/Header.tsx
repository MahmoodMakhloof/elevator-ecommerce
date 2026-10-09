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
  Phone,
  FileText,
  LifeBuoy,
  ChevronDown,
  Building2,
  Boxes,
  BookOpen,
  Newspaper,
  Wrench,
  UserRound,
  Truck,
  X,
  Calculator,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { MontraLogo, MontraMark } from "@/components/brand/MontraLogo";
import { toast } from "react-hot-toast";
import { useAuthStore } from "@/lib/store/auth.store";
import { useCartStore } from "@/lib/store/cart.store";
import { useMounted } from "@/lib/hooks/useMounted";
import { useI18n } from "@/lib/i18n";
import { useSiteConfig } from "@/components/providers/site-config-provider";
import { cn } from "@/lib/utils";
import { CategoriesMenu } from "./CategoriesMenu";
import { HeaderSearch } from "./HeaderSearch";
import { MobileDrawer } from "./MobileDrawer";
import { UtilityBar } from "./UtilityBar";

/**
 * Storefront header. Three tiers on desktop:
 *
 *   utility strip  — contact, company pages, language, theme (scrolls away)
 *   main bar       — logo · search (scope + keyword) · favourites, cart, account
 *   navigation row — all-categories mega menu · sections · request-a-quote
 *
 * The main bar and the navigation row are one sticky block; its height is
 * published as `--header-h` in globals.css for anything else that sticks
 * under it. On phones the bar is the mark + "Montra" at the inline start, then
 * search, cart, account and the menu at the inline end; the search opens as
 * a sheet under the bar.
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

  const servicesLinks = [
    {
      href: "/services/installation",
      label: ar ? "تركيب أسانسير جديد" : "New installation",
      icon: Building2,
    },
    {
      href: "/services/maintenance",
      label: ar ? "الصيانة والإصلاح" : "Maintenance & repair",
      icon: Wrench,
    },
    {
      href: "/elevator-price-calculator",
      label: ar ? "حاسبة سعر الأسانسير" : "Elevator price calculator",
      icon: Calculator,
    },
    {
      href: "/studio",
      label: ar ? "استوديو الكبائن" : "Cabin Studio",
      icon: Boxes,
    },
  ];

  const navLinks = [
    { href: "/items", label: t.nav.items },
    { href: "/studio", label: ar ? "استوديو الكبائن" : "Cabin Studio" },
    { href: "/guides", label: ar ? "دليل الصيانة" : "Maintenance guides" },
    { href: "/blog", label: t.nav.blog },
    { href: "/rewards", label: t.loyalty.navLink },
    ...(user ? [{ href: "/projects", label: t.nav.projects }] : []),
  ];

  // The drawer's collapsed "company" group.
  const companyLinks = [
    { href: "/blog", label: t.nav.blog, icon: Newspaper },
    { href: "/guides", label: ar ? "دليل الصيانة" : "Maintenance Guides", icon: BookOpen },
    { href: "/how-it-works", label: t.nav.howItWorks, icon: FileText },
    { href: "/about", label: t.nav.about, icon: Building2 },
    { href: "/support", label: t.nav.support, icon: LifeBuoy },
  ];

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

  // "/" focuses the search box; on phones it opens the search sheet.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "/" || e.metaKey || e.ctrlKey || e.altKey) return;
      const el = e.target as HTMLElement | null;
      if (el?.closest("input, textarea, select, [contenteditable='true']")) return;
      e.preventDefault();
      if (window.matchMedia("(min-width: 1024px)").matches) {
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

  const isActive = (href: string) =>
    href === "/" ? pathname === "/" : pathname.startsWith(href);

  const firstName = (user?.name || "").trim().split(/\s+/)[0];
  const accountLine = ar ? "الحساب والطلبات" : "Account & orders";

  const iconBtn =
    "relative grid h-10 w-10 shrink-0 place-items-center rounded-lg text-foreground/80 transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";

  // Active section: a 2px electric rule at the bottom of the row.
  const navItem = (active: boolean) =>
    cn(
      "relative flex h-10 shrink-0 items-center gap-1 px-3 text-[13px] font-semibold transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring rounded-md",
      "after:absolute after:inset-x-3 after:bottom-0 after:h-0.5 after:rounded-full after:bg-electric after:transition-opacity",
      active
        ? "text-foreground after:opacity-100"
        : "text-foreground/70 after:opacity-0 hover:text-foreground",
    );

  const cartBadge = itemCount > 0 && (
    <span className="absolute -top-1 grid h-[18px] min-w-[18px] place-items-center rounded-full bg-electric px-1 text-[10px] font-bold leading-none text-electric-foreground ring-2 ring-background -end-1">
      {itemCount > 99 ? "99+" : itemCount}
    </span>
  );

  const accountMenu = user ? (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          data-testid="account-menu"
          aria-label={user.name || t.nav.profile}
          className="flex h-10 shrink-0 items-center gap-2.5 rounded-lg px-1.5 text-start transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring lg:pe-2.5"
        >
          <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-gradient-to-br from-electric to-primary text-xs font-bold text-primary-foreground">
            {(user.name || "U").charAt(0).toUpperCase()}
          </span>
          <span className="hidden min-w-0 leading-tight lg:block">
            <span className="block max-w-[8rem] truncate text-[11px] text-muted-foreground">
              {ar ? `أهلاً، ${firstName}` : `Hi, ${firstName}`}
            </span>
            <span className="flex items-center gap-1 text-[13px] font-semibold text-foreground">
              {accountLine}
              <ChevronDown className="h-3 w-3 text-muted-foreground" />
            </span>
          </span>
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-60">
        <div className="px-2 py-2">
          <p className="text-sm font-semibold">{user.name}</p>
          <p className="truncate text-xs text-muted-foreground" dir="ltr">
            {user.email}
          </p>
        </div>
        <DropdownMenuSeparator />
        <DropdownMenuItem asChild>
          <Link href="/orders">{t.nav.orders}</Link>
        </DropdownMenuItem>
        <DropdownMenuItem asChild>
          <Link href="/projects">{t.nav.projects}</Link>
        </DropdownMenuItem>
        <DropdownMenuItem asChild>
          <Link href="/service-requests">{ar ? "طلبات الخدمة" : "Service requests"}</Link>
        </DropdownMenuItem>
        <DropdownMenuItem asChild>
          <Link href="/maintenance">{ar ? "عقود الصيانة" : "Maintenance contracts"}</Link>
        </DropdownMenuItem>
        <DropdownMenuItem asChild>
          <Link href="/wallet">{t.nav.wallet}</Link>
        </DropdownMenuItem>
        <DropdownMenuItem asChild>
          <Link href="/favorites">{t.nav.favorites}</Link>
        </DropdownMenuItem>
        <DropdownMenuItem asChild>
          <Link href="/profile">{t.nav.profile}</Link>
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem onClick={handleLogout} className="text-destructive focus:text-destructive">
          <LogOut className="h-4 w-4 ltr:mr-2 rtl:ml-2" />
          {t.nav.logout}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  ) : (
    <>
      <Link
        href="/login"
        className="flex h-10 shrink-0 items-center gap-2.5 rounded-lg px-1.5 text-start transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring lg:pe-2.5"
      >
        <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-muted text-foreground/70">
          <UserRound className="h-[18px] w-[18px]" />
        </span>
        <span className="hidden leading-tight lg:block">
          <span className="block text-[11px] text-muted-foreground">{accountLine}</span>
          <span className="block text-[13px] font-semibold text-foreground">{t.nav.login}</span>
        </span>
      </Link>
      <Button
        size="sm"
        asChild
        className="hidden h-9 shrink-0 rounded-lg bg-electric px-4 font-semibold text-electric-foreground shadow-electric hover:bg-electric-hover lg:inline-flex"
      >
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
          {/* Phones: the mark + "Montra" at the inline start (as in the
              Cabin Studio bar), actions and the menu at the inline end.
              Tablets and up show the lockup and the inline search box. */}
          <div className="flex h-14 items-center gap-2 md:gap-4 lg:h-16 lg:gap-6">
            <Link
              href="/"
              aria-label="Montra"
              className="shrink-0 rounded-md outline-none transition-opacity hover:opacity-90 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
            >
              <span className="flex items-center gap-2 md:hidden">
                <MontraMark className="h-6" />
                <span className="text-base font-bold tracking-tight text-foreground">Montra</span>
              </span>
              <MontraLogo size="sm" className="hidden md:inline-flex lg:hidden" />
              <MontraLogo size="md" className="hidden lg:inline-flex" />
            </Link>

            <HeaderSearch
              ref={desktopSearchRef}
              className="mx-auto hidden max-w-2xl flex-1 md:flex"
            />

            <div className="ms-auto flex items-center gap-0.5 sm:gap-1 lg:ms-0">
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
                className={cn(iconBtn, "hidden sm:grid")}
              >
                <Heart className="h-5 w-5" />
              </Link>

              <Link href="/cart" aria-label={t.nav.cart} title={t.nav.cart} className={iconBtn}>
                <ShoppingCart className="h-5 w-5" />
                {cartBadge}
              </Link>

              <span aria-hidden className="mx-1 hidden h-6 w-px bg-border sm:block" />

              {sessionState === "unknown" ? (
                // Session not resolved yet: reserve the space instead of
                // flashing "Login" at a signed-in customer on every load.
                <span className="inline-block h-10 w-10 rounded-lg bg-muted/60 lg:w-36" aria-hidden />
              ) : (
                accountMenu
              )}

              <button
                type="button"
                ref={menuButtonRef}
                aria-label={ar ? "القائمة" : "Menu"}
                aria-expanded={mobileOpen}
                aria-haspopup="dialog"
                onClick={() => setMobileOpen(true)}
                className={cn(iconBtn, "-me-2 lg:hidden")}
              >
                <Menu className="h-5 w-5" />
              </button>
            </div>
          </div>

          {/* navigation row */}
          <nav
            aria-label={ar ? "أقسام الموقع" : "Site sections"}
            className="hidden h-10 items-center gap-1 border-t border-border/60 lg:flex"
          >
            <CategoriesMenu />
            <span aria-hidden className="mx-2 h-5 w-px bg-border" />
            {navLinks.slice(0, 1).map((link) => (
              <Link key={link.href} href={link.href} className={navItem(isActive(link.href))}>
                {link.label}
              </Link>
            ))}
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <button
                  type="button"
                  className={navItem(servicesLinks.some((l) => l.href.startsWith("/services") && isActive(l.href)))}
                >
                  {ar ? "خدماتنا" : "Services"}
                  <ChevronDown className="h-3.5 w-3.5 text-muted-foreground" />
                </button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="start" className="w-64 p-1.5">
                {servicesLinks.map((link) => (
                  <DropdownMenuItem key={link.href} asChild className="gap-2.5 py-2">
                    <Link href={link.href}>
                      <span className="grid h-7 w-7 place-items-center rounded-md bg-electric/10 text-electric">
                        <link.icon className="h-4 w-4" />
                      </span>
                      {link.label}
                    </Link>
                  </DropdownMenuItem>
                ))}
                {salesPhone ? (
                  <>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem asChild className="gap-2.5 py-2 text-muted-foreground">
                      <a href={`tel:${salesPhone.replace(/[^\d+]/g, "")}`}>
                        <Phone className="h-4 w-4" />
                        {ar ? "أو كلّمنا مباشرة" : "Or call us"}
                        <span dir="ltr" className="ms-auto text-xs font-semibold text-foreground">
                          {salesPhone}
                        </span>
                      </a>
                    </DropdownMenuItem>
                  </>
                ) : null}
              </DropdownMenuContent>
            </DropdownMenu>
            {navLinks.slice(1).map((link) => (
              <Link key={link.href} href={link.href} className={navItem(isActive(link.href))}>
                {link.label}
              </Link>
            ))}

            <div className="ms-auto flex items-center gap-4">
              <p className="hidden items-center gap-1.5 text-xs text-muted-foreground xl:flex">
                <Truck className="h-3.5 w-3.5" />
                {ar ? "توصيل لكل محافظات مصر" : "Delivery across Egypt"}
              </p>
              <Button
                variant="outline"
                size="sm"
                asChild
                className="h-8 rounded-lg px-3 text-[13px] font-semibold"
              >
                <Link href="/projects/new">
                  <FileText className="h-3.5 w-3.5" />
                  {ar ? "اطلب عرض سعر لمشروعك" : "Request a project quote"}
                </Link>
              </Button>
            </div>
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
          companyLinks={companyLinks}
          salesPhone={salesPhone}
        />
      )}
    </>
  );
}
