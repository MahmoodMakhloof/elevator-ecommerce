"use client";

import Link from "next/link";
import { useI18n } from "@/lib/i18n";
import { MontraLogo } from "@/components/brand/MontraLogo";
import { TikTokIcon, XIcon } from "@/components/brand/SocialIcons";
import { TrustRow } from "@/components/ui/trust-row";
import { externalHref } from "@/lib/site-config";
import { useSiteConfig } from "@/components/providers/site-config-provider";
import { FOOTER_COLUMNS, FOOTER_TAGLINE, pick } from "@/lib/navigation/site-nav";
import { hasPublicRating, type ReviewSummary } from "@/lib/trust/types";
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
  Truck,
  Landmark,
  Star,
  type LucideIcon,
} from "lucide-react";

interface FooterProps {
  /** The gallery link only shows once at least one project is published (server-checked). */
  showProjectsGallery?: boolean;
  /** Public rating; the star item is omitted until it clears the review threshold. */
  reviewSummary?: ReviewSummary | null;
}

/**
 * Site footer on the navy band (navy in both themes). Brand + tagline and a
 * trust row, the four link columns from `FOOTER_COLUMNS`, then the contact
 * block and socials from the admin-managed site config.
 */
export function Footer({ showProjectsGallery = false, reviewSummary }: FooterProps) {
  const { t, locale } = useI18n();
  const config = useSiteConfig();
  const ar = locale === "ar";

  const columns = FOOTER_COLUMNS.map((col) => ({
    ...col,
    links: col.links.filter((l) => showProjectsGallery || l.href !== "/projects-gallery"),
  }));

  const trust: { icon: LucideIcon; label: React.ReactNode }[] = [
    ...(hasPublicRating(reviewSummary)
      ? [
          {
            icon: Star,
            label: ar
              ? `${reviewSummary.average.toFixed(1)} من 5 · ${reviewSummary.count} تقييم`
              : `${reviewSummary.average.toFixed(1)}/5 · ${reviewSummary.count} reviews`,
          },
        ]
      : []),
    { icon: ShieldCheck, label: ar ? "ضمان مكتوب" : "Written warranty" },
    { icon: Truck, label: ar ? "توصيل لكل المحافظات" : "Delivery to every governorate" },
    { icon: Landmark, label: ar ? "دفع آمن بالتحويل البنكي" : "Secure bank-transfer payment" },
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
  const address = (ar ? contact.address : contact.addressEn || contact.address) ?? "";
  const mapsHref = externalHref(contact.mapsUrl);

  const link =
    "inline-flex items-center py-1.5 text-navy-foreground/75 transition-colors hover:text-navy-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring rounded";
  const heading = "mb-2 text-small font-semibold text-navy-foreground";
  const contactIcon = (Icon: LucideIcon) => (
    <span className="grid h-8 w-8 shrink-0 place-items-center rounded bg-navy-foreground/10 text-navy-foreground">
      <Icon className="h-4 w-4" />
    </span>
  );

  return (
    <footer className="site-footer mt-20 bg-navy text-navy-foreground">
      <div className="container mx-auto px-4 sm:px-6 lg:px-8">
        {/* brand + trust */}
        <div className="flex flex-col gap-6 border-b border-navy-foreground/10 py-10 lg:flex-row lg:items-end lg:justify-between">
          <div className="max-w-md space-y-4">
            <MontraLogo size="lg" variant="mono" className="text-navy-foreground" />
            <p className="text-small text-navy-foreground/75">{pick(FOOTER_TAGLINE, locale)}</p>
          </div>
          <TrustRow tone="onNavy" items={trust} />
        </div>

        <div className="grid gap-10 py-10 lg:grid-cols-12 lg:gap-8">
          {/* link columns */}
          <nav
            aria-label={ar ? "روابط الموقع" : "Site links"}
            className="grid grid-cols-2 gap-x-6 gap-y-8 md:grid-cols-4 lg:col-span-8"
          >
            {columns.map((col) => (
              <div key={col.title.en}>
                <p className={heading}>{pick(col.title, locale)}</p>
                <ul className="text-small">
                  {col.links.map((l) => (
                    <li key={l.href}>
                      <Link href={l.href} className={link}>
                        {pick(l.label, locale)}
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </nav>

          {/* contact */}
          <div className="lg:col-span-4">
            <p className={heading}>{t.footer.contactInfo}</p>
            <ul className="space-y-1 text-small">
              {phones.map((phone) => (
                <li key={phone}>
                  <a href={`tel:${phone.replace(/[^\d+]/g, "")}`} className={`${link} gap-2.5`}>
                    {contactIcon(Phone)}
                    <span dir="ltr">{phone}</span>
                  </a>
                </li>
              ))}
              {emails.map((email) => (
                <li key={email}>
                  <a href={`mailto:${email}`} className={`${link} gap-2.5`}>
                    {contactIcon(Mail)}
                    <span dir="ltr">{email}</span>
                  </a>
                </li>
              ))}
              {address ? (
                <li className="flex items-start gap-2.5 py-1.5 text-navy-foreground/75">
                  {contactIcon(MapPin)}
                  {mapsHref ? (
                    <a
                      href={mapsHref}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="pt-1.5 transition-colors hover:text-navy-foreground"
                    >
                      {address}
                    </a>
                  ) : (
                    <span className="pt-1.5">{address}</span>
                  )}
                </li>
              ) : null}
              {contact.businessHours ? (
                <li className="flex items-start gap-2.5 py-1.5 text-navy-foreground/75">
                  {contactIcon(Clock)}
                  <span className="pt-1.5">{contact.businessHours}</span>
                </li>
              ) : null}
            </ul>
            {socials.length > 0 ? (
              <div className="mt-4 flex flex-wrap gap-2">
                {socials.map(({ Icon, label, href }) => (
                  <a
                    key={label}
                    href={href}
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label={label}
                    className="grid h-11 w-11 place-items-center rounded border border-navy-foreground/15 text-navy-foreground/75 transition-colors hover:border-navy-foreground/40 hover:text-navy-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    <Icon className="h-4 w-4" />
                  </a>
                ))}
              </div>
            ) : null}
          </div>
        </div>
      </div>

      <div className="border-t border-navy-foreground/10">
        <div className="container mx-auto flex flex-col items-center justify-between gap-2 px-4 py-5 text-caption text-navy-foreground/60 sm:flex-row sm:px-6 lg:px-8">
          <p>
            © {new Date().getFullYear()} {ar ? "مونترا" : "Montra"}. {t.footer.allRightsReserved}
          </p>
          <p className="font-medium">
            {ar
              ? "شركة مصاعد متكاملة: تركيب وصيانة وقطع غيار"
              : "A complete elevator company: installation, maintenance and spare parts"}
          </p>
        </div>
      </div>
    </footer>
  );
}
