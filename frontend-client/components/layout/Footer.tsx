"use client";

import Link from "next/link";
import { useI18n } from "@/lib/i18n";
import {
  Mail,
  Phone,
  MapPin,
  Facebook,
  Linkedin,
  Instagram,
} from "lucide-react";

export function Footer() {
  const { t } = useI18n();

  const quickLinks = [
    { label: t.nav.howItWorks, href: "/how-it-works" },
    { label: t.nav.traders, href: "/traders" },
    { label: t.nav.items, href: "/items" },
    { label: t.nav.support, href: "/support" },
  ];

  const resources = [
    { label: t.nav.projects, href: "/projects/new" },
    { label: t.nav.categories, href: "/categories" },
    { label: t.nav.orders, href: "/orders" },
    { label: t.common.contactUs, href: "/support" },
  ];
  return (
    <footer className="mt-16 border-t border-border/70 bg-gradient-to-b from-background to-muted/40">
      <div className="container mx-auto px-4 sm:px-6 lg:px-8">
        <div className="grid gap-8 py-12 sm:grid-cols-2 md:grid-cols-4 md:gap-10">
          <div className="space-y-4">
            <p className="text-2xl font-bold">ElevateX</p>
            <p className="text-sm text-muted-foreground leading-relaxed">
              {t.footer.description}
            </p>
          </div>

          <div>
            <p className="text-sm font-semibold uppercase tracking-wide text-muted-foreground mb-4">
              {t.footer.quickLinks}
            </p>
            <ul className="space-y-3 text-sm">
              {quickLinks.map((link) => (
                <li key={link.href}>
                  <Link
                    href={link.href}
                    className="text-muted-foreground hover:text-primary transition-colors"
                  >
                    {link.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          <div>
            <p className="text-sm font-semibold uppercase tracking-wide text-muted-foreground mb-4">
              {t.footer.support}
            </p>
            <ul className="space-y-3 text-sm">
              {resources.map((link) => (
                <li key={link.href}>
                  <Link
                    href={link.href}
                    className="text-muted-foreground hover:text-primary transition-colors"
                  >
                    {link.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          <div className="space-y-4">
            <p className="text-sm font-semibold uppercase tracking-wide text-muted-foreground">
              {t.footer.contactInfo}
            </p>
            <div className="space-y-3 text-sm text-muted-foreground">
              <p className="flex items-center gap-2">
                <Phone className="h-4 w-4 flex-shrink-0" /> 
                <a href="tel:+201005551212" className="hover:text-primary transition-colors">
                  +20 100 555 1212
                </a>
              </p>
              <p className="flex items-center gap-2">
                <Mail className="h-4 w-4 flex-shrink-0" /> 
                <a href="mailto:hello@elevatex.io" className="hover:text-primary transition-colors">
                  hello@elevatex.io
                </a>
              </p>
              <p className="flex items-start gap-2">
                <MapPin className="mt-1 h-4 w-4 flex-shrink-0" />
                <span>Smart Village, Giza, Egypt</span>
              </p>
            </div>
            <div className="pt-2">
              <p className="text-sm font-semibold uppercase tracking-wide text-muted-foreground mb-3">
                {t.common.followUs || "Follow us"}
              </p>
              <div className="flex gap-3">
                {[Facebook, Linkedin, Instagram].map((Icon) => (
                  <button
                    key={Icon.displayName}
                    className="flex h-10 w-10 items-center justify-center rounded-full border border-border/80 text-muted-foreground transition hover:border-primary hover:text-primary hover:bg-primary/5"
                  >
                    <Icon className="h-4 w-4" />
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>
      <div className="border-t border-border/50">
        <div className="container mx-auto px-4 py-6 text-center text-xs text-muted-foreground sm:px-6 lg:px-8">
          © {new Date().getFullYear()} ElevateX. {t.footer.allRightsReserved}
        </div>
      </div>
    </footer>
  );
}
