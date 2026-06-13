"use client";

import Link from "next/link";
import { useI18n } from "@/lib/i18n";
import { MontraMark } from "@/components/brand/MontraLogo";
import { Badge } from "@/components/ui/badge";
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

  const marketplaceLinks = [
    { label: t.nav.items, href: "/items" },
    { label: t.nav.categories, href: "/categories" },
    { label: locale === "ar" ? "صمّم كابينتك" : "Design your cabin", href: "/design-cabin" },
    { label: t.nav.projects, href: "/projects" },
  ];

  const companyLinks = [
    { label: t.nav.blog, href: "/blog" },
    { label: locale === "ar" ? "دليل الصيانة" : "Maintenance Guides", href: "/guides" },
    { label: t.nav.about, href: "/about" },
    { label: t.nav.howItWorks, href: "/how-it-works" },
    { label: t.nav.support, href: "/support" },
  ];

  const trustLinks = [
    { label: t.footer.warranty, href: "/warranty" },
    { label: t.loyalty.navLink, href: "/rewards" },
    { label: t.footer.termsOfService, href: "/terms" },
    { label: t.footer.privacyPolicy, href: "/privacy" },
  ];

  const socials = [
    { Icon: Facebook, label: "Facebook" },
    { Icon: Linkedin, label: "LinkedIn" },
    { Icon: Instagram, label: "Instagram" },
  ];

  return (
    <footer className="relative mt-20 overflow-hidden border-t border-border bg-surface">
      {/* subtle top accent hairline */}
      <div className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-electric/40 to-transparent" />

      <div className="container mx-auto px-4 sm:px-6 lg:px-8">
        <div className="grid gap-10 py-16 sm:grid-cols-2 lg:grid-cols-12 lg:gap-8">
          {/* brand */}
          <div className="space-y-4 lg:col-span-3">
            <div className="flex items-center gap-2.5">
              <MontraMark className="h-10 w-10" />
              <span className="text-xl font-bold tracking-tight text-foreground">Montra</span>
            </div>
            <p className="max-w-xs text-sm leading-relaxed text-muted-foreground">
              {t.footer.description}
            </p>
            <Badge variant="success" className="gap-1.5 px-3 py-1.5">
              <ShieldCheck className="h-3.5 w-3.5" />
              {locale === "ar" ? "موردون معتمدون ومضمونون" : "Verified & trusted suppliers"}
            </Badge>
          </div>

          {/* marketplace links */}
          <div className="lg:col-span-2">
            <p className="mb-4 text-xs font-semibold uppercase tracking-wider text-foreground/80">
              {t.footer.marketplace}
            </p>
            <ul className="space-y-3 text-sm">
              {marketplaceLinks.map((link) => (
                <li key={link.label}>
                  <Link
                    href={link.href}
                    className="group inline-flex items-center gap-1.5 text-muted-foreground transition-colors hover:text-primary"
                  >
                    <span className="h-1 w-0 rounded-full bg-electric transition-all duration-200 group-hover:w-2.5" />
                    {link.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          {/* company links */}
          <div className="lg:col-span-2">
            <p className="mb-4 text-xs font-semibold uppercase tracking-wider text-foreground/80">
              {t.footer.company}
            </p>
            <ul className="space-y-3 text-sm">
              {companyLinks.map((link) => (
                <li key={link.label}>
                  <Link
                    href={link.href}
                    className="group inline-flex items-center gap-1.5 text-muted-foreground transition-colors hover:text-primary"
                  >
                    <span className="h-1 w-0 rounded-full bg-electric transition-all duration-200 group-hover:w-2.5" />
                    {link.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          {/* trust & policies */}
          <div className="lg:col-span-2">
            <p className="mb-4 text-xs font-semibold uppercase tracking-wider text-foreground/80">
              {t.footer.trust}
            </p>
            <ul className="space-y-3 text-sm">
              {trustLinks.map((link) => (
                <li key={link.label}>
                  <Link
                    href={link.href}
                    className="group inline-flex items-center gap-1.5 text-muted-foreground transition-colors hover:text-primary"
                  >
                    <span className="h-1 w-0 rounded-full bg-electric transition-all duration-200 group-hover:w-2.5" />
                    {link.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          {/* contact */}
          <div className="space-y-4 lg:col-span-3">
            <p className="text-xs font-semibold uppercase tracking-wider text-foreground/80">
              {t.footer.contactInfo}
            </p>
            <ul className="space-y-3 text-sm text-muted-foreground">
              <li>
                <a
                  href="tel:+201005551212"
                  className="flex items-center gap-2.5 transition-colors hover:text-primary"
                >
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-card text-primary shadow-xs">
                    <Phone className="h-4 w-4" />
                  </span>
                  <span dir="ltr">+20 100 555 1212</span>
                </a>
              </li>
              <li>
                <a
                  href="mailto:hello@montra.io"
                  className="flex items-center gap-2.5 transition-colors hover:text-primary"
                >
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-card text-primary shadow-xs">
                    <Mail className="h-4 w-4" />
                  </span>
                  hello@montra.io
                </a>
              </li>
              <li className="flex items-start gap-2.5">
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-card text-primary shadow-xs">
                  <MapPin className="h-4 w-4" />
                </span>
                <span className="pt-1.5">
                  {locale === "ar" ? "القرية الذكية، الجيزة، مصر" : "Smart Village, Giza, Egypt"}
                </span>
              </li>
            </ul>
            <div className="flex gap-2.5 pt-1">
              {socials.map(({ Icon, label }) => (
                <a
                  key={label}
                  href="#"
                  aria-label={label}
                  className="flex h-9 w-9 items-center justify-center rounded-lg border border-border bg-card text-muted-foreground shadow-xs transition-all duration-200 hover:-translate-y-0.5 hover:border-electric/40 hover:text-electric hover:shadow-sm"
                >
                  <Icon className="h-4 w-4" />
                </a>
              ))}
            </div>
          </div>
        </div>
      </div>

      <div className="border-t border-border bg-background/40">
        <div className="container mx-auto flex flex-col items-center justify-between gap-2 px-4 py-5 text-xs text-muted-foreground sm:flex-row sm:px-6 lg:px-8">
          <p>
            © {new Date().getFullYear()} Montra Marketplace. {t.footer.allRightsReserved}
          </p>
          <p className="font-medium tracking-wide">{t.brand.shortTagline}</p>
        </div>
      </div>
    </footer>
  );
}
