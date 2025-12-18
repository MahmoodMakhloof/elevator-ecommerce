"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { Menu, Phone } from "lucide-react";
import { Button } from "@/components/ui/button";
import { getCompanySettingsByKeys } from "@/lib/api";

export function Header() {
  const [branding, setBranding] = useState({ name: "مونترا", tagline: "للمصاعد", logo: "/images/logo.png" });

  useEffect(() => {
    const load = async () => {
      try {
        const res = await getCompanySettingsByKeys(["company.name", "company.tagline", "company.logo"]);
        const map: Record<string, string> = {};
        res.forEach((s) => (map[s.key] = s.value ?? ""));
        setBranding({
          name: map["company.name"] || "مونترا",
          tagline: map["company.tagline"] || "للمصاعد",
          logo: map["company.logo"] || "/images/logo.png",
        });
      } catch (e) {}
    };
    load();
  }, []);

  return (
    <header className="fixed top-0 left-0 right-0 z-[100] bg-[#0c0c0e]/90 backdrop-blur-md border-b border-white/5 h-20 flex items-center">
      <div className="container-custom flex justify-between items-center w-full font-arabic">
        
        {/* اللوجو والاسم مدمجين بشكل بسيط */}
        <Link href="/" className="flex items-center gap-3">
          <Image src={branding.logo} alt="Logo" width={45} height={45} className="object-contain" unoptimized />
          <div className="flex flex-col leading-tight border-r border-white/10 pr-3">
            <span className="text-lg font-bold text-white uppercase">{branding.name}</span>
            <span className="text-[10px] text-primary font-bold tracking-widest">{branding.tagline}</span>
          </div>
        </Link>

        {/* المنيو مختصرة جداً */}
        <nav className="hidden lg:flex items-center gap-8">
          {["الرئيسية", "الخدمات", "المشاريع", "اتصل بنا"].map((item, i) => (
            <Link key={i} href="#" className="text-sm font-semibold text-slate-400 hover:text-white transition-colors">
              {item}
            </Link>
          ))}
        </nav>

        {/* زر الاتصال فقط */}
        <div className="flex items-center gap-4">
          <a href="tel:01016180477" className="hidden sm:flex items-center gap-2 bg-primary/10 text-primary px-4 py-2 rounded-lg border border-primary/20 hover:bg-primary hover:text-white transition-all">
            <Phone className="h-4 w-4" />
            <span className="text-sm font-bold font-sans">01016180477</span>
          </a>
          <Button variant="ghost" size="icon" className="lg:hidden text-white"><Menu /></Button>
        </div>
      </div>
    </header>
  );
}