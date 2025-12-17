"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { usePathname } from "next/navigation";
import { Menu, Zap } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { getCompanySettingsByKeys } from "@/lib/api";

const navigationLinks = [
  { href: "/", label: "الرئيسية" },
  { href: "#services", label: "الخدمات" },
  { href: "#portfolio", label: "الأعمال" },
  { href: "#testimonials", label: "آراء العملاء" },
  { href: "#contact", label: "تواصل" },
];

type BrandingState = {
  name: string;
  tagline: string;
  logo: string;
};

export function Header() {
  const pathname = usePathname();
  const [branding, setBranding] = useState<BrandingState>({
    name: "مصاعد مونترا",
    tagline: "راحة وأمان",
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
        res.forEach((s) => {
          map[s.key] = s.value ?? "";
        });

        setBranding({
          name: map["company.name"] || "مصاعد مونترا",
          tagline: map["company.tagline"] || "راحة وأمان",
          logo: map["company.logo"] || "/images/logo.png",
        });
      } catch (error) {
        console.error("Failed to load branding settings", error);
      }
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

  const logoSrc = normalizeLogoUrl(branding.logo);

  const handleNavClick = (
    e: React.MouseEvent<HTMLAnchorElement>,
    href: string
  ) => {
    if (href.startsWith("#")) {
      e.preventDefault();
      const element = document.querySelector(href);
      if (element) {
        element.scrollIntoView({ behavior: "smooth", block: "start" });
      }
    }
  };

  // تحديد ما إذا كان الهيدر يقع في الصفحة الرئيسية (لتفعيل الشفافية)
  const isHomePage = pathname === "/";

  return (
    <header
      className={cn(
        "sticky top-0 z-50 transition-all duration-300",
        // 🚀 التغيير 1: إعداد الخلفية ليناسب تصميم الهيرو الداكن والشفاف
        isHomePage
          ? "bg-transparent border-b border-white/10 backdrop-blur-sm" // شفاف في الهوم بيج
          : "bg-darker-bg/90 border-b border-primary/20 backdrop-blur-md" // خلفية معتمة قليلاً في باقي الصفحات
      )}
    >
      <div className="container-custom">
        <div className="flex h-20 items-center justify-between gap-4">
          {/* 🚀 التغيير 2: تعديل اللوجو ليتناسب مع الجو اللامع (Glow) */}
          <Link href="/" className="flex items-center gap-3">
            <div className="flex h-14 w-14 items-center justify-center rounded-xl bg-white border border-primary/30 shadow-lg shadow-primary/20 transition-all duration-300 hover:scale-[1.05] overflow-hidden">
              <Image
                src={logoSrc}
                alt={`${branding.name} Logo`}
                width={64}
                height={64}
                sizes="64px"
                priority
                className="object-contain"
                unoptimized
              />
            </div>
            <div>
              {/* تدرج لون خفيف على اسم العلامة التجارية */}
              <p className="text-xl font-extrabold leading-tight tracking-tight bg-clip-text text-transparent bg-gradient-to-r from-white to-slate-300">
                {branding.name || "مصاعد مونترا"}
              </p>
              <p className="text-xs text-slate-400 font-arabic">
                {branding.tagline || "راحة وأمان"}
              </p>
            </div>
          </Link>

          {/* 🚀 التغيير 3: تصميم عناصر التنقل كأقراص شفافة (Pill-like navigation) */}
          <nav className="hidden items-center gap-1 md:flex p-1 rounded-full bg-white/5 border border-white/10 backdrop-blur-sm shadow-xl shadow-black/20">
            {navigationLinks.map((link) => {
              const isActive = pathname === link.href;
              return (
                <Link
                  key={link.href}
                  href={link.href}
                  onClick={(e) => handleNavClick(e, link.href)}
                  className={cn(
                    "rounded-full px-5 py-2 text-sm font-medium transition-all duration-200 font-arabic",
                    isActive
                      ? "bg-primary text-white shadow-md shadow-primary/40" // الزر النشط يتميز بلون `primary` كامل
                      : "text-slate-300 hover:text-primary hover:bg-white/10" // الأزرار غير النشطة شفافة ولامعة
                  )}
                >
                  {link.label}
                </Link>
              );
            })}
          </nav>

          <div className="flex items-center gap-2">
            <div className="hidden items-center gap-3 sm:flex">
              {/* 🚀 التغيير 4: تصميم زر CTA الأساسي (Primary Button) مطابق لزر الهيرو */}
              <Button
                className="bg-primary text-white rounded-2xl font-bold shadow-lg shadow-primary/30 flex items-center gap-2 group transition-all duration-300 hover:scale-[1.05] hover:shadow-primary/50 transform ring-4 ring-primary/20 hover:ring-primary/30 h-11 px-6 font-arabic"
                asChild
              >
                <Link href="https://montralifts.com/marketplace">
                  ابدأ الآن
                  <Zap className="w-4 h-4" />
                </Link>
              </Button>
            </div>

            <Button
              variant="ghost"
              size="icon"
              className="md:hidden text-white hover:bg-white/10"
            >
              <Menu className="h-5 w-5" />
            </Button>
          </div>
        </div>
      </div>
    </header>
  );
}
