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

export function Footer() {
  return (
    <footer className="mt-16 border-t border-border/70 bg-gradient-to-b from-background to-muted/40">
      <div className="container mx-auto px-4 sm:px-6 lg:px-8">
        <div className="grid gap-8 py-10 sm:grid-cols-2 md:grid-cols-4 md:gap-10">
          <div className="space-y-3">
            <p className="text-2xl font-bold">MontraLifts</p>
            <p className="text-sm text-muted-foreground">
              Professional elevator solutions for modern buildings. Premium spare parts, expert maintenance, and trusted partnerships.
            </p>
          </div>

          <div>
            <p className="text-sm font-semibold uppercase tracking-wide text-muted-foreground">
              Quick links
            </p>
            <ul className="mt-4 space-y-2 text-sm">
              {quickLinks.map((link) => (
                <li key={link.href}>
                  <Link
                    href={link.href}
                    className="text-muted-foreground hover:text-primary"
                  >
                    {link.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          <div className="space-y-3 text-sm text-muted-foreground">
            <p className="text-sm font-semibold uppercase tracking-wide">
              Contact
            </p>
            <p className="flex items-center gap-2">
              <Phone className="h-4 w-4" /> +20 XXX XXX XXXX
            </p>
            <p className="flex items-center gap-2">
              <Mail className="h-4 w-4" /> info@montralifts.com
            </p>
            <p className="flex items-start gap-2">
              <MapPin className="mt-1 h-4 w-4" />
              Cairo, Egypt
            </p>
          </div>

          <div className="space-y-3">
            <p className="text-sm font-semibold uppercase tracking-wide text-muted-foreground">
              Follow us
            </p>
            <div className="flex gap-3">
              {[Facebook, Linkedin, Instagram].map((Icon, index) => (
                <span
                  key={index}
                  className="flex h-10 w-10 items-center justify-center rounded-full border border-border/80 text-muted-foreground transition hover:border-primary hover:text-primary cursor-pointer"
                >
                  <Icon className="h-4 w-4" />
                </span>
              ))}
            </div>
          </div>
        </div>
      </div>
      <div className="border-t border-border/50">
        <div className="container mx-auto px-4 py-6 text-center text-xs text-muted-foreground sm:px-6 lg:px-8">
          © {new Date().getFullYear()} MontraLifts. All rights reserved.
        </div>
      </div>
    </footer>
  );
}
