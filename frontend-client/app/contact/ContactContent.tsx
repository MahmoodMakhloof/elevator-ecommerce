"use client";

/**
 * Public contact page: reachable without signing in (the old «الدعم» link led
 * visitors to the login wall). Numbers, email and hours come from the admin's
 * site settings; the FAQ is the home page's; signed-in customers also get a
 * link to their support tickets.
 */
import Link from "next/link";
import { Clock, LifeBuoy, Mail, MessageCircle, Phone } from "lucide-react";
import { FaqSection } from "@/components/home/v11/FaqSection";
import { useSiteConfig } from "@/components/providers/site-config-provider";
import { useAuthStore } from "@/lib/store/auth.store";
import { useI18n } from "@/lib/i18n";
import { whatsappHref } from "@/lib/site-config";

const ROW =
  "focus-ring flex min-h-14 items-center gap-4 rounded-lg bg-card p-4 shadow-1 hover:bg-well";

export function ContactContent() {
  const { locale } = useI18n();
  const L = (ar: string, en: string) => (locale === "ar" ? ar : en);
  const { contact } = useSiteConfig();
  const user = useAuthStore((s) => s.user);
  const wa = whatsappHref(contact.whatsapp, L("أحتاج مساعدة بخصوص مصعد", "I need help with an elevator"));
  const phones = [contact.phonePrimary, contact.phoneSecondary].filter(Boolean) as string[];
  const email = contact.supportEmail || contact.email;

  return (
    <>
      <section aria-labelledby="contact-title" className="mx-auto flex max-w-3xl flex-col gap-6 px-5 py-10 lg:px-8 lg:py-14">
        <div className="flex flex-col gap-2">
          <h1 id="contact-title" className="m-0 text-2xl font-bold leading-[1.35] lg:text-3xl">
            {L("تواصل مع مونترا", "Contact Montra")}
          </h1>
          <p className="m-0 text-[15px] text-muted-foreground">
            {L("نرد عليك بأسرع وقت. اختر الطريقة الأنسب لك.", "We reply as fast as we can. Pick whichever suits you.")}
          </p>
        </div>

        <ul className="m-0 flex list-none flex-col gap-3 p-0">
          {wa ? (
            <li>
              <a href={wa} target="_blank" rel="noopener noreferrer" className={ROW}>
                <MessageCircle aria-hidden className="size-6 shrink-0 text-action-text" strokeWidth={1.75} />
                <span className="font-semibold">{L("راسلنا على واتساب", "Message us on WhatsApp")}</span>
              </a>
            </li>
          ) : null}
          {phones.map((p) => (
            <li key={p}>
              <a href={`tel:${p.replace(/\s/g, "")}`} className={ROW}>
                <Phone aria-hidden className="size-6 shrink-0 text-action-text" strokeWidth={1.75} />
                <span className="flex flex-col">
                  <span className="font-semibold">{L("اتصل بنا", "Call us")}</span>
                  <bdi dir="ltr" className="text-sm text-muted-foreground">{p}</bdi>
                </span>
              </a>
            </li>
          ))}
          {email ? (
            <li>
              <a href={`mailto:${email}`} className={ROW}>
                <Mail aria-hidden className="size-6 shrink-0 text-action-text" strokeWidth={1.75} />
                <span className="flex min-w-0 flex-col">
                  <span className="font-semibold">{L("البريد الإلكتروني", "Email")}</span>
                  <bdi dir="ltr" className="break-all text-sm text-muted-foreground">{email}</bdi>
                </span>
              </a>
            </li>
          ) : null}
          {contact.businessHours ? (
            <li className="flex items-center gap-4 rounded-lg bg-card p-4 shadow-1">
              <Clock aria-hidden className="size-6 shrink-0 text-muted-foreground" strokeWidth={1.75} />
              <span className="flex flex-col">
                <span className="font-semibold">{L("مواعيد العمل", "Working hours")}</span>
                <span className="text-sm text-muted-foreground">{contact.businessHours}</span>
              </span>
            </li>
          ) : null}
          {user ? (
            <li>
              <Link href="/support" className={ROW}>
                <LifeBuoy aria-hidden className="size-6 shrink-0 text-action-text" strokeWidth={1.75} />
                <span className="font-semibold">{L("تذاكر الدعم الخاصة بي", "My support tickets")}</span>
              </Link>
            </li>
          ) : null}
        </ul>
      </section>
      <FaqSection />
    </>
  );
}
