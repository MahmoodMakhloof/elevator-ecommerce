"use client";

/**
 * «مونترا في العمل»: each feature as a short scene that simulates its real
 * flow (approved motion prototype, 2026-12-06). Tenders (the flagship) runs
 * full width; the others alternate sides. Minimal copy: a tag, one title, one
 * line and one link to the real page. Scenes load lazily and play only on
 * screen (MotionScene), so this section costs nothing until scrolled to.
 */
import Link from "next/link";
import { MotionScene } from "@/components/motion/MotionScene";
import { openChat } from "@/lib/chat/open";
import { useMotionCopy } from "@/lib/i18n/motion";
import type { SceneName } from "@/lib/motion/registry";
import { cn } from "@/lib/utils";

const FEATURES: Array<{ scene: Exclude<SceneName, "hero" | "tenders">; href: string | null }> = [
  { scene: "market", href: "/market" },
  { scene: "cabin", href: "/studio" },
  { scene: "techs", href: "/technicians/request" },
  { scene: "bom", href: "/projects/tool" },
  { scene: "used", href: "/used" },
  { scene: "ai", href: null }, // opens the assistant
];

const CTA =
  "focus-ring press inline-flex h-12 items-center justify-center rounded-md bg-action px-5 text-[15px] font-semibold text-action-foreground hover:bg-action-hover";

function Cta({ href, label, testId }: { href: string | null; label: string; testId: string }) {
  if (href)
    return (
      <Link href={href} className={CTA} data-testid={testId}>
        {label}
      </Link>
    );
  return (
    <button type="button" className={CTA} onClick={openChat} data-testid={testId}>
      {label}
    </button>
  );
}

function Tag({ n, label }: { n: number; label: string }) {
  return (
    <p className="m-0 flex items-center gap-2 text-[13px] text-muted-foreground">
      <span className="font-semibold text-action-text tabular-nums">{String(n).padStart(2, "0")}</span>
      {label}
    </p>
  );
}

export function MotionShowcaseSection() {
  const m = useMotionCopy();
  const tenders = m.features.tenders;
  return (
    <section aria-labelledby="showcase-title" className="bg-background">
      <div className="mx-auto max-w-6xl px-5 lg:px-8">
        <div className="max-w-2xl pb-6 pt-8 lg:pb-8 lg:pt-12">
          <h2 id="showcase-title" className="m-0 text-[26px] font-bold leading-[1.35] lg:text-[32px]">
            {m.showcase.title}
          </h2>
          <p className="m-0 mt-2 text-base leading-[1.7] text-muted-foreground">{m.showcase.lead}</p>
        </div>

        {/* 01 · tenders, the flagship: full width */}
        <article aria-labelledby="sc-tenders" className="pb-8 lg:pb-12">
          <div className="mb-6 grid items-end gap-4 lg:grid-cols-[1fr_auto] lg:gap-8">
            <div className="flex flex-col gap-2">
              <Tag n={1} label={tenders.tag} />
              <h3 id="sc-tenders" className="m-0 text-[22px] font-bold leading-[1.35] lg:text-[28px]">
                {tenders.title}
              </h3>
              <p className="m-0 text-[15px] leading-[1.7] text-muted-foreground">{tenders.body}</p>
            </div>
            <Cta href="/tenders/new" label={tenders.cta} testId="showcase-cta-tenders" />
          </div>
          <div className="overflow-hidden rounded-xl bg-white shadow-2">
            <MotionScene scene="tenders" label={tenders.alt} />
          </div>
        </article>

        {FEATURES.map(({ scene, href }, i) => {
          const f = m.features[scene];
          const flip = i % 2 === 1;
          return (
            <article
              key={scene}
              aria-labelledby={`sc-${scene}`}
              className="grid items-center gap-6 border-t border-divider py-8 lg:grid-cols-[5fr_7fr] lg:gap-12 lg:py-12"
            >
              <div className={cn("flex flex-col items-start gap-2", flip && "lg:order-2")}>
                <Tag n={i + 2} label={f.tag} />
                <h3 id={`sc-${scene}`} className="m-0 text-[22px] font-bold leading-[1.35] lg:text-[28px]">
                  {f.title}
                </h3>
                <p className="m-0 mb-4 text-[15px] leading-[1.7] text-muted-foreground">{f.body}</p>
                <Cta href={href} label={f.cta} testId={`showcase-cta-${scene}`} />
              </div>
              <div className={cn("overflow-hidden rounded-xl bg-white shadow-2", flip && "lg:order-1")}>
                <MotionScene scene={scene} label={f.alt} />
              </div>
            </article>
          );
        })}

        <p className="m-0 pb-8 text-xs text-muted-foreground lg:pb-12">{m.example}</p>
      </div>
    </section>
  );
}
