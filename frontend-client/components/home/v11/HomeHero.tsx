"use client";

/**
 * Home hero: the platform's one promise as the page's only h1, on the page's
 * one navy band, and one thing to do there: «اسأل مساعد مونترا». Submitting
 * opens the floating assistant with the question already sent
 * (openChat(message)); it answers, and acts after the visitor confirms.
 * The four services (ServicesSection) overlap the band's lower edge, so a phone
 * shows the promise, the field and every service on its first screen. Desktop
 * adds the tower scene (HeroScene) and «الأكثر طلبًا»: what customers search
 * for most, as links into the catalogue search.
 *
 * The h1, the body and the links are plain server-rendered HTML (no data),
 * so they paint at once; the scene animates after.
 */
import Link from "next/link";
import { Boxes, ClipboardList, PanelsTopLeft, Wrench, type LucideIcon } from "lucide-react";
import { useHomeCopy } from "@/lib/i18n/home";
import { offerRequestHref } from "@/lib/services/offer-request";
import { AskAssistant } from "./AskAssistant";
import { HeroScene } from "./HeroScene";

type ServiceKey = "market" | "techs" | "tenders" | "cabin";

/** The four services, in the order a visitor usually needs them. Shared with ServicesSection. */
export const SERVICE_LINKS: Array<{ key: ServiceKey; href: string; icon: LucideIcon }> = [
  { key: "market", href: "/market", icon: Boxes },
  { key: "techs", href: offerRequestHref(), icon: Wrench },
  { key: "tenders", href: "/tenders/new", icon: ClipboardList },
  { key: "cabin", href: "/studio", icon: PanelsTopLeft },
];

export function HomeHero() {
  const c = useHomeCopy();
  const [before, after] = c.hero.title.split(c.hero.titleMark);

  return (
    <section aria-labelledby="home-title" className="overflow-hidden bg-ink text-ink-foreground">
      <div className="mx-auto grid max-w-6xl items-center gap-8 px-5 pb-[92px] pt-7 lg:grid-cols-[minmax(0,1fr)_minmax(0,27rem)] lg:gap-12 lg:px-8 lg:pb-28 lg:pt-10">
        <div className="flex min-w-0 flex-col items-start gap-5 lg:gap-6">
          <div className="flex flex-col gap-2 lg:gap-3">
            <h1 id="home-title" className="m-0 max-w-[20ch] text-[28px] font-bold leading-[1.45] lg:text-[46px] lg:leading-[1.45]">
              {after !== undefined ? (
                <>
                  {before}
                  {/* The mark and the comma after it stay on one line; the rest starts the next. */}
                  <span className="whitespace-nowrap">
                    <span className="inline-block leading-[1.2] shadow-[inset_0_-0.22em_0_hsl(var(--action))]">{c.hero.titleMark}</span>
                    {after.match(/^[،,]/)?.[0] ?? ""}
                  </span>
                  {/^[،,]/.test(after) ? <br /> : null}
                  {after.replace(/^[،,]/, "")}
                </>
              ) : (
                c.hero.title
              )}
            </h1>
            <p className="m-0 max-w-[34rem] text-base leading-[1.65] text-on-ink-muted lg:text-lg">{c.hero.body}</p>
          </div>

          <AskAssistant className="max-w-[36rem]" />

          <nav aria-label={c.hero.popular} className="hidden flex-wrap items-center gap-2 lg:flex">
            <span className="me-1 text-[15px] text-on-ink-muted">{c.hero.popular}</span>
            {c.browse.searches.map(([label, q]) => (
              <Link
                key={q}
                href={`/items?search=${encodeURIComponent(q)}`}
                className="focus-ring press inline-flex min-h-11 items-center rounded-full bg-ink-2 px-4 text-[15px] font-semibold text-ink-foreground transition-colors hover:bg-ink-3"
              >
                {label}
              </Link>
            ))}
          </nav>
        </div>

        <HeroScene label={c.hero.scene.label} cards={c.hero.scene} className="hidden lg:block" />
      </div>
    </section>
  );
}
