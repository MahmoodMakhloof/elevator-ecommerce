"use client";

/**
 * The page a friend's WhatsApp invite opens when the app is not installed. The code itself is
 * stored by the site-wide first-touch capture (lib/attribution/capture.ts reads /invite/<CODE>)
 * and is sent with the OTP sign-up, where the server binds the new account to the inviter.
 */
import Link from "next/link";
import { Gift, MessageSquare, UserPlus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useI18n } from "@/lib/i18n";
import { REFERRAL_COPY } from "@/lib/referral/copy";

export function InviteLanding({ code }: { code: string | null }) {
  const { locale, dir } = useI18n();
  const c = REFERRAL_COPY[locale === "en" ? "en" : "ar"];
  return (
    <div className="container mx-auto flex min-h-[70vh] max-w-xl flex-col items-center justify-center gap-5 px-4 py-12 text-center" dir={dir}>
      <Gift className="size-10 text-action-text" aria-hidden />
      <h1 className="text-3xl font-bold tracking-tight">{c.landingTitle}</h1>
      <p className="text-[15px] leading-relaxed text-muted-foreground">{c.landingBody}</p>
      {code ? <p className="rounded-md bg-muted px-4 py-2 text-sm">{c.landingCode(code)}</p> : null}
      <div className="flex w-full flex-col gap-3 sm:flex-row">
        <Button asChild size="lg" variant="electric" className="flex-1">
          <Link href="/login?redirect=/market">
            <UserPlus className="size-5" aria-hidden />
            {c.signUp}
          </Link>
        </Button>
        <Button asChild size="lg" variant="outline" className="flex-1">
          <Link href="/market">
            <MessageSquare className="size-5" aria-hidden />
            {c.request}
          </Link>
        </Button>
      </div>
    </div>
  );
}
