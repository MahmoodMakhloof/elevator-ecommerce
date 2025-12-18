"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { usePathname } from "next/navigation";
import { Menu, Zap, PhoneCall } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { getCompanySettingsByKeys } from "@/lib/api";

const navigationLinks = [
  { href: "/", label: "الرئيسية" },
  { href: "#services", label: "الخدمات" },
  { href: "#items", label: "قطع الغيار" }, // إضافة قطع الغيار للسيو
  { href: "#portfolio", label: "أعمالنا" },
  { href: "#contact", label: "تواصل معنا" },
];

export function Header() {
  const pathname = usePathname();
  const [isScrolled, setIsScrolled] = useState(false);
  const [branding, setBranding] = useState({
    name: "مصاعد مونترا",
    tagline: "حلول ذكية للمصاعد",
    logo: "/images/logo.png",
  });

  // مراقبة السكرول لتغيير شكل الهيدر
  useEffect(() => {
    const handleScroll = () => setIsScrolled(window.scrollY > 20);
    window.addEventListener("scroll", handleScroll);
    return () => window.removeEventListener("scroll", handleScroll);
  }, []);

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
          name: map["company.name"] || "مونترا للمصاعد",
          tagline: map["company.tagline"] || "خبراء قطع الغيار والصيانة",
          logo: map["company.logo"] || "/images/logo.png",
        });
      } catch (error) {}
    };
    loadBranding();
  }, []);

  const normalizeLogoUrl = (logoUrl: string) => {
    if (!logoUrl) return "/images/logo.png";
    if (logoUrl.startsWith("http")) return logoUrl;
    if (logoUrl.startsWith("/uploads/")) {
      const apiBase = (
        process.env.NEXT_PUBLIC_API_URL || "http://localhost:4422/api/v1"
      ).replace(/\/api\/v1$/, "");
      return `${apiBase}${logoUrl}`;
    }
    return logoUrl;
  };

  const handleNavClick = (
    e: React.MouseEvent<HTMLAnchorElement>,
    href: string
  ) => {
    if (href.startsWith("#")) {
      e.preventDefault();
      const element = document.querySelector(href);
      if (element)
        element.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  };

  return (
    <header
      className={cn(
        "fixed top-0 left-0 right-0 z-[100] transition-all duration-500",
        isScrolled
          ? "bg-black/60 backdrop-blur-xl border-b border-white/5 py-3 shadow-2xl"
          : "bg-transparent py-5"
      )}
    >
      <div className="container-custom font-arabic">
        <div className="flex items-center justify-between gap-4">
          {/* 🚀 اللوجو: تم إزالة الخلفية البيضاء وإضافة Glow خفيف */}
          <Link href="/" className="flex items-center gap-4 group">
            <div className="relative h-12 w-12 md:h-14 md:w-14 transition-transform duration-300 group-hover:scale-110">
              {/* تأثير هالة ضوئية خلف اللوجو */}
              <div className="absolute inset-0 bg-primary/20 blur-xl rounded-full opacity-0 group-hover:opacity-100 transition-opacity" />
              <Image
                src={normalizeLogoUrl(branding.logo)}
                alt={branding.name}
                fill
                priority
                className="object-contain drop-shadow-[0_0_8px_rgba(var(--primary),0.5)]"
                unoptimized
              />
            </div>
            <div className="hidden sm:block">
              <h1 className="text-xl font-black text-white leading-none tracking-tight">
                {branding.name}
              </h1>
              <p className="text-[10px] text-primary font-bold tracking-[0.2em] uppercase mt-1 opacity-80">
                {branding.tagline}
              </p>
            </div>
          </Link>

          {/* 🚀 المنيو الوسطى: تصميم Floating Pill */}
          <nav className="hidden lg:flex items-center bg-white/5 border border-white/10 p-1 rounded-2xl backdrop-blur-md">
            {navigationLinks.map((link) => (
              <Link
                key={link.href}
                href={link.href}
                onClick={(e) => handleNavClick(e, link.href)}
                className={cn(
                  "px-6 py-2 text-sm font-bold transition-all duration-300 rounded-xl",
                  pathname === link.href
                    ? "bg-primary text-white shadow-lg shadow-primary/25"
                    : "text-slate-300 hover:text-white hover:bg-white/5"
                )}
              >
                {link.label}
              </Link>
            ))}
          </nav>

          {/* 🚀 أزرار الأكشن: تصميم عصري ولامع */}
          <div className="flex items-center gap-3">
            <Link
              href="tel:01016180477"
              className="hidden xl:flex items-center gap-2 text-slate-300 hover:text-primary transition-colors ml-4 text-sm font-bold"
            >
              <div className="p-2 rounded-full bg-primary/10 border border-primary/20">
                <PhoneCall className="w-4 h-4 text-primary" />
              </div>
              <span>01016180477</span>
            </Link>

            <Button
              className="bg-primary hover:bg-primary/90 text-white rounded-xl font-bold px-6 h-11 shadow-lg shadow-primary/20 transition-all active:scale-95 flex items-center gap-2 border-t border-white/20"
              asChild
            >
              <Link href="/marketplace">
                <span>تصفح المتجر</span>
                <Zap className="w-4 h-4 fill-white" />
              </Link>
            </Button>

            <Button
              variant="ghost"
              size="icon"
              className="lg:hidden text-white hover:bg-white/10 rounded-xl"
            >
              <Menu className="h-6 w-6" />
            </Button>
          </div>
        </div>
      </div>
    </header>
  );
}
