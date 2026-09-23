"use client";

import { useState, useEffect, FormEvent } from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { motion, AnimatePresence } from "framer-motion";
import {
  ShoppingCart,
  Menu,
  Heart,
  LogOut,
  Search,
  X,
  Package,
  FileText,
  LifeBuoy,
  LayoutGrid,
  ChevronRight,
  ChevronDown,
  Building2,
  Sun,
  Moon,
  Boxes,
  Languages,
  Gift,
  Wallet,
  BookOpen,
  Newspaper,
  Wrench,
  ClipboardList,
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
import { useTheme } from "@/lib/theme";
import { useI18n } from "@/lib/i18n";
import { useSiteConfig } from "@/components/providers/site-config-provider";
import { LanguageSwitcher } from "./LanguageSwitcher";
import { cn } from "@/lib/utils";

export function Header() {
  const pathname = usePathname();
  const router = useRouter();
  const { user, logout, sessionState } = useAuthStore();
  const { items } = useCartStore();
  const { toggle: toggleTheme, isDark } = useTheme();
  const { t, locale, setLocale } = useI18n();
  const salesPhone = useSiteConfig().contact.phonePrimary;
  const [mounted, setMounted] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [query, setQuery] = useState("");

  const navLinksPrimary = [
    { href: "/", label: t.nav.home, icon: LayoutGrid },
    { href: "/items", label: t.nav.items, icon: Package },
  ];

  const navLinksSecondary = [
    { href: "/design-cabin", label: locale === "ar" ? "صمّم كابينتك" : "Design your cabin", icon: Boxes },
    { href: "/rewards", label: t.loyalty.navLink, icon: Gift },
    ...(user ? [{ href: "/projects", label: t.nav.projects, icon: FileText }] : []),
  ];

  // The platform is supply + installation + maintenance, not just a parts
  // store — "خدماتنا" groups all three under one dropdown right after /items.
  const servicesLinks = [
    { href: "/items", label: locale === "ar" ? "توريد قطع الغيار" : "Spare parts supply", icon: Package },
    { href: "/services/installation", label: locale === "ar" ? "تركيب أسانسير" : "New installation", icon: Building2 },
    { href: "/services/maintenance", label: locale === "ar" ? "الصيانة والإصلاح" : "Maintenance & repair", icon: Wrench },
  ];

  const companyLinks = [
    { href: "/blog", label: t.nav.blog, icon: Newspaper },
    { href: "/guides", label: locale === "ar" ? "دليل الصيانة" : "Maintenance Guides", icon: BookOpen },
    { href: "/how-it-works", label: t.nav.howItWorks, icon: FileText },
    { href: "/about", label: t.nav.about, icon: Building2 },
    { href: "/support", label: t.nav.support, icon: LifeBuoy },
  ];

  const mobileGroups = [
    {
      label: locale === "ar" ? "التسوق" : "Shop",
      links: [
        { href: "/", label: t.nav.home, icon: LayoutGrid },
        { href: "/items", label: t.nav.items, icon: Package },
        { href: "/categories", label: t.nav.categories, icon: LayoutGrid },
        { href: "/design-cabin", label: locale === "ar" ? "صمّم كابينتك" : "Design your cabin", icon: Boxes },
        { href: "/rewards", label: t.loyalty.navLink, icon: Gift },
      ],
    },
    { label: locale === "ar" ? "خدماتنا" : "Our services", links: servicesLinks },
    {
      label: locale === "ar" ? "أعمالي" : "My work",
      links: user
        ? [
            { href: "/projects", label: t.nav.projects, icon: FileText },
            { href: "/orders", label: t.nav.orders, icon: Package },
            { href: "/service-requests", label: locale === "ar" ? "طلبات الخدمة" : "Service requests", icon: ClipboardList },
            { href: "/wallet", label: t.nav.wallet, icon: Wallet },
            { href: "/favorites", label: t.nav.favorites, icon: Heart },
          ]
        : [{ href: "/favorites", label: t.nav.favorites, icon: Heart }],
    },
    { label: t.nav.company, links: companyLinks },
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
    locale === "ar" ? "ابحث عن قطع غيار المصاعد..." : "Search elevator parts...";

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

          {/* search */}
          <form onSubmit={handleSearch} className="group relative hidden flex-1 lg:block">
            <Search className="pointer-events-none absolute top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground transition-colors group-focus-within:text-electric ltr:left-3.5 rtl:right-3.5" />
            <input
              id="header-search"
              name="search"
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
                    : "text-muted-foreground hover:bg-muted hover:text-foreground"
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
                      : "text-muted-foreground hover:bg-muted hover:text-foreground"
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
                    : "text-muted-foreground hover:bg-muted hover:text-foreground"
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
                      : "text-muted-foreground hover:bg-muted hover:text-foreground"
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
              <span className="inline-block h-9 w-24 rounded-md bg-muted/50" aria-hidden />
            ) : user ? (
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button variant="outline" className="gap-2 ltr:pl-2.5 rtl:pr-2.5">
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
                    <p className="truncate text-xs text-muted-foreground">{user.email}</p>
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
                <Button asChild className="bg-electric text-electric-foreground shadow-electric hover:bg-electric-hover">
                  <Link href="/register">{t.nav.register}</Link>
                </Button>
              </div>
            )}

            <Button
              variant="ghost"
              size="icon"
              className="text-muted-foreground hover:text-foreground md:hidden"
              aria-label="Menu"
              onClick={() => setMobileOpen(true)}
            >
              <Menu className="h-5 w-5" />
            </Button>
          </div>
        </div>
      </div>

      {/* mobile drawer — portaled to <body>: the header's backdrop-filter creates
          a containing block that would otherwise trap the fixed overlay */}
      {mounted &&
        createPortal(
          <AnimatePresence>
            {mobileOpen && (
          <motion.div
            className="fixed inset-0 z-[60] md:hidden"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
          >
            <div
              className="absolute inset-0 bg-foreground/40 backdrop-blur-sm"
              onClick={() => setMobileOpen(false)}
            />
            <motion.div
              initial={{ x: locale === "ar" ? "-100%" : "100%" }}
              animate={{ x: 0 }}
              exit={{ x: locale === "ar" ? "-100%" : "100%" }}
              transition={{ type: "tween", duration: 0.25, ease: "easeOut" }}
              className="absolute inset-y-0 flex w-[84%] max-w-sm flex-col border-border bg-card shadow-lg ltr:right-0 ltr:border-s rtl:left-0 rtl:border-e"
            >
              <div className="flex items-center justify-between border-b border-border p-4">
                <MontraLogo size="sm" />
                <Button
                  variant="ghost"
                  size="icon"
                  onClick={() => setMobileOpen(false)}
                  aria-label={t.common.close}
                >
                  <X className="h-5 w-5" />
                </Button>
              </div>

              <form onSubmit={handleSearch} className="group relative border-b border-border p-4">
                <Search className="pointer-events-none absolute top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground transition-colors group-focus-within:text-electric ltr:left-7 rtl:right-7" />
                <input
                  id="header-search-mobile"
                  name="search"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder={searchPlaceholder}
                  aria-label={searchPlaceholder}
                  className="h-11 w-full rounded-full border border-border bg-surface text-sm shadow-xs outline-none transition-all duration-150 placeholder:text-muted-foreground focus:border-electric/50 focus:bg-card focus:ring-2 focus:ring-ring/30 ltr:pl-10 ltr:pr-4 rtl:pr-10 rtl:pl-4"
                />
              </form>

              <nav className="flex-1 overflow-y-auto p-3">
                {mobileGroups.map((group, groupIndex) => (
                  <div key={group.label}>
                    <p
                      className={cn(
                        "px-3 pb-1 text-xs font-semibold uppercase tracking-wider text-muted-foreground",
                        groupIndex === 0 ? "pt-1" : "pt-4"
                      )}
                    >
                      {group.label}
                    </p>
                    {group.links.map((link) => {
                      const Icon = link.icon;
                      const active = isActive(link.href);
                      return (
                        <Link
                          key={link.href}
                          href={link.href}
                          className={cn(
                            "flex items-center justify-between rounded-lg px-3 py-3 text-sm font-semibold transition-colors",
                            active
                              ? "bg-accent text-accent-foreground"
                              : "text-foreground hover:bg-muted"
                          )}
                        >
                          <span className="flex items-center gap-3">
                            <Icon
                              className={cn(
                                "h-4.5 w-4.5",
                                active ? "text-electric" : "text-muted-foreground"
                              )}
                            />
                            {link.label}
                          </span>
                          <ChevronRight className="h-4 w-4 text-muted-foreground rtl:rotate-180" />
                        </Link>
                      );
                    })}
                  </div>
                ))}
              </nav>

              <div className="space-y-3 border-t border-border p-4">
                <button
                  type="button"
                  onClick={() => setLocale(locale === "ar" ? "en" : "ar")}
                  className="flex w-full items-center justify-between rounded-lg border border-border bg-surface px-3 py-2.5 text-sm font-semibold text-foreground transition-colors hover:bg-muted"
                >
                  <span className="flex items-center gap-3">
                    <Languages className="h-4.5 w-4.5 text-muted-foreground" />
                    {locale === "ar" ? "English" : "العربية"}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={toggleTheme}
                  className="flex w-full items-center justify-between rounded-lg border border-border bg-surface px-3 py-2.5 text-sm font-semibold text-foreground transition-colors hover:bg-muted"
                >
                  <span className="flex items-center gap-3">
                    {mounted && isDark ? (
                      <Sun className="h-4.5 w-4.5 text-warning" />
                    ) : (
                      <Moon className="h-4.5 w-4.5 text-muted-foreground" />
                    )}
                    {themeLabel}
                  </span>
                </button>

                {sessionState === "unknown" ? null : user ? (
                  <Button variant="outline" className="w-full" onClick={handleLogout}>
                    <LogOut className="h-4 w-4 ltr:mr-2 rtl:ml-2" />
                    {t.nav.logout}
                  </Button>
                ) : (
                  <div className="grid grid-cols-2 gap-2">
                    <Button variant="outline" asChild>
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
              </div>
            </motion.div>
          </motion.div>
            )}
          </AnimatePresence>,
          document.body
        )}
    </header>
  );
}
