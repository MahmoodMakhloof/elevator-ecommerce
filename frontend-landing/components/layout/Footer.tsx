"use client";

import Link from "next/link";
import {
  Mail,
  Phone,
  MapPin,
  Facebook,
  Linkedin,
  Instagram,
} from "lucide-react";

const quickLinks = [
  { label: "About", href: "#about" },
  { label: "Services", href: "#services" },
  { label: "Portfolio", href: "#portfolio" },
  { label: "Contact", href: "#contact" },
];

type FooterProps = {
  locale?: "ar" | "en";
};

export function Footer({ locale = "ar" }: FooterProps) {
  return (
    <footer className="border-t border-border bg-background">
      <div className="container-custom">
        <div className="grid gap-8 py-12 sm:grid-cols-2 md:grid-cols-4 md:gap-12">
          <div className="space-y-3">
            <p className="text-2xl font-bold text-foreground">MontraLifts</p>
            <p className="text-sm text-muted-foreground">
              Professional elevator solutions for modern buildings. Premium spare parts, expert maintenance, and trusted partnerships.
            </p>
          </div>

          <div>
            <p className="text-sm font-semibold uppercase tracking-wide text-foreground">
              Quick links
            </p>
            <ul className="mt-4 space-y-2 text-sm">
              {quickLinks.map((link) => (
                <li key={link.href}>
                  <Link
                    href={link.href}
                    className="text-muted-foreground transition hover:text-primary"
                  >
                    {link.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          <div className="space-y-3">
            <p className="text-sm font-semibold uppercase tracking-wide text-foreground">
              Contact
            </p>
            <p className="flex items-center gap-2 text-sm text-muted-foreground">
              <Phone className="h-4 w-4 flex-shrink-0" /> +20 XXX XXX XXXX
            </p>
            <p className="flex items-center gap-2 text-sm text-muted-foreground">
              <Mail className="h-4 w-4 flex-shrink-0" /> info@montralifts.com
            </p>
            <p className="flex items-start gap-2 text-sm text-muted-foreground">
              <MapPin className="mt-0.5 h-4 w-4 flex-shrink-0" />
              Cairo, Egypt
            </p>
          </div>

          <div className="space-y-3">
            <p className="text-sm font-semibold uppercase tracking-wide text-foreground">
              Follow us
            </p>
            <div className="flex gap-3">
              {[Facebook, Linkedin, Instagram].map((Icon, index) => (
                <a
                  key={index}
                  href="#"
                  className="flex h-10 w-10 items-center justify-center rounded-lg border border-border bg-secondary/50 text-muted-foreground transition hover:bg-primary/15 hover:text-primary hover:border-primary/50"
                >
                  <Icon className="h-4 w-4" />
                </a>
              ))}
            </div>
          </div>
        </div>
      </div>
      <div className="border-t border-border">
        <div className="container-custom py-6 text-center text-xs text-muted-foreground">
          © {new Date().getFullYear()} MontraLifts. All rights reserved.
        </div>
      </div>
    </footer>
  );
}
