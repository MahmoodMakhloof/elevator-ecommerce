"use client";

import React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Menu, Moon, Sun, PackageOpen } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useThemeStore } from "@/lib/store/theme.store";
import { cn } from "@/lib/utils";

const navigationLinks = [
  { href: "/", label: "Home" },
  { href: "#services", label: "Services" },
  { href: "#portfolio", label: "Portfolio" },
  { href: "#testimonials", label: "Testimonials" },
  { href: "#contact", label: "Contact" },
];

type HeaderProps = {
  locale?: "ar" | "en";
};

export function Header({ locale = "ar" }: HeaderProps) {
  const pathname = usePathname();
  const { isDark, toggleTheme } = useThemeStore();

  const handleNavClick = (e: React.MouseEvent<HTMLAnchorElement>, href: string) => {
    if (href.startsWith('#')) {
      e.preventDefault();
      const element = document.querySelector(href);
      if (element) {
        element.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    }
  };

  return (
    <header className="sticky top-0 z-50 border-b border-border bg-background/95 backdrop-blur-md">
      <div className="container-custom">
        <div className="flex h-16 items-center justify-between gap-4">
          <Link href="/" className="flex items-center gap-2">
            <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-primary/15 text-primary">
              <PackageOpen className="h-6 w-6" />
            </div>
            <div>
              <p className="text-lg font-bold leading-tight">MontraLifts</p>
              <p className="text-xs text-muted-foreground">
                Elevator Solutions
              </p>
            </div>
          </Link>

          <nav className="hidden items-center gap-1 md:flex">
            {navigationLinks.map((link) => (
              <Link
                key={link.href}
                href={link.href}
                onClick={(e) => handleNavClick(e, link.href)}
                className={cn(
                  "rounded-full px-4 py-2 text-sm font-medium text-muted-foreground transition-all hover:text-primary",
                  pathname === link.href && "bg-primary/10 text-primary"
                )}
              >
                {link.label}
              </Link>
            ))}
          </nav>

          <div className="flex items-center gap-2">
            <Button
              variant="ghost"
              size="icon"
              onClick={toggleTheme}
              aria-label="Toggle theme"
            >
              {isDark ? (
                <Sun className="h-5 w-5" />
              ) : (
                <Moon className="h-5 w-5" />
              )}
            </Button>

            {/* Language Switcher */}
            <Button variant="ghost" size="sm" asChild>
              <Link href={pathname.startsWith("/en") || locale === "en" ? "/ar" : "/en"}>
                {locale === "en" ? "العربية" : "English"}
              </Link>
            </Button>

            <div className="hidden items-center gap-2 sm:flex">
              <Button variant="outline" asChild>
                <Link href="https://montralifts.com/marketplace">Browse Marketplace</Link>
              </Button>
              <Button className="bg-primary hover:bg-primary/90 text-primary-foreground" asChild>
                <Link href="https://montralifts.com/marketplace">Get Started</Link>
              </Button>
            </div>

            <Button variant="ghost" size="icon" className="md:hidden">
              <Menu className="h-5 w-5" />
            </Button>
          </div>
        </div>
      </div>
    </header>
  );
}
