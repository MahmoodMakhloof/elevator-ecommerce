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
} from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Badge } from "@/components/ui/badge";
import { MontraLogo } from "@/components/brand/MontraLogo";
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
  const menuButtonRef = useRef<HTMLButtonElement>(null);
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

  const itemCount = mounted
    ? items.reduce((count, cartItem) => count + cartItem.quantity, 0)
    : 0;

  const handleLogout = () => {
    logout();
    router.push("/");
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

  return (
    <header className="sticky top-0 z-50 border-b border-border/80 bg-background/80 backdrop-blur-xl supports-[backdrop-filter]:bg-background/65">
      {/* slim trust bar */}
      <div className="hidden border-b border-border/60 bg-surface/80 md:block">
        <div className="container mx-auto flex h-9 items-center justify-between px-4 text-xs text-muted-foreground sm:px-6 lg:px-8">
          <p className="font-medium tracking-wide">{t.brand.tagline}</p>
          <div className="flex items-center gap-5">
            <span className="flex items-center gap-1.5">
              <span className="relative flex h-1.5 w-1.5">
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-success/60" />
                <span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-success" />
              </span>
              {locale === "ar" ? "موردون معتمدون" : "Verified suppliers"}
            </span>
            {salesPhone ? (
              <a
                href={`tel:${salesPhone.replace(/[^\d+]/g, "")}`}
                dir="ltr"
                className="font-medium transition-colors hover:text-primary"
              >
                {salesPhone}
              </a>
            ) : null}
          </div>
        </div>
      </div>

      <div className="container mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex h-16 items-center gap-3 lg:gap-6">
          <Link
            href="/"
            aria-label="Montra"
            className="shrink-0 rounded-md outline-none transition-opacity hover:opacity-90 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
          >
            <MontraLogo size="sm" />
          </Link>

          {/* search — faded out (not unmounted, so the nav doesn't shift)
              while the home hero's own search is on screen */}
          <form
            onSubmit={handleSearch}
            aria-hidden={hideSearch}
            className={cn(
              "group relative hidden flex-1 transition-opacity duration-300 lg:block",
              hideSearch && "pointer-events-none opacity-0",
            )}
          >
            <Search className="pointer-events-none absolute top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground transition-colors group-focus-within:text-electric ltr:left-3.5 rtl:right-3.5" />
            <input
              id="header-search"
              name="search"
              tabIndex={hideSearch ? -1 : undefined}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={searchPlaceholder}
              aria-label={searchPlaceholder}
              className="h-10 w-full rounded-full border border-border bg-surface text-sm shadow-xs outline-none transition-all duration-150 placeholder:text-muted-foreground focus:border-electric/50 focus:bg-card focus:shadow-sm focus:ring-2 focus:ring-ring/30 ltr:pl-10 ltr:pr-4 rtl:pr-10 rtl:pl-4"
            />
          </form>

          {/* desktop nav */}
          <nav className="hidden items-center gap-0.5 md:flex lg:ms-auto">
            {navLinksPrimary.map((link) => (
              <Link
                key={link.href}
                href={link.href}
                className={cn(
                  "relative rounded-full px-3.5 py-2 text-sm font-semibold transition-colors",
                  isActive(link.href)
                    ? "text-foreground"
                    : "text-muted-foreground hover:bg-muted hover:text-foreground",
                )}
              >
                {link.label}
                {isActive(link.href) && (
                  <motion.span
                    layoutId="nav-active"
                    transition={{ type: "spring", stiffness: 380, damping: 32 }}
                    className="absolute inset-x-3 -bottom-px h-0.5 rounded-full bg-electric"
                  />
                )}
              </Link>
            ))}
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <button
                  className={cn(
                    "flex items-center gap-1 rounded-full px-3.5 py-2 text-sm font-semibold transition-colors",
                    servicesLinks.some((l) => isActive(l.href))
                      ? "text-foreground"
                      : "text-muted-foreground hover:bg-muted hover:text-foreground",
                  )}
                >
                  {locale === "ar" ? "خدماتنا" : "Our services"}
                  <ChevronDown className="h-3.5 w-3.5" />
                </button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-56">
                {servicesLinks.map((link) => (
                  <DropdownMenuItem key={link.href} asChild>
                    <Link href={link.href}>{link.label}</Link>
                  </DropdownMenuItem>
                ))}
              </DropdownMenuContent>
            </DropdownMenu>
            {navLinksSecondary.map((link) => (
              <Link
                key={link.href}
                href={link.href}
                className={cn(
                  "relative rounded-full px-3.5 py-2 text-sm font-semibold transition-colors",
                  isActive(link.href)
                    ? "text-foreground"
                    : "text-muted-foreground hover:bg-muted hover:text-foreground",
                )}
              >
                {link.label}
                {isActive(link.href) && (
                  <motion.span
                    layoutId="nav-active"
                    transition={{ type: "spring", stiffness: 380, damping: 32 }}
                    className="absolute inset-x-3 -bottom-px h-0.5 rounded-full bg-electric"
                  />
                )}
              </Link>
            ))}
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <button
                  className={cn(
                    "flex items-center gap-1 rounded-full px-3.5 py-2 text-sm font-semibold transition-colors",
                    companyLinks.some((l) => isActive(l.href))
                      ? "text-foreground"
                      : "text-muted-foreground hover:bg-muted hover:text-foreground",
                  )}
                >
                  {t.nav.company}
                  <ChevronDown className="h-3.5 w-3.5" />
                </button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-48">
                {companyLinks.map((link) => (
                  <DropdownMenuItem key={link.href} asChild>
                    <Link href={link.href}>{link.label}</Link>
                  </DropdownMenuItem>
                ))}
              </DropdownMenuContent>
            </DropdownMenu>
          </nav>

          <div className="flex items-center gap-1 ms-auto md:ms-0">
            {/* hidden on small screens (the drawer has language/theme rows) to
                keep the action cluster from overflowing narrow viewports */}
            <LanguageSwitcher className="hidden sm:inline-flex" />

            <Button
              variant="ghost"
              size="icon"
              onClick={toggleTheme}
              aria-label={themeLabel}
              title={themeLabel}
              className="hidden text-muted-foreground hover:text-foreground sm:inline-flex"
            >
              {mounted && isDark ? (
                <Sun className="h-5 w-5" />
              ) : (
                <Moon className="h-5 w-5" />
              )}
            </Button>

            <Button
              variant="ghost"
              size="icon"
              asChild
              className="hidden text-muted-foreground hover:text-foreground sm:inline-flex"
            >
              <Link href="/favorites" aria-label={t.nav.favorites}>
                <Heart className="h-5 w-5" />
              </Link>
            </Button>

            <Button
              variant="ghost"
              size="icon"
              asChild
              className="relative text-muted-foreground hover:text-foreground"
            >
              <Link href="/cart" aria-label={t.nav.cart}>
                <ShoppingCart className="h-5 w-5" />
                {itemCount > 0 && (
                  <Badge
                    variant="primary"
                    className="absolute -top-1 h-5 min-w-[1.25rem] justify-center px-1 text-[10px] shadow-electric ltr:-right-1 rtl:-left-1"
                  >
                    {itemCount}
                  </Badge>
                )}
              </Link>
            </Button>

            {sessionState === "unknown" ? (
              // Session not resolved yet: reserve the space instead of flashing
              // "Login" at a signed-in customer on every page load.
              <span
                className="inline-block h-9 w-24 rounded-md bg-muted/50"
                aria-hidden
              />
            ) : user ? (
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button
                    variant="outline"
                    className="gap-2 ltr:pl-2.5 rtl:pr-2.5"
                  >
                    <span className="flex h-6 w-6 items-center justify-center rounded-full bg-electric/10 text-xs font-bold text-electric">
                      {(user.name || "U").charAt(0).toUpperCase()}
                    </span>
                    <span className="hidden max-w-[8rem] truncate text-sm font-medium sm:inline">
                      {user.name || t.nav.profile}
                    </span>
                  </Button>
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
              <div className="hidden items-center gap-2 sm:flex">
                <Button variant="ghost" asChild>
                  <Link href="/login">{t.nav.login}</Link>
                </Button>
                <Button
                  asChild
                  className="bg-electric text-electric-foreground shadow-electric hover:bg-electric-hover"
                >
                  <Link href="/register">{t.nav.register}</Link>
                </Button>
              </div>
            )}

            <Button
              variant="ghost"
              size="icon"
              className="text-muted-foreground hover:text-foreground md:hidden"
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
