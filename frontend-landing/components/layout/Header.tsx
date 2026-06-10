"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { usePathname } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import { Menu, Moon, Phone, Sun, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { getCompanySettingsByKeys } from "@/lib/api";
import { useI18n } from "@/lib/i18n/context";
import { useTheme } from "@/lib/theme";
import { LanguageSwitcher } from "@/components/LanguageSwitcher";

const navigationLinks = [
  { href: "/", labelKey: "home" },
  { href: "#services", labelKey: "services" },
  { href: "#items", labelKey: "items" },
  { href: "#portfolio", labelKey: "portfolio" },
  { href: "#contact", labelKey: "contact" },
];

export function Header() {
  const pathname = usePathname();
  const { t, locale } = useI18n();
  const { toggle, isDark } = useTheme();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [branding, setBranding] = useState({
    name: "مونترا",
    tagline: "للمصاعد",
    logo: "/images/logo.png",
  });

  useEffect(() => {
    const loadBranding = async () => {
      try {
        const res = await getCompanySettingsByKeys([
          "company.name",
          "company.tagline",
          "company.logo",
        ]);

        const map: Record<string, string> = {};
        res.forEach((s) => (map[s.key] = s.value ?? ""));

        setBranding({
          name: map["company.name"] || "مونترا",
          tagline: map["company.tagline"] || "للمصاعد",
          logo: map["company.logo"] || "/images/logo.png",
        });
      } catch (error) {
        console.error("Error loading branding:", error);
      }
    };
    loadBranding();
  }, []);

  // Lock body scroll while the mobile menu is open.
  useEffect(() => {
    if (mobileOpen) {
      const prev = document.body.style.overflow;
      document.body.style.overflow = "hidden";
      return () => {
        document.body.style.overflow = prev;
      };
    }
  }, [mobileOpen]);

  const handleNavClick = (
    e: React.MouseEvent<HTMLAnchorElement>,
    href: string
  ) => {
    if (href.startsWith("#")) {
      e.preventDefault();
      const element = document.querySelector(href);
      if (element) {
        window.scrollTo({
          top: element.getBoundingClientRect().top + window.scrollY - 80,
          behavior: "smooth",
        });
      }
    }
    setMobileOpen(false);
  };

  const themeToggleLabel = isDark
    ? locale === "ar"
      ? "تفعيل الوضع الفاتح"
      : "Switch to light mode"
    : locale === "ar"
    ? "تفعيل الوضع الداكن"
    : "Switch to dark mode";

  const menuLabel = locale === "ar" ? "القائمة" : "Menu";
  const closeLabel = locale === "ar" ? "إغلاق القائمة" : "Close menu";

  const Logo = (
    <Link
      href="/"
      onClick={() => setMobileOpen(false)}
      className="group flex items-center gap-3 transition-opacity hover:opacity-90"
    >
      <div className="relative h-11 w-11 overflow-hidden rounded-md border border-border bg-card shadow-xs">
        <Image
          src={branding.logo}
          alt={branding.name}
          fill
          priority
          className="object-contain p-1"
          unoptimized
        />
      </div>
      <div className="flex flex-col border-e border-border pe-3 leading-tight">
        <span className="text-lg font-bold uppercase tracking-tight text-foreground">
          {branding.name}
        </span>
        <span className="text-[10px] font-bold uppercase tracking-widest text-electric opacity-90">
          {branding.tagline}
        </span>
      </div>
    </Link>
  );

  return (
    <header className="fixed inset-x-0 top-0 z-[100] flex h-20 items-center border-b border-border bg-background/80 font-arabic backdrop-blur-xl supports-[backdrop-filter]:bg-background/65">
      <div className="container-custom flex w-full items-center justify-between">
        {/* Branding */}
        {Logo}

        {/* Navigation */}
        <nav className="hidden items-center gap-1 lg:flex">
          {navigationLinks.map((link) => {
            const active = pathname === link.href;
            return (
              <Link
                key={link.href}
                href={link.href}
                onClick={(e) => handleNavClick(e, link.href)}
                className={cn(
                  "relative rounded-full px-4 py-2 text-sm font-semibold transition-colors duration-200",
                  active
                    ? "bg-accent text-accent-foreground"
                    : "text-muted-foreground hover:bg-muted hover:text-foreground"
                )}
              >
                {t.nav[link.labelKey as keyof typeof t.nav]}
              </Link>
            );
          })}
        </nav>

        {/* Actions */}
        <div className="flex items-center gap-2">
          <LanguageSwitcher />

          {/* Theme toggle */}
          <Button
            variant="ghost"
            size="icon"
            onClick={toggle}
            aria-label={themeToggleLabel}
            title={themeToggleLabel}
            className="rounded-full text-muted-foreground hover:text-foreground"
          >
            {isDark ? (
              <Sun className="h-5 w-5" />
            ) : (
              <Moon className="h-5 w-5" />
            )}
          </Button>

          <a
            href="tel:01016180477"
            dir="ltr"
            className="hidden items-center gap-2 rounded-full border border-electric/25 bg-electric/10 px-5 py-2 font-sans text-sm font-bold text-electric shadow-xs transition-all duration-200 hover:bg-electric hover:text-electric-foreground hover:shadow-electric sm:flex"
          >
            <Phone className="h-4 w-4" />
            <span>01016180477</span>
          </a>

          {/* Mobile menu trigger */}
          <Button
            variant="ghost"
            size="icon"
            onClick={() => setMobileOpen((v) => !v)}
            aria-label={mobileOpen ? closeLabel : menuLabel}
            aria-expanded={mobileOpen}
            className="rounded-full text-foreground lg:hidden"
          >
            {mobileOpen ? (
              <X className="h-6 w-6" />
            ) : (
              <Menu className="h-6 w-6" />
            )}
          </Button>
        </div>
      </div>

      {/* Mobile menu */}
      <AnimatePresence>
        {mobileOpen && (
          <>
            <motion.div
              key="backdrop"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.2 }}
              onClick={() => setMobileOpen(false)}
              className="fixed inset-0 top-20 z-[90] bg-foreground/20 backdrop-blur-sm lg:hidden"
            />
            <motion.div
              key="panel"
              initial={{ opacity: 0, y: -8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              transition={{ duration: 0.25, ease: "easeOut" }}
              className="fixed inset-x-0 top-20 z-[95] border-b border-border bg-card/95 shadow-lg backdrop-blur-xl lg:hidden"
            >
              <nav className="container-custom flex flex-col gap-1 py-4">
                {navigationLinks.map((link) => {
                  const active = pathname === link.href;
                  return (
                    <Link
                      key={link.href}
                      href={link.href}
                      onClick={(e) => handleNavClick(e, link.href)}
                      className={cn(
                        "rounded-md px-4 py-3 text-base font-semibold transition-colors",
                        active
                          ? "bg-accent text-accent-foreground"
                          : "text-muted-foreground hover:bg-muted hover:text-foreground"
                      )}
                    >
                      {t.nav[link.labelKey as keyof typeof t.nav]}
                    </Link>
                  );
                })}

                <a
                  href="tel:01016180477"
                  dir="ltr"
                  className="mt-2 flex items-center justify-center gap-2 rounded-full border border-electric/25 bg-electric/10 px-5 py-3 font-sans text-sm font-bold text-electric transition-all duration-200 hover:bg-electric hover:text-electric-foreground"
                >
                  <Phone className="h-4 w-4" />
                  <span>01016180477</span>
                </a>
              </nav>
            </motion.div>
          </>
        )}
      </AnimatePresence>
    </header>
  );
}
