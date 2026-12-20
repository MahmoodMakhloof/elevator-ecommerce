"use client";

/**
 * The page a friend's WhatsApp invite opens when the app is not installed. The code itself is
 * stored by the site-wide first-touch capture (lib/attribution/capture.ts reads /invite/<CODE>)
 * and is sent with the OTP sign-up, where the server binds the new account to the inviter.
 *
 * 2026-12-21 redesign (owner): the home's photo band with the invite (badge, title, the saved
 * code, sign up), then what Montra gives, «ابدأ بما تحتاجه» (the home's needs list) and the
 * two apps. A visitor who is already signed in gets «ابدأ الآن» instead of «سجّل الآن».
 */
import Image from "next/image";
import Link from "next/link";
import { BadgeCheck, Download, Gift, MessageSquare, UserPlus, Users, Wrench, type LucideIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useI18n } from "@/lib/i18n";
import { useHomeCopy } from "@/lib/i18n/home";
import { homeNeeds } from "@/lib/home/needs";
import { REFERRAL_COPY } from "@/lib/referral/copy";
import { useAuthStore } from "@/lib/store/auth.store";

const BENEFIT_ICONS: LucideIcon[] = [BadgeCheck, Wrench, Users];

export function InviteLanding({ code }: { code: string | null }) {
  const { locale, dir } = useI18n();
  const hc = useHomeCopy();
  const c = REFERRAL_COPY[locale === "en" ? "en" : "ar"];
  const signedIn = useAuthStore((s) => !!s.user);
  const needs = homeNeeds(hc.needs.inspectTitle);

  return (
    <div dir={dir} className="bg-background">
      <section className="relative isolate overflow-hidden bg-ink text-ink-foreground">
        <Image src="/media/cabin-panoramic-glass.webp" alt="" fill priority sizes="100vw" className="-z-10 object-cover" />
        <div aria-hidden className="absolute inset-0 -z-10 bg-ink/85" />
        <div className="mx-auto flex max-w-2xl flex-col items-center gap-4 px-5 pb-16 pt-10 text-center lg:pb-20 lg:pt-16">
          <span className="inline-flex items-center gap-2 rounded-full bg-ink-2 px-3 py-1 text-[13px] font-semibold">
            <Gift aria-hidden className="size-4 text-signal" strokeWidth={1.75} />
            {c.landingBadge}
          </span>
          <h1 className="m-0 text-balance text-[28px] font-bold leading-[1.4] lg:text-[40px]">{c.landingTitle}</h1>
          <p className="m-0 max-w-xl text-[15px] leading-[1.8] text-on-ink-muted lg:text-base">{c.landingBody}</p>
          {code ? (
            <div className="flex flex-col items-center gap-1 rounded-lg border border-on-ink-line bg-ink-2 px-5 py-3">
              <span className="text-xs text-on-ink-muted">{c.codeLabel}</span>
              <span dir="ltr" className="text-xl font-bold tracking-[0.2em] tabular-nums">
                {code}
              </span>
              <span className="text-xs text-on-ink-muted">{c.codeNote}</span>
            </div>
          ) : null}
          <div className="mt-2 flex w-full flex-col gap-3 sm:w-auto sm:flex-row">
            <Button asChild size="lg" variant="electric" className="h-12 sm:min-w-48">
              <Link href={signedIn ? "/" : "/login?redirect=/market"}>
                <UserPlus className="size-5" aria-hidden />
                {signedIn ? c.start : c.signUp}
              </Link>
            </Button>
            <Link
              href="/market"
              className="focus-ring press inline-flex h-12 items-center justify-center gap-2 rounded-md border border-on-ink-line px-5 text-[15px] font-semibold text-ink-foreground hover:border-action-on-ink sm:min-w-48"
            >
              <MessageSquare className="size-5" aria-hidden />
              {c.request}
            </Link>
          </div>
        </div>
      </section>

      <div className="relative mx-auto -mt-8 flex max-w-4xl flex-col gap-8 px-4 pb-14">
        <section aria-labelledby="invite-benefits" className="rounded-lg bg-card p-5 shadow-2 lg:p-6">
          <h2 id="invite-benefits" className="m-0 mb-4 text-lg font-bold">
            {c.benefitsTitle}
          </h2>
          <ul className="m-0 grid list-none gap-4 p-0 md:grid-cols-3">
            {c.benefits.map(([title, body], i) => {
              const Icon = BENEFIT_ICONS[i] ?? BadgeCheck;
              return (
                <li key={title} className="flex items-start gap-3">
                  <span aria-hidden className="grid size-11 shrink-0 place-items-center rounded-full bg-action-soft text-action-text">
                    <Icon className="size-5" strokeWidth={1.75} />
                  </span>
                  <span className="flex min-w-0 flex-col gap-1">
                    <span className="text-[15px] font-semibold">{title}</span>
                    <span className="text-sm leading-relaxed text-muted-foreground">{body}</span>
                  </span>
                </li>
              );
            })}
          </ul>
        </section>

        <section aria-labelledby="invite-needs" className="flex flex-col gap-3">
          <h2 id="invite-needs" className="m-0 text-lg font-bold">
            {c.needsTitle}
          </h2>
          <ul className="m-0 grid list-none grid-cols-2 gap-2 p-0 sm:grid-cols-4">
            {needs.map(({ key, href, icon: Icon }) => (
              <li key={key}>
                <Link href={href} className="focus-ring press flex h-full items-center gap-2 rounded-lg bg-card p-3 text-sm font-semibold shadow-1">
                  <Icon aria-hidden className="size-5 shrink-0 text-action-text" strokeWidth={1.75} />
                  {hc.needs[key]}
                </Link>
              </li>
            ))}
          </ul>
        </section>

        <section aria-labelledby="invite-apps" className="flex flex-col gap-3">
          <h2 id="invite-apps" className="m-0 text-lg font-bold">
            {c.appTitle}
          </h2>
          <div className="grid grid-cols-2 gap-2">
            {(
              [
                ["customer", c.appCustomer],
                ["business", c.appBusiness],
              ] as const
            ).map(([app, label]) => (
              <a
                key={app}
                href={`/download/${app}`}
                className="focus-ring press flex min-h-12 items-center justify-center gap-2 rounded-lg bg-ink px-3 text-sm font-semibold text-ink-foreground"
              >
                <Download aria-hidden className="size-5" strokeWidth={1.75} />
                {label}
              </a>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}
