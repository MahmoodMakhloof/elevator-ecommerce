"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { usePathname } from "next/navigation";
import { Menu, Phone } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { getCompanySettingsByKeys } from "@/lib/api";

const navigationLinks = [
  { href: "/", label: "الرئيسية" },
  { href: "#services", label: "الخدمات" },
  { href: "#items", label: "قطع الغيار" },
  { href: "#portfolio", label: "سابقة الأعمال" },
  { href: "#contact", label: "اتصل بنا" },
];

export function Header() {
  const pathname = usePathname();
  const [isScrolled, setIsScrolled] = useState(false);
  const [branding, setBranding] = useState({
    name: "مونترا للمصاعد",
    logo: "/images/logo.png",
  });

  useEffect(() => {
    const handleScroll = () => setIsScrolled(window.scrollY > 50);
    window.addEventListener("scroll", handleScroll);
    return () => window.removeEventListener("scroll", handleScroll);
  }, []);

  useEffect(() => {
    const loadBranding = async () => {
      try {
        const res = await getCompanySettingsByKeys(["company.name", "company.logo"]);
        const map: Record<string, string> = {};
        res.forEach((s) => (map[s.key] = s.value ?? ""));
        setBranding({
          name: map["company.name"] || "مونترا للمصاعد",
          logo: map["company.logo"] || "/images/logo.png",
        });
      } catch (error) {}
    };
    loadBranding();
  }, []);

  const handleNavClick = (e: React.MouseEvent<HTMLAnchorElement>, href: string) => {
    if (href.startsWith("#")) {
      e.preventDefault();
      const element = document.querySelector(href);
      if (element) {
        const offset = 80; // تعويض ارتفاع الهيدر
        const bodyRect = document.body.getBoundingClientRect().top;
        const elementRect = element.getBoundingClientRect().top;
        const elementPosition = elementRect - bodyRect;
        const offsetPosition = elementPosition - offset;

        window.scrollTo({ top: offsetPosition, behavior: "smooth" });
      }
    }
  };

  return (
    <header
      className={cn(
        "fixed top-0 left-0 right-0 z-[100] transition-all duration-500 font-arabic",
        isScrolled 
          ? "bg-darker-bg/80 backdrop-blur-xl border-b border-white/5 py-4" 
          : "bg-transparent py-7"
      )}
    >
      <div className="container-custom">
        <div className="flex items-center justify-between">
          
          {/* الـ Branding: بسيط وبدون خلفيات مشتتة */}
          <Link href="/" className="flex items-center gap-3 transition-opacity hover:opacity-90">
            <div className="relative h-10 w-10 md:h-12 md:w-12">
              <Image
                src={branding.logo}
                alt={branding.name}
                fill
                priority
                className="object-contain"
                unoptimized
              />
            </div>
            <div className="flex flex-col">
              <span className="text-lg md:text-xl font-bold text-white tracking-tight leading-none">
                {branding.name}
              </span>
              <span className="text-[10px] text-slate-500 font-medium tracking-widest uppercase mt-1">
                Engineering Solutions
              </span>
            </div>
          </Link>

          {/* التنقل: تصميم نظيف يعتمد على الـ Typography */}
          <nav className="hidden lg:flex items-center gap-8">
            {navigationLinks.map((link) => (
              <Link
                key={link.href}
                href={link.href}
                onClick={(e) => handleNavClick(e, link.href)}
                className={cn(
                  "text-sm font-semibold transition-all duration-300 relative py-1",
                  "after:content-[''] after:absolute after:bottom-0 after:left-0 after:w-0 after:h-[2px] after:bg-primary after:transition-all hover:after:w-full",
                  pathname === link.href ? "text-white after:w-full" : "text-slate-400 hover:text-white"
                )}
              >
                {link.label}
              </Link>
            ))}
          </nav>

          {/* الأكشن: زر اتصال مباشر فقط - يعطي انطباع بالخدمة الجادة */}
          <div className="flex items-center gap-4">
            <a 
              href="tel:01016180477" 
              className="hidden sm:flex items-center gap-2 group"
            >
              <div className="p-2 rounded-full border border-white/10 group-hover:border-primary/50 transition-colors">
                <Phone className="w-4 h-4 text-slate-300 group-hover:text-primary" />
              </div>
              <div className="flex flex-col items-start">
                <span className="text-[10px] text-slate-500 font-bold uppercase leading-none mb-1">اتصل بنا</span>
                <span className="text-sm font-bold text-white group-hover:text-primary transition-colors leading-none">
                  01016180477
                </span>
              </div>
            </a>

            <Button
              variant="ghost"
              size="icon"
              className="lg:hidden text-white hover:bg-white/5"
            >
              <Menu className="h-6 w-6" />
            </Button>
          </div>

        </div>
      </div>
    </header>
  );
}