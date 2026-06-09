"use client";

import { useState, useEffect, FormEvent } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { motion, AnimatePresence } from "framer-motion";
import {
  ShoppingCart,
  User,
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
import { useI18n } from "@/lib/i18n";
import { LanguageSwitcher } from "./LanguageSwitcher";
import { cn } from "@/lib/utils";

export function Header() {
  const pathname = usePathname();
  const router = useRouter();
  const { user, logout } = useAuthStore();
  const { items } = useCartStore();
  const { t, locale } = useI18n();
  const [mounted, setMounted] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [query, setQuery] = useState("");

  const navLinks = [
    { href: "/", label: t.nav.home, icon: LayoutGrid },
    { href: "/items", label: t.nav.items, icon: Package },
    { href: "/how-it-works", label: t.nav.howItWorks, icon: FileText },
    ...(user ? [{ href: "/projects", label: t.nav.projects, icon: FileText }] : []),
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

  return (
    <header className="sticky top-0 z-50 border-b border-border bg-background/85 backdrop-blur-xl">
      {/* slim trust bar */}
      <div className="hidden border-b border-border/70 bg-surface md:block">
        <div className="container mx-auto flex h-9 items-center justify-between px-4 text-xs text-muted-foreground sm:px-6 lg:px-8">
          <p className="font-medium">{t.brand.tagline}</p>
          <div className="flex items-center gap-5">
            <span className="flex items-center gap-1.5">
              <span className="h-1.5 w-1.5 rounded-full bg-success" />
              {locale === "ar" ? "موردون معتمدون" : "Verified suppliers"}
            </span>
            <a href="tel:+201005551212" dir="ltr" className="hover:text-primary transition-colors">
              +20 100 555 1212
            </a>
          </div>
        </div>
      </div>

      <div className="container mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex h-16 items-center gap-3 lg:gap-6">
          <Link href="/" aria-label="Montra" className="shrink-0">
            <MontraLogo descriptor={t.brand.shortTagline} wordmarkClassName="text-xl" />
          </Link>

          {/* search */}
          <form onSubmit={handleSearch} className="relative hidden flex-1 lg:block">
            <Search className="pointer-events-none absolute top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground ltr:left-3.5 rtl:right-3.5" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={searchPlaceholder}
              aria-label={searchPlaceholder}
              className="h-10 w-full rounded-lg border border-border bg-surface text-sm outline-none transition-colors placeholder:text-muted-foreground focus:border-primary/50 focus:bg-card focus:ring-2 focus:ring-ring/30 ltr:pl-10 ltr:pr-4 rtl:pr-10 rtl:pl-4"
            />
          </form>

          {/* desktop nav */}
          <nav className="hidden items-center gap-1 md:flex lg:ms-auto">
            {navLinks.map((link) => (
              <Link
                key={link.href}
                href={link.href}
                className={cn(
                  "rounded-lg px-3 py-2 text-sm font-medium transition-colors",
                  isActive(link.href)
                    ? "bg-accent text-accent-foreground"
                    : "text-muted-foreground hover:bg-muted hover:text-foreground"
                )}
              >
                {link.label}
              </Link>
            ))}
          </nav>

          <div className="flex items-center gap-1 ms-auto md:ms-0">
            <LanguageSwitcher />

            <Button variant="ghost" size="icon" asChild className="hidden sm:inline-flex">
              <Link href="/favorites" aria-label={t.nav.favorites}>
                <Heart className="h-5 w-5" />
              </Link>
            </Button>

            <Button variant="ghost" size="icon" asChild className="relative">
              <Link href="/cart" aria-label={t.nav.cart}>
                <ShoppingCart className="h-5 w-5" />
                {itemCount > 0 && (
                  <Badge
                    variant="primary"
                    className="absolute -top-1 h-5 min-w-[1.25rem] justify-center px-1 text-[10px] ltr:-right-1 rtl:-left-1"
                  >
                    {itemCount}
                  </Badge>
                )}
              </Link>
            </Button>

            {user ? (
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button variant="outline" className="gap-2 ltr:pl-2.5 rtl:pr-2.5">
                    <span className="flex h-6 w-6 items-center justify-center rounded-full bg-accent text-xs font-bold text-accent-foreground">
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
                <Button asChild>
                  <Link href="/register">{t.nav.register}</Link>
                </Button>
              </div>
            )}

            <Button
              variant="ghost"
              size="icon"
              className="md:hidden"
              aria-label="Menu"
              onClick={() => setMobileOpen(true)}
            >
              <Menu className="h-5 w-5" />
            </Button>
          </div>
        </div>
      </div>

      {/* mobile drawer */}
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
              className="absolute inset-y-0 flex w-[84%] max-w-sm flex-col bg-card shadow-lg ltr:right-0 rtl:left-0"
            >
              <div className="flex items-center justify-between border-b border-border p-4">
                <MontraLogo descriptor={t.brand.shortTagline} />
                <Button variant="ghost" size="icon" onClick={() => setMobileOpen(false)} aria-label="Close">
                  <X className="h-5 w-5" />
                </Button>
              </div>

              <form onSubmit={handleSearch} className="relative border-b border-border p-4">
                <Search className="pointer-events-none absolute top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground ltr:left-7 rtl:right-7" />
                <input
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder={searchPlaceholder}
                  className="h-11 w-full rounded-lg border border-border bg-surface text-sm outline-none focus:border-primary/50 ltr:pl-10 ltr:pr-4 rtl:pr-10 rtl:pl-4"
                />
              </form>

              <nav className="flex-1 overflow-y-auto p-3">
                {[...navLinks,
                  { href: "/favorites", label: t.nav.favorites, icon: Heart },
                  { href: "/categories", label: t.nav.categories, icon: LayoutGrid },
                  { href: "/support", label: t.nav.support, icon: LifeBuoy },
                ].map((link) => {
                  const Icon = link.icon;
                  return (
                    <Link
                      key={link.href}
                      href={link.href}
                      className={cn(
                        "flex items-center justify-between rounded-lg px-3 py-3 text-sm font-medium transition-colors",
                        isActive(link.href)
                          ? "bg-accent text-accent-foreground"
                          : "text-foreground hover:bg-muted"
                      )}
                    >
                      <span className="flex items-center gap-3">
                        <Icon className="h-4.5 w-4.5 text-muted-foreground" />
                        {link.label}
                      </span>
                      <ChevronRight className="h-4 w-4 text-muted-foreground rtl:rotate-180" />
                    </Link>
                  );
                })}
              </nav>

              <div className="border-t border-border p-4">
                {user ? (
                  <Button variant="outline" className="w-full" onClick={handleLogout}>
                    <LogOut className="h-4 w-4 ltr:mr-2 rtl:ml-2" />
                    {t.nav.logout}
                  </Button>
                ) : (
                  <div className="grid grid-cols-2 gap-2">
                    <Button variant="outline" asChild>
                      <Link href="/login">{t.nav.login}</Link>
                    </Button>
                    <Button asChild>
                      <Link href="/register">{t.nav.register}</Link>
                    </Button>
                  </div>
                )}
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </header>
  );
}
