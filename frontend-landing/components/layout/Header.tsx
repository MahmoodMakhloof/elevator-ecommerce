"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { usePathname } from "next/navigation";
import { Menu, Phone } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { getCompanySettingsByKeys } from "@/lib/api";
import { useI18n } from "@/lib/i18n/context";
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
  const { t } = useI18n();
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
  };

  return (
    <header className="fixed top-0 left-0 right-0 z-[100] font-arabic bg-[#0c0c0e]/95 backdrop-blur-md border-b border-white/5 h-20 flex items-center">
      <div className="container-custom flex justify-between items-center w-full">
        {/* Branding */}
        <Link
          href="/"
          className="flex items-center gap-3 transition-opacity hover:opacity-90"
        >
          <div className="relative h-11 w-11">
            <Image
              src={branding.logo}
              alt={branding.name}
              fill
              priority
              className="object-contain"
              unoptimized
            />
          </div>
          <div className="flex flex-col leading-tight border-r border-white/10 pr-3">
            <span className="text-lg font-bold text-white tracking-tighter uppercase">
              {branding.name}
            </span>
            <span className="text-[10px] text-primary font-bold tracking-widest uppercase opacity-90">
              {branding.tagline}
            </span>
          </div>
        </Link>

        {/* Navigation */}
        <nav className="hidden lg:flex items-center gap-8">
          {navigationLinks.map((link) => (
            <Link
              key={link.href}
              href={link.href}
              onClick={(e) => handleNavClick(e, link.href)}
              className={cn(
                "text-sm font-semibold transition-colors duration-200",
                pathname === link.href
                  ? "text-primary"
                  : "text-slate-400 hover:text-white"
              )}
            >
              {t.nav[link.labelKey as keyof typeof t.nav]}
            </Link>
          ))}
        </nav>

        {/* Actions */}
        <div className="flex items-center gap-3">
          <LanguageSwitcher />
          
          <a
            href="tel:01016180477"
            className="hidden sm:flex items-center gap-2 bg-primary/10 text-primary border border-primary/20 px-5 py-2 rounded-lg hover:bg-primary hover:text-white transition-all duration-300 font-sans font-bold text-sm"
          >
            <Phone className="h-4 w-4" />
            <span>01016180477</span>
          </a>

          <Button
            variant="ghost"
            size="icon"
            className="lg:hidden text-white ml-2"
          >
            <Menu className="h-6 w-6" />
          </Button>
        </div>
      </div>
    </header>
  );
}
