"use client";

import Link from "next/link";
import Image from "next/image";
import { useEffect, useState } from "react";
import { getCompanySettingsByKeys } from "@/lib/api";
import {
  Mail,
  Phone,
  MapPin,
  Facebook,
  Linkedin,
  Instagram,
  ArrowRight,
} from "lucide-react";
import { useI18n } from "@/lib/i18n/context";

export function Footer() {
  const { t } = useI18n();
  const [settings, setSettings] = useState<Record<string, string>>({});
  const [branding, setBranding] = useState({
    name: "MontraLifts",
    logo: "/images/logo.png",
  });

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

  useEffect(() => {
    const load = async () => {
      try {
        const keys = [
          "company.name",
          "company.logo",
          "company.phone",
          "company.email",
          "company.address",
          "social.facebook",
          "social.linkedin",
          "social.instagram",
        ];
        const res = await getCompanySettingsByKeys(keys);
        const map: Record<string, string> = {};
        res.forEach((s) => (map[s.key] = s.value ?? ""));
        setSettings(map);
        setBranding({
          name: map["company.name"] || "MontraLifts",
          logo: normalizeLogoUrl(map["company.logo"] || "/images/logo.png"),
        });
      } catch (e) {
        // ignore, use fallbacks
      }
    };
    load();
  }, []);

  const quickLinks = [
    { label: t.footer.about, href: "#about" },
    { label: t.footer.services, href: "#services" },
    { label: t.footer.parts, href: "#items" },
    { label: t.footer.projects, href: "#portfolio" },
    { label: t.footer.contactUs, href: "#contact" },
  ];

  return (
    <footer className="border-t border-primary/10 bg-darker-bg relative overflow-hidden font-arabic">
      {/* Decorative glow */}
      <div className="absolute top-0 right-0 h-40 w-40 bg-purple-600/10 rounded-full mix-blend-lighten filter blur-3xl opacity-20 z-0" />

      <div className="container-custom relative z-10">
        <div className="grid gap-10 py-16 sm:grid-cols-2 lg:grid-cols-5 lg:gap-16">
          {/* Logo and description */}
          <div className="space-y-4 lg:col-span-2">
            <Link href="/" className="flex items-center gap-3">
              <div className="flex h-12 w-12 items-center justify-center rounded-xl overflow-hidden">
                <Image
                  src={branding.logo}
                  alt={`${branding.name} Logo`}
                  width={48}
                  height={48}
                  sizes="48px"
                  className="object-contain"
                  unoptimized
                />
              </div>
              <p className="text-xl font-extrabold leading-tight tracking-tight bg-clip-text text-transparent bg-gradient-to-r from-white to-slate-300">
                {branding.name}
              </p>
            </Link>
            <p className="text-sm text-slate-400 leading-relaxed max-w-sm">
              {t.footer.description}
            </p>
            <Link
              href="/marketplace"
              className="inline-flex items-center gap-2 text-primary font-medium group text-sm pt-2"
            >
              {t.footer.exploreServices}
              <ArrowRight className="h-4 w-4 group-hover:translate-x-1 transition-transform" />
            </Link>
          </div>

          {/* Quick links */}
          <div>
            <p className="text-lg font-bold text-white mb-5">
              {t.footer.quickLinks}
            </p>
            <ul className="space-y-3 text-sm">
              {quickLinks.map((link) => (
                <li key={link.href}>
                  <Link
                    href={link.href}
                    className="text-slate-400 transition hover:text-primary flex items-center gap-2"
                  >
                    <ArrowRight className="h-3 w-3 text-primary opacity-50 flex-shrink-0" />
                    {link.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          {/* Contact info */}
          <div className="space-y-4">
            <p className="text-lg font-bold text-white mb-5">
              {t.footer.contact}
            </p>
            <div className="space-y-3">
              <p className="flex items-center gap-3 text-sm text-slate-400">
                <span className="p-2 rounded-lg bg-primary/10 text-primary border border-primary/20 flex-shrink-0">
                  <Phone className="h-4 w-4" />
                </span>
                {settings["company.phone"] || "+20 XXX XXX XXXX"}
              </p>
              <p className="flex items-center gap-3 text-sm text-slate-400">
                <span className="p-2 rounded-lg bg-primary/10 text-primary border border-primary/20 flex-shrink-0">
                  <Mail className="h-4 w-4" />
                </span>
                {settings["company.email"] || "info@montralifts.com"}
              </p>
              <p className="flex items-start gap-3 text-sm text-slate-400">
                <span className="p-2 rounded-lg bg-primary/10 text-primary border border-primary/20 flex-shrink-0">
                  <MapPin className="mt-0.5 h-4 w-4" />
                </span>
                {settings["company.address"] || "القاهرة، مصر"}
              </p>
            </div>
          </div>

          {/* Social media */}
          <div className="space-y-4">
            <p className="text-lg font-bold text-white mb-5">
              {t.footer.followUs}
            </p>
            <div className="flex gap-4">
              {(
                [
                  { Icon: Facebook, href: settings["social.facebook"] || "#" },
                  { Icon: Linkedin, href: settings["social.linkedin"] || "#" },
                  {
                    Icon: Instagram,
                    href: settings["social.instagram"] || "#",
                  },
                ] as const
              ).map(({ Icon, href }, index) => (
                <a
                  key={index}
                  href={href}
                  aria-label={`Follow us on ${Icon.displayName}`}
                  className="flex h-11 w-11 items-center justify-center rounded-xl border border-white/10 bg-white/5 text-slate-300 transition-all duration-300 hover:bg-primary/20 hover:text-primary hover:border-primary/50 shadow-lg hover:shadow-primary/30 transform hover:scale-105"
                >
                  <Icon className="h-5 w-5" />
                </a>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Copyright */}
      <div className="border-t border-white/10">
        <div className="container-custom py-4 text-center text-xs text-slate-500 font-arabic">
          © {new Date().getFullYear()} MontraLifts. {t.footer.allRightsReserved}
        </div>
      </div>
    </footer>
  );
}
