"use client";

/**
 * T-Request on the web. Phones: the screen of the reference — a 60px bar
 * («طلب سعر سريع» · «30 ثانية»), the photo hero, the voice note, the name,
 * the chips, and the send button pinned in the thumb zone. Desktop: the same
 * form in the main column, how the market works in the aside.
 *
 * SEO: the keyword h1 (MSA) and the intro are visible from lg up and stay in
 * the page for phones (h1 visually hidden, the AppBar carries the short
 * label); «كيف يعمل» follows the form on phones instead of being dropped.
 */
import { Suspense } from "react";
import Link from "next/link";
import { BadgeCheck, Camera, ClipboardList, MessagesSquare, Phone, Store } from "lucide-react";
import { PartRequestForm } from "@/components/market/PartRequestForm";
import { FeatureScene } from "@/components/motion/FeatureScene";
import { AppBar } from "@/components/v2/AppBar";
import { OfflineBanner } from "@/components/v2/StateView";
import { useAuthStore } from "@/lib/store/auth.store";
import { isVerifiedPro, proRole } from "@/lib/home/pro";
import { useAccountCopy } from "@/lib/i18n/account";
import { useV2 } from "@/lib/i18n/v2";

const STEP_ICONS = [Camera, Store, MessagesSquare, Phone];

function FormWaiting() {
  return (
    <div aria-busy="true" className="flex flex-1 flex-col gap-4">
      <div className="skeleton h-[250px] rounded-xl" />
      <div className="skeleton h-[72px] rounded-lg" />
      <div className="skeleton h-12 rounded-md" />
    </div>
  );
}

export function MarketLanding() {
  const c = useV2();
  const user = useAuthStore((s) => s.user);
  const verifyCopy = useAccountCopy().verifyCard;
  // Pro prices are for a technician or a company; a building owner is not asked.
  const pro = isVerifiedPro(user) ? null : proRole(user);

  return (
    <div data-v2 className="flex min-h-[100dvh] flex-col bg-background lg:min-h-0">
      <div className="lg:hidden">
        <AppBar
          back={{ href: "/", label: c.nav.back }}
          title={c.market.requestTitle}
          as="p"
          trailing={<span className="text-xs font-medium text-muted-foreground">{c.market.seconds}</span>}
        />
      </div>

      <div className="mx-auto grid w-full max-w-6xl flex-1 gap-8 px-4 pt-4 lg:grid-cols-[minmax(0,1fr)_360px] lg:px-8 lg:py-10">
        <section className="flex flex-col gap-4 lg:rounded-lg lg:bg-card lg:p-6 lg:shadow-1">
          <div className="flex flex-col gap-2 max-lg:sr-only">
            <div className="flex items-baseline justify-between gap-3">
              <h1 className="m-0 text-[22px] font-bold leading-[1.35]">{c.market.seoH1}</h1>
              <span className="shrink-0 text-[13px] text-muted-foreground">{c.market.seconds}</span>
            </div>
            <p className="m-0 text-sm leading-[1.7] text-muted-foreground">{c.market.seoIntro}</p>
          </div>
          <OfflineBanner />
          {/* The form reads the address (a product's link fills it), so it waits for the browser: a page of its own size meanwhile. */}
          <Suspense fallback={<FormWaiting />}>
            <PartRequestForm sticky />
          </Suspense>
        </section>

        <aside className="flex flex-col gap-4 pb-8 lg:pb-0">
          <FeatureScene scene="market" />
          <section className="rounded-lg bg-card p-5 shadow-1">
            <h2 className="m-0 mb-4 text-base font-semibold">{c.market.howTitle}</h2>
            <p className="m-0 mb-4 text-[13px] leading-[1.7] text-muted-foreground lg:hidden">{c.market.seoIntro}</p>
            <ol className="m-0 flex list-none flex-col gap-4 p-0">
              {c.market.how.map(([title, body], i) => {
                const Icon = STEP_ICONS[i];
                return (
                  <li key={title} className="flex gap-3">
                    <span aria-hidden className="grid size-10 shrink-0 place-items-center rounded-md bg-action-soft text-action-text">
                      <Icon className="size-5" strokeWidth={1.75} />
                    </span>
                    <span className="flex flex-col gap-1">
                      <span className="text-[15px] font-semibold">
                        <span className="tabular">{i + 1}.</span> {title}
                      </span>
                      <span className="text-[13px] leading-relaxed text-muted-foreground">{body}</span>
                    </span>
                  </li>
                );
              })}
            </ol>
          </section>
          {user && (
            <Link href="/market/requests" className="focus-ring press flex min-h-12 items-center gap-3 rounded-lg bg-card px-4 text-[15px] font-semibold shadow-1">
              <ClipboardList aria-hidden className="size-5 text-action-text" strokeWidth={1.75} />
              {c.market.myRequests}
            </Link>
          )}
          {pro && (
            <Link href="/profile/verification" className="focus-ring press flex items-center gap-3 rounded-lg bg-card p-4 shadow-1">
              <BadgeCheck aria-hidden className="size-5 shrink-0 text-action-text" strokeWidth={1.75} />
              <span className="flex flex-col gap-1">
                <span className="text-[15px] font-semibold">{verifyCopy[pro].action}</span>
                <span className="text-[13px] text-muted-foreground">{verifyCopy[pro].points[2]}</span>
              </span>
            </Link>
          )}
        </aside>
      </div>
    </div>
  );
}
