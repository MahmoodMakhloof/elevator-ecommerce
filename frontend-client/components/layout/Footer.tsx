"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useI18n } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { MontraLogo } from "@/components/brand/MontraLogo";
import { TikTokIcon, XIcon } from "@/components/brand/SocialIcons";
import { externalHref } from "@/lib/site-config";
import { useSiteConfig } from "@/components/providers/site-config-provider";
import { isHrefOpen } from "@/lib/pilot";
import { usesCompactFooter } from "./chrome";
import { FooterCompact } from "./FooterCompact";
import {
  Mail,
  Phone,
  MapPin,
  Clock,
  Facebook,
  Linkedin,
  Instagram,
  Youtube,
  ChevronDown,
} from "lucide-react";

/** The site footer; one compact row on the pages that ask for it (chrome.ts). */
export function Footer({ showProjectsGallery = false }: { showProjectsGallery?: boolean }) {
  const compact = usesCompactFooter(usePathname());
  return compact ? <FooterCompact /> : <SiteFooter showProjectsGallery={showProjectsGallery} />;
}

function SiteFooter({ showProjectsGallery }: { showProjectsGallery: boolean }) {
  const { t, locale } = useI18n();
  const config = useSiteConfig();
  const pilot = config.pilot;
  const open = <T extends { href: string }>(links: T[]) => links.filter((l) => isHrefOpen(pilot, l.href));
  // Phones: one link group open at a time, all closed to start.
  const [openGroup, setOpenGroup] = useState<string | null>(null);

  const marketplaceLinks = open([
    { label: t.nav.items, href: "/items" },
    { label: t.nav.categories, href: "/categories" },
    { label: locale === "ar" ? "الماركات" : "Brands", href: "/brands" },
    { label: locale === "ar" ? "استوديو مونترا" : "Montra Studio", href: "/studio" },
    { label: t.nav.projects, href: "/projects" },
    // SEO price pages (docs/UX_IA.md §3 «الفوتر»).
    { label: locale === "ar" ? "أسعار قطع المصاعد" : "Elevator part prices", href: "/prices" },
  ]);

  // The market's services. Installation, maintenance and repair are an open
  // market (owner decision, 2026-12-06): verified providers send offers;
  // Montra does not do the work.
  const servicesLinks = open([
    { label: locale === "ar" ? "كل خدمات المصاعد" : "All elevator services", href: "/services" },
    { label: locale === "ar" ? "توريد قطع الغيار" : "Spare parts supply", href: "/items" },
    { label: locale === "ar" ? "تركيب مصعد" : "New installation", href: "/services/installation" },
    { label: locale === "ar" ? "تكلفة تركيب الأسانسير" : "Elevator installation cost", href: "/elevator-price-calculator" },
    { label: locale === "ar" ? "الصيانة والإصلاح" : "Maintenance & repair", href: "/services/maintenance" },
    { label: locale === "ar" ? "اطلب عروض فنيين وشركات" : "Get offers from technicians", href: "/technicians/request" },
    { label: locale === "ar" ? "دليل الفنيين والشركات" : "Technician directory", href: "/technicians" },
    { label: locale === "ar" ? "المناقصات" : "Tenders", href: "/tenders" },
    { label: locale === "ar" ? "أداة قائمة المواد (مجانًا)" : "Free bill-of-materials tool", href: "/projects/tool" },
    { label: locale === "ar" ? "سوق المستعمل" : "Used market", href: "/used" },
  ]);

  const companyLinks = [
    { label: t.nav.blog, href: "/blog" },
    { label: locale === "ar" ? "دليل الصيانة" : "Maintenance Guides", href: "/guides" },
    { label: locale === "ar" ? "أكواد الأعطال" : "Fault codes", href: "/fault-codes" },
    { label: t.nav.about, href: "/about" },
    // Rendered only when at least one project is published (server-checked).
    ...(showProjectsGallery
      ? [{ label: locale === "ar" ? "مشاريع منفّذة" : "Completed projects", href: "/projects-gallery" }]
      : []),
    { label: t.nav.howItWorks, href: "/how-it-works" },
    { label: locale === "ar" ? "بيع على مونترا" : "Sell on Montra", href: "/join" },
    { label: t.nav.support, href: "/contact" },
  ];

  const trustLinks = [
    { label: t.footer.warranty, href: "/warranty" },
    { label: t.loyalty.navLink, href: "/rewards" },
    { label: t.footer.termsOfService, href: "/terms" },
    { label: t.footer.privacyPolicy, href: "/privacy" },
    { label: locale === "ar" ? "حذف الحساب" : "Delete your account", href: "/account/delete" },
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
  // One address when support answers on the main one.
  const emails = [...new Set([contact.email, contact.supportEmail])].filter(Boolean) as string[];
  const address =
    (locale === "ar" ? contact.address : contact.addressEn || contact.address) ?? "";
  const mapsHref = externalHref(contact.mapsUrl);

  const groups = [
    { id: "marketplace", title: t.footer.marketplace, links: marketplaceLinks },
    { id: "services", title: locale === "ar" ? "الخدمات" : "Services", links: servicesLinks },
    { id: "company", title: t.footer.company, links: companyLinks },
    { id: "trust", title: t.footer.trust, links: trustLinks },
  ];

  return (
    <footer
      // Clearance for the floating «مساعدة» button (HelpFab: 48px tall, 16px/24px
      // off the bottom), so the last footer line always scrolls clear of it.
      className="relative mt-8 overflow-hidden bg-ink pb-[72px] text-ink-foreground md:mt-12 lg:pb-[88px]"
    >

      <div className="container mx-auto px-3 sm:px-5 lg:px-8">
        <div className="grid grid-cols-1 gap-4 py-6 sm:grid-cols-2 sm:gap-6 lg:grid-cols-12 lg:gap-5 lg:py-10">
          {/* brand */}
          <div className="space-y-2 sm:col-span-2 lg:col-span-2">
            <MontraLogo size="md" variant="mono" className="text-ink-foreground" />
            <p className="max-w-xs text-sm leading-relaxed text-on-ink-muted">
              {locale === "ar" ? "سوق المصاعد، في مكان واحد: عملاء، فنيون، شركات، تجار، ومصانع." : "The elevator market, in one place: customers, technicians, companies, traders and factories."}
            </p>
          </div>

          {/* Link groups: collapsible rows on phones and tablets, open
              columns on desktop. The links stay in the DOM either way. */}
          <div className="divide-y divide-on-ink-line/25 border-y border-on-ink-line/25 sm:col-span-2 lg:contents">
            {groups.map((group) => {
              const open = openGroup === group.id;
              return (
                <div key={group.id} className="lg:col-span-2 lg:border-0">
                  <button
                    type="button"
                    onClick={() => setOpenGroup(open ? null : group.id)}
                    aria-expanded={open}
                    aria-controls={`footer-${group.id}`}
                    className="flex w-full items-center justify-between py-4 text-sm font-semibold text-ink-foreground lg:hidden"
                  >
                    {group.title}
                    <ChevronDown
                      className={cn(
                        "h-4 w-4 text-muted-foreground transition-transform duration-200",
                        open && "rotate-180",
                      )}
                    />
                  </button>
                  <p className="mb-2 hidden text-sm font-semibold text-ink-foreground lg:block">
                    {group.title}
                  </p>
                  <ul
                    id={`footer-${group.id}`}
                    className={cn(
                      "-mt-1 grid grid-cols-2 gap-x-4 pb-3 text-sm lg:mt-0 lg:block lg:space-y-0.5 lg:pb-0",
                      !open && "hidden",
                    )}
                  >
                    {group.links.map((link) => (
                      <li key={link.href + link.label}>
                        <Link
                          href={link.href}
                          className="group inline-flex min-h-9 items-center gap-1.5 text-on-ink-muted transition-colors duration-200 hover:text-ink-foreground lg:min-h-8"
                        >
                          <span className="h-1 w-0 rounded-full bg-action-on-ink transition-all duration-200 group-hover:w-2.5" />
                          {link.label}
                        </Link>
                      </li>
                    ))}
                  </ul>
                </div>
              );
            })}
          </div>

          {/* contact */}
          <div className="space-y-2 sm:col-span-2 lg:col-span-2">
            <p className="hidden text-sm font-semibold text-ink-foreground lg:block">
              {t.footer.contactInfo}
            </p>
            <ul className="space-y-1.5 text-sm text-on-ink-muted">
              {phones.map((phone) => (
                <li key={phone}>
                  <a
                    href={`tel:${phone.replace(/[^\d+]/g, "")}`}
                    className="flex min-h-11 items-center gap-2.5 transition-colors duration-200 hover:text-ink-foreground"
                  >
                    <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-ink-2 text-action-on-ink">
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
                    className="flex min-h-11 items-center gap-2.5 transition-colors duration-200 hover:text-ink-foreground"
                  >
                    <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-ink-2 text-action-on-ink">
                      <Mail className="h-4 w-4" />
                    </span>
                    <span dir="ltr">{email}</span>
                  </a>
                </li>
              ))}
              {address ? (
                <li className="flex items-start gap-2.5">
                  <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-ink-2 text-action-on-ink">
                    <MapPin className="h-4 w-4" />
                  </span>
                  {mapsHref ? (
                    <a
                      href={mapsHref}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="pt-1 transition-colors duration-200 hover:text-ink-foreground"
                    >
                      {address}
                    </a>
                  ) : (
                    <span className="pt-1">{address}</span>
                  )}
                </li>
              ) : null}
              {contact.businessHours ? (
                <li className="flex items-start gap-2.5">
                  <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-ink-2 text-action-on-ink">
                    <Clock className="h-4 w-4" />
                  </span>
                  <span className="pt-1">{contact.businessHours}</span>
                </li>
              ) : null}
            </ul>
            {socials.length > 0 ? (
              <div className="flex flex-wrap gap-2 pt-1">
                {socials.map(({ Icon, label, href }) => (
                  <a
                    key={label}
                    href={href}
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label={label}
                    className="flex h-11 w-11 items-center justify-center rounded-lg border border-on-ink-line bg-ink-2 text-on-ink-muted transition-all duration-200 hover:-translate-y-0.5 hover:border-electric/40 hover:text-electric hover:shadow-sm"
                  >
                    <Icon className="h-4 w-4" />
                  </a>
                ))}
              </div>
            ) : null}
          </div>
        </div>
      </div>

      <div className="border-t border-on-ink-line">
        <div className="container mx-auto flex flex-col items-center justify-between gap-1 px-3 py-3 text-xs text-on-ink-muted sm:flex-row sm:px-5 lg:px-8">
          <p>
            © {new Date().getFullYear()} {locale === "ar" ? "مونترا ماركت بليس" : "Montra Marketplace"}. {t.footer.allRightsReserved}
          </p>
          <p className="font-medium tracking-wide">{t.brand.shortTagline}</p>
        </div>
      </div>
    </footer>
  );
}
