"use client";

/**
 * Home hero (v12, 2026-12 redesign merged into v11): the platform's one
 * promise as the page's only h1, on the page's one navy band.
 *
 *   - «اسأل مساعد مونترا»: the hero's field asks the assistant. Submitting
 *     opens the floating assistant with the question already sent
 *     (openChat(message)); the assistant answers and acts after the
 *     visitor confirms.
 *   - Four shortcuts straight into the four services (part, technician,
 *     tender, cabin), filtered by the pilot like every other link.
 *   - The tower scene (HeroScene), then «الأكثر طلبًا»: what customers
 *     search for most, as links into the catalogue search.
 *
 * The h1, the body and the links are plain server-rendered HTML (no data),
 * so they paint at once; the scene animates after.
 */
import Link from "next/link";
import { useState, type FormEvent } from "react";
import { Bot, Boxes, CheckCircle2, ClipboardList, PanelsTopLeft, Wrench, type LucideIcon } from "lucide-react";
import { usePilot } from "@/components/providers/site-config-provider";
import { openChat } from "@/lib/chat/open";
import { useHomeCopy } from "@/lib/i18n/home";
import { isHrefOpen } from "@/lib/pilot";
import { offerRequestHref } from "@/lib/services/offer-request";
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
  const pilot = usePilot();
  const [question, setQuestion] = useState("");
  const shortcuts = SERVICE_LINKS.filter((l) => isHrefOpen(pilot, l.href));

  const ask = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    openChat(question);
    setQuestion("");
  };

  const [before, after] = c.hero.title.split(c.hero.titleMark);

  return (
    <section aria-labelledby="home-title" className="overflow-hidden bg-ink text-ink-foreground">
      <div className="mx-auto grid max-w-6xl items-center gap-8 px-5 pb-8 pt-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,30rem)] lg:gap-12 lg:px-8 lg:pb-12 lg:pt-16">
        <div className="flex min-w-0 flex-col items-start gap-5">
          <span className="inline-flex items-center gap-2 rounded-full bg-ink-2 px-3 py-1 text-[13px] font-semibold">
            <span aria-hidden className="size-2 rounded-full bg-signal" />
            {c.hero.badge}
          </span>
          <h1 id="home-title" className="m-0 max-w-[20ch] text-balance text-[28px] font-bold leading-[1.45] lg:text-[46px] lg:leading-[1.3]">
            {after !== undefined ? (
              <>
                {before}
                {/* The mark and the comma after it stay on one line. */}
                <span className="whitespace-nowrap">
                  <span className="inline-block leading-[1.2] shadow-[inset_0_-0.28em_0_hsl(var(--action))]">{c.hero.titleMark}</span>
                  {after.match(/^[،,]/)?.[0] ?? ""}
                </span>
                {after.replace(/^[،,]/, "")}
              </>
            ) : (
              c.hero.title
            )}
          </h1>
          <p className="m-0 max-w-[34rem] text-base leading-[1.8] text-on-ink-muted lg:text-lg">{c.hero.body}</p>

          <form role="search" onSubmit={ask} className="flex w-full max-w-[36rem] flex-col gap-3">
            <div className="flex h-14 items-center gap-2 rounded-lg bg-card pe-2 ps-4 text-foreground shadow-2 lg:h-16">
              <Bot aria-hidden className="size-6 shrink-0 text-action" strokeWidth={1.75} />
              <label htmlFor="home-ask" className="sr-only">
                {c.hero.askLabel}
              </label>
              <input
                id="home-ask"
                data-testid="home-ask-input"
                value={question}
                onChange={(e) => setQuestion(e.target.value)}
                placeholder={c.hero.askShort}
                title={c.hero.askPlaceholder}
                maxLength={500}
                enterKeyHint="send"
                className="h-full min-w-0 flex-1 bg-transparent text-base outline-none placeholder:text-muted-foreground"
              />
              <button
                type="submit"
                data-testid="home-ask-submit"
                className="focus-ring press inline-flex h-11 shrink-0 items-center rounded-md bg-action px-5 text-[15px] font-semibold text-action-foreground hover:bg-action-hover lg:h-12 lg:px-6"
              >
                {c.hero.ask}
              </button>
            </div>
          </form>

          <nav aria-label={c.hero.shortcuts} className="w-full">
            <ul className="m-0 flex list-none flex-wrap gap-2 p-0">
              {shortcuts.map(({ key, href, icon: Icon }) => (
                <li key={key}>
                  <Link
                    href={href}
                    data-testid={`home-shortcut-${key}`}
                    className="focus-ring press inline-flex min-h-11 items-center gap-2 rounded-full border border-on-ink-line bg-ink-2 px-4 text-sm font-semibold text-ink-foreground hover:border-action-on-ink"
                  >
                    <Icon aria-hidden className="size-[18px] text-action-on-ink" strokeWidth={1.75} />
                    {c.services[key].short}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>

          <div className="flex flex-col gap-1">
            <p className="m-0 flex items-center gap-2 text-[13px] text-on-ink-muted">
              <CheckCircle2 aria-hidden className="size-4 shrink-0 text-action-on-ink" strokeWidth={1.75} />
              {c.hero.free}
            </p>
            <div className="flex flex-wrap gap-x-6">
              <Link
                href="/need"
                data-testid="home-need-cta"
                className="focus-ring inline-flex min-h-11 items-center rounded-xs text-sm font-semibold text-action-on-ink underline-offset-4 hover:underline"
              >
                {c.hero.need}
              </Link>
              <Link
                href="#partners"
                data-testid="home-join-cta"
                className="focus-ring inline-flex min-h-11 items-center rounded-xs text-sm font-semibold text-on-ink-muted underline-offset-4 hover:text-ink-foreground hover:underline"
              >
                {c.hero.join}
              </Link>
            </div>
          </div>
        </div>

        <HeroScene label={c.hero.scene.label} cards={c.hero.scene} className="max-lg:max-w-[18rem]" />
      </div>

      <div className="border-t border-on-ink-line bg-ink-3">
        <nav aria-label={c.hero.popular} className="mx-auto flex max-w-6xl items-center gap-2 px-5 py-3 lg:px-8">
          <span className="shrink-0 text-[13px] font-semibold text-on-ink-muted">{c.hero.popular}</span>
          <ul className="m-0 flex min-w-0 list-none gap-2 overflow-x-auto p-0 [scrollbar-width:none]">
            {c.browse.searches.map(([label, q]) => (
              <li key={q} className="shrink-0">
                <Link
                  href={`/items?search=${encodeURIComponent(q)}`}
                  className="focus-ring press inline-flex min-h-11 items-center rounded-full border border-on-ink-line px-4 text-[13px] font-semibold text-ink-foreground hover:border-action-on-ink"
                >
                  {label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
      </div>
    </section>
  );
}
