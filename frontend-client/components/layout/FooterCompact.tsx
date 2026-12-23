"use client";

/**
 * One navy row instead of the full site footer, on pages where the customer is deciding
 * something (chrome.ts `usesCompactFooter`): who we are, help, the warranty, the terms and
 * privacy, WhatsApp. The links start after the name, clear of the floating «مساعدة» button.
 */
import Link from "next/link";
import { useSiteConfig } from "@/components/providers/site-config-provider";
import { useI18n } from "@/lib/i18n";
import { whatsappHref } from "@/lib/site-config";

export function FooterCompact() {
  const { t, locale } = useI18n();
  const ar = locale === "ar";
  const { contact } = useSiteConfig();
  const wa = whatsappHref(contact.whatsapp, ar ? "السلام عليكم، أحتاج مساعدة في طلب على مونترا." : "Hello, I need help with a request on Montra.");
  const links = [
    { href: "/contact", label: ar ? "المساعدة" : "Help" },
    { href: "/warranty", label: t.footer.warranty },
    { href: "/terms", label: t.footer.termsOfService },
    { href: "/privacy", label: t.footer.privacyPolicy },
  ];
  const cls = "focus-ring flex min-h-11 items-center rounded-xs text-ink-foreground underline-offset-4 hover:underline";
  return (
    <footer className="mt-8 bg-ink text-sm text-on-ink-muted">
      <div className="mx-auto flex max-w-[1200px] flex-wrap items-center gap-x-7 px-4 py-3 lg:px-8">
        <span>
          © {new Date().getFullYear()} {ar ? "مونترا" : "Montra"}
        </span>
        <nav aria-label={ar ? "روابط المساعدة والشروط" : "Help and terms"} className="flex flex-wrap items-center gap-x-7">
          {links.map((l) => (
            <Link key={l.href} href={l.href} className={cls}>
              {l.label}
            </Link>
          ))}
          {wa ? (
            <a href={wa} target="_blank" rel="noopener noreferrer" className={cls}>
              {ar ? "واتساب" : "WhatsApp"}
            </a>
          ) : null}
        </nav>
      </div>
    </footer>
  );
}
