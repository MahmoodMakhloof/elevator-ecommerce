"use client";

import { useState, useEffect, useCallback, useRef, FormEvent } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { motion } from "framer-motion";
import {
  ShoppingCart,
  Menu,
  Heart,
  LogOut,
  Search,
  Package,
  FileText,
  LifeBuoy,
  LayoutGrid,
  ChevronDown,
  Building2,
  Sun,
  Moon,
  Boxes,
  Gift,
  BookOpen,
  Newspaper,
  Wrench,
  Phone,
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
import { useHeroSearchStore } from "@/lib/store/heroSearch.store";
import { useTheme } from "@/lib/theme";
import { useI18n } from "@/lib/i18n";
import { useSiteConfig } from "@/components/providers/site-config-provider";
import { LanguageSwitcher } from "./LanguageSwitcher";
import { MobileDrawer } from "./MobileDrawer";
import { cn } from "@/lib/utils";

export function Header() {
  const pathname = usePathname();
  const router = useRouter();
  const { user, logout, sessionState } = useAuthStore();
  const { items } = useCartStore();
  const { toggle: toggleTheme, isDark } = useTheme();
  const { t, locale } = useI18n();
  const salesPhone = useSiteConfig().contact.phonePrimary;
  const [mounted, setMounted] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const menuButtonRef = useRef<HTMLButtonElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const closeMobile = useCallback(() => setMobileOpen(false), []);
  // Shared with the home hero: while its search is on screen we hide ours.
  const { query, setQuery, heroSearchVisible } = useHeroSearchStore();
  const hideSearch = pathname === "/" && heroSearchVisible;

  const navLinksPrimary = [
    { href: "/", label: t.nav.home, icon: LayoutGrid },
    { href: "/items", label: t.nav.items, icon: Package },
  ];

  const navLinksSecondary = [
    { href: "/rewards", label: t.loyalty.navLink, icon: Gift },
    ...(user
      ? [{ href: "/projects", label: t.nav.projects, icon: FileText }]
      : []),
  ];

  // The platform is supply + installation + maintenance + cabin design, not
  // just a parts store — "خدماتنا" groups them under one dropdown after /items.
  const servicesLinks = [
    {
      href: "/items",
      label: locale === "ar" ? "توريد قطع الغيار" : "Spare parts supply",
      icon: Package,
    },
    {
      href: "/services/installation",
      label: locale === "ar" ? "تركيب أسانسير" : "New installation",
      icon: Building2,
    },
    {
      href: "/services/maintenance",
      label: locale === "ar" ? "الصيانة والإصلاح" : "Maintenance & repair",
      icon: Wrench,
    },
    {
      href: "/design-cabin",
      label: locale === "ar" ? "صمّم كابينتك" : "Design your cabin",
      icon: Boxes,
    },
  ];

  const companyLinks = [
    { href: "/blog", label: t.nav.blog, icon: Newspaper },
    {
      href: "/guides",
      label: locale === "ar" ? "دليل الصيانة" : "Maintenance Guides",
      icon: BookOpen,
    },
    { href: "/how-it-works", label: t.nav.howItWorks, icon: FileText },
    { href: "/about", label: t.nav.about, icon: Building2 },
    { href: "/support", label: t.nav.support, icon: LifeBuoy },
  ];

  useEffect(() => setMounted(true), []);
  useEffect(() => setMobileOpen(false), [pathname]);

  // Elevate the bar only once content scrolls under it.
  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 4);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  // "/" jumps to whichever search is on screen (hero or header).
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "/" || e.metaKey || e.ctrlKey || e.altKey) return;
      const el = e.target as HTMLElement | null;
      if (el?.closest("input, textarea, select, [contenteditable='true']")) return;
      const target = hideSearch
        ? document.getElementById("home-hero-search")
        : window.matchMedia("(min-width: 1024px)").matches
          ? searchInputRef.current
          : null;
      if (!target) return;
      e.preventDefault();
      target.focus();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [hideSearch]);

  const itemCount = mounted
    ? items.reduce((count, cartItem) => count + cartItem.quantity, 0)
    : 0;

  const handleLogout = async () => {
    const serverEnded = logout();
    router.push("/");
    if (!(await serverEnded)) toast.error(t.nav.logoutServerFailed);
  };

  const handleSearch = (e: FormEvent) => {
    e.preventDefault();
    const q = query.trim();
    router.push(q ? `/items?search=${encodeURIComponent(q)}` : "/items");
    setMobileOpen(false);
  };

  const isActive = (href: string) =>
    href === "/" ? pathname === "/" : pathname.startsWith(href);

  const searchPlaceholder =
    locale === "ar"
      ? "ابحث عن قطع غيار المصاعد..."
      : "Search elevator parts...";

  const themeLabel = isDark
    ? locale === "ar"
      ? "الوضع الفاتح"
      : "Light mode"
    : locale === "ar"
      ? "الوضع الداكن"
      : "Dark mode";

  const navItem = (active: boolean) =>
    cn(
      "relative flex h-8 items-center gap-1 rounded-full px-3 text-[13px] font-semibold transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring",
      active ? "text-foreground" : "text-muted-foreground hover:text-foreground",
    );

  // The active pill slides between items (shared layoutId) and reads as a
  // raised chip on the muted track in both themes.
  const activePill = (
    <motion.span
      layoutId="nav-active"
      transition={{ type: "spring", stiffness: 420, damping: 34 }}
      className="absolute inset-0 -z-10 rounded-full bg-card shadow-sm ring-1 ring-border/70"
    />
  );

  const iconBtn = "h-9 w-9 rounded-full text-muted-foreground hover:bg-muted hover:text-foreground";

  return (
    <header
      className={cn(
        "sticky top-0 z-50 border-b backdrop-blur-xl transition-[background-color,border-color,box-shadow] duration-300",
        scrolled
          ? "border-border/80 bg-background/85 shadow-[0_1px_0_0_hsl(var(--border)/0.4),0_8px_24px_-12px_rgb(2_6_23/0.18)] supports-[backdrop-filter]:bg-background/70"
          : "border-transparent bg-background/95 supports-[backdrop-filter]:bg-background/80",
      )}
    >
      <div className="container mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex h-14 items-center gap-3 lg:gap-5">
          <Link
            href="/"
            aria-label="Montra"
            className="shrink-0 rounded-md outline-none transition-opacity hover:opacity-90 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
          >
            <MontraLogo size="sm" />
          </Link>

          {/* desktop nav — a quiet segmented track */}
          <nav className="isolate hidden items-center gap-0.5 rounded-full bg-muted/60 p-1 ring-1 ring-inset ring-border/50 md:flex">
            {navLinksPrimary.map((link) => (
              <Link key={link.href} href={link.href} className={navItem(isActive(link.href))}>
                {isActive(link.href) && activePill}
                {link.label}
              </Link>
            ))}
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <button className={navItem(servicesLinks.some((l) => l.href !== "/items" && isActive(l.href)))}>
                  {locale === "ar" ? "خدماتنا" : "Services"}
                  <ChevronDown className="h-3.5 w-3.5 opacity-60" />
                </button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="start" className="w-60 p-1.5">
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
              </DropdownMenuContent>
            </DropdownMenu>
            {navLinksSecondary.map((link) => (
              <Link key={link.href} href={link.href} className={navItem(isActive(link.href))}>
                {isActive(link.href) && activePill}
                {link.label}
              </Link>
            ))}
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <button className={navItem(companyLinks.some((l) => isActive(l.href)))}>
                  {t.nav.company}
                  <ChevronDown className="h-3.5 w-3.5 opacity-60" />
                </button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="start" className="w-52 p-1.5">
                {companyLinks.map((link) => (
                  <DropdownMenuItem key={link.href} asChild className="gap-2.5 py-2">
                    <Link href={link.href}>
                      <link.icon className="h-4 w-4 text-muted-foreground" />
                      {link.label}
                    </Link>
                  </DropdownMenuItem>
                ))}
                {salesPhone ? (
                  <>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem asChild className="gap-2.5 py-2">
                      <a href={`tel:${salesPhone.replace(/[^\d+]/g, "")}`}>
                        <Phone className="h-4 w-4 text-muted-foreground" />
                        <span dir="ltr">{salesPhone}</span>
                      </a>
                    </DropdownMenuItem>
                  </>
                ) : null}
              </DropdownMenuContent>
            </DropdownMenu>
          </nav>

          {/* search — faded out (not unmounted, so the row doesn't shift)
              while the home hero's own search is on screen */}
          <form
            onSubmit={handleSearch}
            role="search"
            aria-hidden={hideSearch}
            className={cn(
              "group relative ms-auto hidden w-full max-w-xs transition-opacity duration-300 lg:block xl:max-w-sm",
              hideSearch && "pointer-events-none opacity-0",
            )}
          >
            <Search className="pointer-events-none absolute top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground transition-colors group-focus-within:text-electric start-3" />
            <input
              ref={searchInputRef}
              id="header-search"
              name="search"
              type="search"
              tabIndex={hideSearch ? -1 : undefined}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={searchPlaceholder}
              aria-label={searchPlaceholder}
              aria-keyshortcuts="/"
              className="h-9 w-full rounded-full border border-border/80 bg-muted/50 text-[13px] outline-none transition-all duration-150 placeholder:text-muted-foreground hover:border-border-strong focus:border-electric/50 focus:bg-card focus:shadow-sm focus:ring-2 focus:ring-ring/30 ps-9 pe-9 [&::-webkit-search-cancel-button]:hidden"
            />
            <kbd className="pointer-events-none absolute top-1/2 grid h-5 min-w-5 -translate-y-1/2 place-items-center rounded border border-border bg-card px-1 font-mono text-[11px] text-muted-foreground transition-opacity group-focus-within:opacity-0 end-2.5">
              /
            </kbd>
          </form>

          <div className="flex items-center gap-0.5 ms-auto lg:ms-0">
            {/* preferences — hidden on phones (the drawer has these rows) */}
            <div className="hidden items-center sm:flex">
              <LanguageSwitcher className="h-9 rounded-full" />
              <Button
                variant="ghost"
                size="icon"
                onClick={toggleTheme}
                aria-label={themeLabel}
                title={themeLabel}
                className={iconBtn}
              >
                {mounted && isDark ? <Sun className="h-[18px] w-[18px]" /> : <Moon className="h-[18px] w-[18px]" />}
              </Button>
              <span aria-hidden className="mx-1.5 h-5 w-px bg-border" />
            </div>

            <Button variant="ghost" size="icon" asChild className={cn(iconBtn, "hidden sm:inline-flex")}>
              <Link href="/favorites" aria-label={t.nav.favorites} title={t.nav.favorites}>
                <Heart className="h-[18px] w-[18px]" />
              </Link>
            </Button>

            <Button variant="ghost" size="icon" asChild className={cn(iconBtn, "relative")}>
              <Link href="/cart" aria-label={t.nav.cart} title={t.nav.cart}>
                <ShoppingCart className="h-[18px] w-[18px]" />
                {itemCount > 0 && (
                  <span className="absolute -top-0.5 grid h-[18px] min-w-[18px] place-items-center rounded-full bg-electric px-1 text-[10px] font-bold leading-none text-electric-foreground ring-2 ring-background -end-0.5">
                    {itemCount > 99 ? "99+" : itemCount}
                  </span>
                )}
              </Link>
            </Button>

            {sessionState === "unknown" ? (
              // Session not resolved yet: reserve the space instead of flashing
              // "Login" at a signed-in customer on every page load.
              <span className="ms-1 inline-block h-9 w-9 rounded-full bg-muted/60 sm:w-24" aria-hidden />
            ) : user ? (
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <button
                    className="ms-1 flex h-9 items-center gap-2 rounded-full border border-border/80 bg-card p-0.5 text-sm font-medium outline-none transition-colors hover:border-border-strong focus-visible:ring-2 focus-visible:ring-ring sm:pe-3"
                    aria-label={user.name || t.nav.profile}
                  >
                    <span className="grid h-8 w-8 place-items-center rounded-full bg-gradient-to-br from-electric to-primary text-xs font-bold text-primary-foreground">
                      {(user.name || "U").charAt(0).toUpperCase()}
                    </span>
                    <span className="hidden max-w-[7rem] truncate sm:inline">
                      {user.name || t.nav.profile}
                    </span>
                  </button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-56">
                  <div className="px-2 py-2">
                    <p className="text-sm font-semibold">{user.name}</p>
                    <p className="truncate text-xs text-muted-foreground">
                      {user.email}
                    </p>
                  </div>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem asChild>
                    <Link href="/orders">{t.nav.orders}</Link>
                  </DropdownMenuItem>
                  <DropdownMenuItem asChild>
                    <Link href="/service-requests">
                      {locale === "ar" ? "طلبات الخدمة" : "Service requests"}
                    </Link>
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
                  <DropdownMenuItem
                    onClick={handleLogout}
                    className="text-destructive focus:text-destructive"
                  >
                    <LogOut className="h-4 w-4 ltr:mr-2 rtl:ml-2" />
                    {t.nav.logout}
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            ) : (
              <div className="ms-1 hidden items-center gap-1 sm:flex">
                <Button variant="ghost" size="sm" asChild className="rounded-full font-semibold">
                  <Link href="/login">{t.nav.login}</Link>
                </Button>
                <Button
                  size="sm"
                  asChild
                  className="rounded-full bg-electric px-4 font-semibold text-electric-foreground shadow-electric hover:bg-electric-hover"
                >
                  <Link href="/register">{t.nav.register}</Link>
                </Button>
              </div>
            )}

            <Button
              variant="ghost"
              size="icon"
              className={cn(iconBtn, "md:hidden")}
              ref={menuButtonRef}
              aria-label={locale === "ar" ? "القائمة" : "Menu"}
              aria-expanded={mobileOpen}
              aria-haspopup="dialog"
              onClick={() => setMobileOpen(true)}
            >
              <Menu className="h-5 w-5" />
            </Button>
          </div>
        </div>
      </div>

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
    </header>
  );
}
