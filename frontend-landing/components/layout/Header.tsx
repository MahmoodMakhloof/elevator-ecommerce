"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { usePathname } from "next/navigation";
import { Menu, Phone, ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { getCompanySettingsByKeys } from "@/lib/api";

const navigationLinks = [
  { href: "/", label: "الرئيسية" },
  { href: "#services", label: "الخدمات الهندسية" },
  { href: "#items", label: "قطع الغيار" },
  { href: "#portfolio", label: "المشاريع" },
  { href: "#contact", label: "تواصل معنا" },
];

export function Header() {
  const pathname = usePathname();
  const [branding, setBranding] = useState({
    name: "مونترا للمصاعد",
    tagline: "حلول نقل رأسي متكاملة", // القيمة الافتراضية
    logo: "/images/logo.png",
  });

  useEffect(() => {
    const loadBranding = async () => {
      try {
        const res = await getCompanySettingsByKeys([
          "company.name",
          "company.tagline", // تأكد أن المفتاح في الـ Database مطابق لهذا الاسم
          "company.logo",
        ]);

        const map: Record<string, string> = {};
        res.forEach((s) => (map[s.key] = s.value ?? ""));

        // تحديث الـ State مع التأكد من وجود القيم
        setBranding({
          name: map["company.name"] || "مونترا للمصاعد",
          tagline: map["company.tagline"] || "حلول نقل رأسي متكاملة",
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
        const offset = 90;
        const bodyRect = document.body.getBoundingClientRect().top;
        const elementRect = element.getBoundingClientRect().top;
        const offsetPosition = elementRect - bodyRect - offset;
        window.scrollTo({ top: offsetPosition, behavior: "smooth" });
      }
    }
  };

  return (
    <header className="fixed top-0 left-0 right-0 z-[100] font-arabic bg-[#09090b]/95 backdrop-blur-md border-b border-white/5 shadow-2xl">
      <div className="container-custom">
        <div className="flex h-20 items-center justify-between">
          {/* الـ Branding: Enterprise Style */}
          <Link href="/" className="flex items-center gap-4 group">
            <div className="relative h-12 w-12 transition-transform duration-300 group-hover:scale-105">
              <Image
                src={branding.logo}
                alt={branding.name}
                fill
                priority
                className="object-contain"
                unoptimized
              />
            </div>
            <div className="flex flex-col border-r-2 border-primary/30 pr-4">
              <span className="text-xl font-black text-white tracking-tighter uppercase">
                {branding.name}
              </span>
              <span className="text-[11px] text-primary font-bold tracking-[0.1em] mt-0.5">
                {branding.tagline}
              </span>
            </div>
          </Link>

          {/* التنقل: Enterprise Navigation */}
          <nav className="hidden lg:flex items-center gap-1">
            {navigationLinks.map((link) => (
              <Link
                key={link.href}
                href={link.href}
                onClick={(e) => handleNavClick(e, link.href)}
                className={cn(
                  "px-5 py-2 text-sm font-bold transition-all duration-200 rounded-md",
                  pathname === link.href
                    ? "text-primary bg-primary/5"
                    : "text-slate-400 hover:text-white hover:bg-white/5"
                )}
              >
                {link.label}
              </Link>
            ))}
          </nav>

          {/* الجانب الأيمن: الثقة والتواصل */}
          <div className="flex items-center gap-6">
            <div className="hidden xl:flex items-center gap-3 py-2 px-4 rounded-xl bg-white/5 border border-white/10">
              <div className="flex h-8 w-8 items-center justify-center rounded-full bg-primary/20">
                <ShieldCheck className="h-4 w-4 text-primary" />
              </div>
              <div className="flex flex-col leading-none">
                <span className="text-[10px] text-slate-500 font-bold mb-1">
                  الموثوقية
                </span>
                <span className="text-xs font-bold text-white uppercase">
                  Certified Safety
                </span>
              </div>
            </div>

            <a
              href="tel:01016180477"
              className="flex items-center gap-3 bg-primary hover:bg-primary/90 text-white px-5 py-2.5 rounded-xl transition-all active:scale-95 shadow-lg shadow-primary/20"
            >
              <Phone className="h-4 w-4 fill-white" />
              <span className="text-sm font-bold">01016180477</span>
            </a>

            <Button
              variant="ghost"
              size="icon"
              className="lg:hidden text-white"
            >
              <Menu className="h-6 w-6" />
            </Button>
          </div>
        </div>
      </div>
    </header>
  );
}
