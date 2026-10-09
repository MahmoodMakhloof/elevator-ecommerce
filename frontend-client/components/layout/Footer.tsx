"use client";

import Link from "next/link";
import { useI18n } from "@/lib/i18n";
import { MontraLogo } from "@/components/brand/MontraLogo";
import { Badge } from "@/components/ui/badge";
import { TikTokIcon, XIcon } from "@/components/brand/SocialIcons";
import { externalHref } from "@/lib/site-config";
import { useSiteConfig } from "@/components/providers/site-config-provider";
import {
  Mail,
  Phone,
  MapPin,
  Clock,
  Facebook,
  Linkedin,
  Instagram,
  Youtube,
  ShieldCheck,
} from "lucide-react";

export function Footer({ showProjectsGallery = false }: { showProjectsGallery?: boolean }) {
  const { t, locale } = useI18n();
  const config = useSiteConfig();

  const marketplaceLinks = [
    { label: t.nav.items, href: "/items" },
    { label: t.nav.categories, href: "/categories" },
    { label: locale === "ar" ? "الماركات" : "Brands", href: "/brands" },
    { label: locale === "ar" ? "استوديو الكبائن" : "Cabin Studio", href: "/studio" },
    { label: t.nav.projects, href: "/projects" },
  ];

  // Mirrors the "خدماتنا" dropdown in the header — supply, installation and
  // maintenance are the platform's three pillars now, not just parts.
  const servicesLinks = [
    { label: locale === "ar" ? "توريد قطع الغيار" : "Spare parts supply", href: "/items" },
    { label: locale === "ar" ? "تركيب أسانسير" : "New installation", href: "/services/installation" },
    { label: locale === "ar" ? "حاسبة سعر الأسانسير" : "Elevator price calculator", href: "/elevator-price-calculator" },
    { label: locale === "ar" ? "الصيانة والإصلاح" : "Maintenance & repair", href: "/services/maintenance" },
    { label: locale === "ar" ? "احجز معاينة" : "Book an inspection", href: "/services/book" },
  ];

  const companyLinks = [
    { label: t.nav.blog, href: "/blog" },
    { label: locale === "ar" ? "دليل الصيانة" : "Maintenance Guides", href: "/guides" },
    { label: t.nav.about, href: "/about" },
    // Rendered only when at least one project is published (server-checked).
    ...(showProjectsGallery
      ? [{ label: locale === "ar" ? "مشاريع نفذناها" : "Our completed projects", href: "/projects-gallery" }]
      : []),
    { label: t.nav.howItWorks, href: "/how-it-works" },
    { label: t.nav.support, href: "/support" },
  ];

  const trustLinks = [
    { label: t.footer.warranty, href: "/warranty" },
    { label: t.loyalty.navLink, href: "/rewards" },
    { label: t.footer.termsOfService, href: "/terms" },
    { label: t.footer.privacyPolicy, href: "/privacy" },
  ];

  // Only networks the admin filled in get an icon — a dead link to a page that
  // does not exist costs more trust than a missing icon.
  const socials = [
    { Icon: Facebook, label: "Facebook", href: externalHref(config.social.facebook) },
    { Icon: TikTokIcon, label: "TikTok", href: externalHref(config.social.tiktok) },
    { Icon: Instagram, label: "Instagram", href: externalHref(config.social.instagram) },
    { Icon: Youtube, label: "YouTube", href: externalHref(config.social.youtube) },
    { Icon: Linkedin, label: "LinkedIn", href: externalHref(config.social.linkedin) },
    { Icon: XIcon, label: "X", href: externalHref(config.social.x) },
  ].filter((social): social is typeof social & { href: string } => Boolean(social.href));

  const { contact } = config;
  const phones = [contact.phonePrimary, contact.phoneSecondary].filter(Boolean) as string[];
  const emails = [contact.email, contact.supportEmail].filter(Boolean) as string[];
  const address =
    (locale === "ar" ? contact.address : contact.addressEn || contact.address) ?? "";
  const mapsHref = externalHref(contact.mapsUrl);

  return (
    <footer className="relative mt-20 overflow-hidden border-t border-border bg-surface">
      {/* subtle top accent hairline */}
      <div className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-electric/40 to-transparent" />

      <div className="container mx-auto px-4 sm:px-6 lg:px-8">
        <div className="grid gap-10 py-16 sm:grid-cols-2 lg:grid-cols-12 lg:gap-8">
          {/* brand */}
          <div className="space-y-4 lg:col-span-2">
            <MontraLogo size="lg" />
            <p className="max-w-xs text-sm leading-relaxed text-muted-foreground">
              {t.footer.description}
            </p>
            <Badge variant="success" className="gap-1.5 px-3 py-1.5">
              <ShieldCheck className="h-3.5 w-3.5" />
              {locale === "ar" ? "مصادر معتمدة ومضمونة من مونترا" : "Sources verified & trusted by Montra"}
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
                    className="group inline-flex min-h-9 items-center gap-1.5 py-1 text-muted-foreground transition-colors hover:text-primary"
                  >
                    <span className="h-1 w-0 rounded-full bg-electric transition-all duration-200 group-hover:w-2.5" />
                    {link.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          {/* services links */}
          <div className="lg:col-span-2">
            <p className="mb-4 text-xs font-semibold uppercase tracking-wider text-foreground/80">
              {locale === "ar" ? "خدماتنا" : "Our services"}
            </p>
            <ul className="space-y-3 text-sm">
              {servicesLinks.map((link) => (
                <li key={link.href + link.label}>
                  <Link
                    href={link.href}
                    className="group inline-flex min-h-9 items-center gap-1.5 py-1 text-muted-foreground transition-colors hover:text-primary"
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
                    className="group inline-flex min-h-9 items-center gap-1.5 py-1 text-muted-foreground transition-colors hover:text-primary"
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
                    className="group inline-flex min-h-9 items-center gap-1.5 py-1 text-muted-foreground transition-colors hover:text-primary"
                  >
                    <span className="h-1 w-0 rounded-full bg-electric transition-all duration-200 group-hover:w-2.5" />
                    {link.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          {/* contact */}
          <div className="space-y-4 lg:col-span-2">
            <p className="text-xs font-semibold uppercase tracking-wider text-foreground/80">
              {t.footer.contactInfo}
            </p>
            <ul className="space-y-3 text-sm text-muted-foreground">
              {phones.map((phone) => (
                <li key={phone}>
                  <a
                    href={`tel:${phone.replace(/[^\d+]/g, "")}`}
                    className="flex items-center gap-2.5 transition-colors hover:text-primary"
                  >
                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-card text-primary shadow-xs">
                      <Phone className="h-4 w-4" />
                    </span>
                    <span dir="ltr">{phone}</span>
                  </a>
                </li>
              ))}
              {emails.map((email) => (
                <li key={email}>
                  <a
                    href={`mailto:${email}`}
                    className="flex items-center gap-2.5 transition-colors hover:text-primary"
                  >
                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-card text-primary shadow-xs">
                      <Mail className="h-4 w-4" />
                    </span>
                    <span dir="ltr">{email}</span>
                  </a>
                </li>
              ))}
              {address ? (
                <li className="flex items-start gap-2.5">
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-card text-primary shadow-xs">
                    <MapPin className="h-4 w-4" />
                  </span>
                  {mapsHref ? (
                    <a
                      href={mapsHref}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="pt-1.5 transition-colors hover:text-primary"
                    >
                      {address}
                    </a>
                  ) : (
                    <span className="pt-1.5">{address}</span>
                  )}
                </li>
              ) : null}
              {contact.businessHours ? (
                <li className="flex items-start gap-2.5">
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-card text-primary shadow-xs">
                    <Clock className="h-4 w-4" />
                  </span>
                  <span className="pt-1.5">{contact.businessHours}</span>
                </li>
              ) : null}
            </ul>
            {socials.length > 0 ? (
              <div className="flex flex-wrap gap-2.5 pt-1">
                {socials.map(({ Icon, label, href }) => (
                  <a
                    key={label}
                    href={href}
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label={label}
                    className="flex h-9 w-9 items-center justify-center rounded-lg border border-border bg-card text-muted-foreground shadow-xs transition-all duration-200 hover:-translate-y-0.5 hover:border-electric/40 hover:text-electric hover:shadow-sm"
                  >
                    <Icon className="h-4 w-4" />
                  </a>
                ))}
              </div>
            ) : null}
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
