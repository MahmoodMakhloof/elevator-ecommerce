"use client";

import Link from "next/link";
import { useI18n } from "@/lib/i18n";
import { MontraMark } from "@/components/brand/MontraLogo";
import {
  Mail,
  Phone,
  MapPin,
  Facebook,
  Linkedin,
  Instagram,
  ShieldCheck,
} from "lucide-react";

export function Footer() {
  const { t, locale } = useI18n();

  const quickLinks = [
    { label: t.nav.howItWorks, href: "/how-it-works" },
    { label: t.nav.items, href: "/items" },
    { label: t.nav.categories, href: "/categories" },
    { label: t.nav.support, href: "/support" },
  ];

  const resources = [
    { label: t.nav.projects, href: "/projects/new" },
    { label: t.nav.orders, href: "/orders" },
    { label: t.footer.termsOfService, href: "/support" },
    { label: t.footer.privacyPolicy, href: "/support" },
  ];

  const socials = [
    { Icon: Facebook, label: "Facebook" },
    { Icon: Linkedin, label: "LinkedIn" },
    { Icon: Instagram, label: "Instagram" },
  ];

  return (
    <footer className="mt-20 border-t border-border bg-surface">
      <div className="container mx-auto px-4 sm:px-6 lg:px-8">
        <div className="grid gap-10 py-14 sm:grid-cols-2 lg:grid-cols-12 lg:gap-8">
          {/* brand */}
          <div className="space-y-4 lg:col-span-4">
            <div className="flex items-center gap-2.5">
              <MontraMark className="h-10 w-10" />
              <span className="text-xl font-bold tracking-tight">Montra</span>
            </div>
            <p className="max-w-xs text-sm leading-relaxed text-muted-foreground">
              {t.footer.description}
            </p>
            <div className="inline-flex items-center gap-2 rounded-full border border-border bg-card px-3 py-1.5 text-xs font-medium text-muted-foreground">
              <ShieldCheck className="h-3.5 w-3.5 text-success" />
              {locale === "ar" ? "موردون معتمدون ومضمونون" : "Verified & trusted suppliers"}
            </div>
          </div>

          {/* quick links */}
          <div className="lg:col-span-2">
            <p className="mb-4 text-xs font-semibold uppercase tracking-wider text-foreground/80">
              {t.footer.quickLinks}
            </p>
            <ul className="space-y-3 text-sm">
              {quickLinks.map((link) => (
                <li key={link.label}>
                  <Link
                    href={link.href}
                    className="text-muted-foreground transition-colors hover:text-primary"
                  >
                    {link.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          {/* resources */}
          <div className="lg:col-span-2">
            <p className="mb-4 text-xs font-semibold uppercase tracking-wider text-foreground/80">
              {t.footer.support}
            </p>
            <ul className="space-y-3 text-sm">
              {resources.map((link) => (
                <li key={link.label}>
                  <Link
                    href={link.href}
                    className="text-muted-foreground transition-colors hover:text-primary"
                  >
                    {link.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          {/* contact */}
          <div className="space-y-4 lg:col-span-4">
            <p className="text-xs font-semibold uppercase tracking-wider text-foreground/80">
              {t.footer.contactInfo}
            </p>
            <ul className="space-y-3 text-sm text-muted-foreground">
              <li>
                <a href="tel:+201005551212" dir="ltr" className="flex items-center gap-2.5 transition-colors hover:text-primary ltr:justify-start rtl:flex-row-reverse rtl:justify-end">
                  <Phone className="h-4 w-4 shrink-0 text-primary" />
                  +20 100 555 1212
                </a>
              </li>
              <li>
                <a href="mailto:hello@montra.io" className="flex items-center gap-2.5 transition-colors hover:text-primary">
                  <Mail className="h-4 w-4 shrink-0 text-primary" />
                  hello@montra.io
                </a>
              </li>
              <li className="flex items-start gap-2.5">
                <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
                <span>{locale === "ar" ? "القرية الذكية، الجيزة، مصر" : "Smart Village, Giza, Egypt"}</span>
              </li>
            </ul>
            <div className="flex gap-2.5 pt-1">
              {socials.map(({ Icon, label }) => (
                <a
                  key={label}
                  href="#"
                  aria-label={label}
                  className="flex h-9 w-9 items-center justify-center rounded-lg border border-border bg-card text-muted-foreground transition-colors hover:border-primary/40 hover:bg-accent hover:text-primary"
                >
                  <Icon className="h-4 w-4" />
                </a>
              ))}
            </div>
          </div>
        </div>
      </div>

      <div className="border-t border-border">
        <div className="container mx-auto flex flex-col items-center justify-between gap-2 px-4 py-5 text-xs text-muted-foreground sm:flex-row sm:px-6 lg:px-8">
          <p>© {new Date().getFullYear()} Montra Marketplace. {t.footer.allRightsReserved}</p>
          <p>{t.brand.shortTagline}</p>
        </div>
      </div>
    </footer>
  );
}
