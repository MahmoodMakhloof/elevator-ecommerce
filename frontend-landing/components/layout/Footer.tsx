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
    name: "MontraLift",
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
          name: map["company.name"] || "MontraLift",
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

  const contactItems = [
    { Icon: Phone, value: settings["company.phone"] || "+20 XXX XXX XXXX" },
    { Icon: Mail, value: settings["company.email"] || "info@montralift.com" },
    { Icon: MapPin, value: settings["company.address"] || "القاهرة، مصر" },
  ] as const;

  const socials = [
    { Icon: Facebook, href: settings["social.facebook"] || "#" },
    { Icon: Linkedin, href: settings["social.linkedin"] || "#" },
    { Icon: Instagram, href: settings["social.instagram"] || "#" },
  ] as const;

  return (
    <footer className="relative overflow-hidden border-t border-border bg-ink text-ink-foreground font-arabic">
      {/* Decorative ambient glow */}
      <div
        aria-hidden
        className="pointer-events-none absolute -top-24 end-0 h-72 w-72 rounded-full bg-electric/10 blur-3xl"
      />
      <div
        aria-hidden
        className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-electric/40 to-transparent"
      />

      <div className="container-custom relative z-10">
        <div className="grid gap-10 py-16 sm:grid-cols-2 lg:grid-cols-5 lg:gap-16">
          {/* Logo and description */}
          <div className="space-y-4 lg:col-span-2">
            <Link href="/" className="inline-flex items-center gap-3">
              <div className="flex h-12 w-12 items-center justify-center overflow-hidden rounded-md border border-ink-foreground/15 bg-ink-foreground/10 p-1">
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
              <p className="text-xl font-extrabold leading-tight tracking-tight">
                {branding.name}
              </p>
            </Link>
            <p className="max-w-sm text-sm leading-relaxed text-ink-foreground/65">
              {t.footer.description}
            </p>
            <Link
              href="/marketplace"
              className="group inline-flex items-center gap-2 pt-2 text-sm font-semibold text-electric transition-colors hover:text-electric-hover"
            >
              {t.footer.exploreServices}
              <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1 rtl:rotate-180 rtl:group-hover:-translate-x-1" />
            </Link>
          </div>

          {/* Quick links */}
          <div>
            <p className="mb-5 text-sm font-bold uppercase tracking-wide text-ink-foreground/50">
              {t.footer.quickLinks}
            </p>
            <ul className="space-y-3 text-sm">
              {quickLinks.map((link) => (
                <li key={link.href}>
                  <Link
                    href={link.href}
                    className="group flex items-center gap-2 text-ink-foreground/70 transition-colors hover:text-ink-foreground"
                  >
                    <ArrowRight className="h-3 w-3 flex-shrink-0 text-electric opacity-60 transition-transform group-hover:translate-x-0.5 rtl:rotate-180 rtl:group-hover:-translate-x-0.5" />
                    {link.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          {/* Contact info */}
          <div>
            <p className="mb-5 text-sm font-bold uppercase tracking-wide text-ink-foreground/50">
              {t.footer.contact}
            </p>
            <div className="space-y-3">
              {contactItems.map(({ Icon, value }, i) => (
                <p
                  key={i}
                  className="flex items-center gap-3 text-sm text-ink-foreground/70"
                >
                  <span className="flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-md border border-electric/20 bg-electric/10 text-electric">
                    <Icon className="h-4 w-4" />
                  </span>
                  {value}
                </p>
              ))}
            </div>
          </div>

          {/* Social media */}
          <div>
            <p className="mb-5 text-sm font-bold uppercase tracking-wide text-ink-foreground/50">
              {t.footer.followUs}
            </p>
            <div className="flex gap-3">
              {socials.map(({ Icon, href }, index) => (
                <a
                  key={index}
                  href={href}
                  aria-label={`Follow us on ${Icon.displayName}`}
                  className="flex h-11 w-11 items-center justify-center rounded-md border border-ink-foreground/15 bg-ink-foreground/5 text-ink-foreground/80 transition-all duration-200 hover:-translate-y-0.5 hover:border-electric/40 hover:bg-electric/15 hover:text-electric"
                >
                  <Icon className="h-5 w-5" />
                </a>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Copyright */}
      <div className="relative z-10 border-t border-ink-foreground/10">
        <div className="container-custom py-4 text-center text-xs text-ink-foreground/55 font-arabic">
          © {new Date().getFullYear()} MontraLift. {t.footer.allRightsReserved}
        </div>
      </div>
    </footer>
  );
}
