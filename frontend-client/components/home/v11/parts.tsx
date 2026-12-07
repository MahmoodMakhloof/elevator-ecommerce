"use client";

/**
 * Shared pieces of the v11 home: the scroll reveal root, the section heading
 * (one h2 scale for the whole page, start-aligned, with an optional text link
 * on the end side) and the text link itself.
 */
import Link from "next/link";
import { useEffect, useRef, type ReactNode } from "react";
import { cn } from "@/lib/utils";
import s from "./home.module.css";

/**
 * Wraps the page. On mount (motion allowed, IntersectionObserver available)
 * it marks every [data-reveal] already on screen as shown, then adds `.ready`
 * so the rest waits hidden until it scrolls in. Each block is revealed once.
 */
export function RevealRoot({ children }: { children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const root = ref.current;
    if (!root || typeof IntersectionObserver === "undefined") return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const nodes = [...root.querySelectorAll<HTMLElement>("[data-reveal]")];
    const vh = window.innerHeight;
    for (const n of nodes) if (n.getBoundingClientRect().top < vh) n.setAttribute("data-shown", "");
    root.classList.add(s.ready);
    const io = new IntersectionObserver(
      (es) => {
        for (const e of es) {
          if (!e.isIntersecting) continue;
          e.target.setAttribute("data-shown", "");
          io.unobserve(e.target);
        }
      },
      { rootMargin: "0px 0px -8% 0px" },
    );
    for (const n of nodes) if (!n.hasAttribute("data-shown")) io.observe(n);
    return () => io.disconnect();
  }, []);
  return <div ref={ref}>{children}</div>;
}

export function SectionHead({
  id,
  title,
  lead,
  link,
  className,
}: {
  id: string;
  title: string;
  lead?: string;
  link?: { href: string; label: string };
  className?: string;
}) {
  return (
    <div className={cn("flex flex-wrap items-end justify-between gap-x-8 gap-y-2", className)}>
      <div className="flex max-w-2xl flex-col gap-2">
        <h2 id={id} className="m-0 text-balance text-[24px] font-bold leading-[1.35] lg:text-[32px]">
          {title}
        </h2>
        {lead ? <p className="m-0 text-base leading-[1.7] text-muted-foreground">{lead}</p> : null}
      </div>
      {link ? <TextLink href={link.href}>{link.label}</TextLink> : null}
    </div>
  );
}

export function TextLink({ href, children, className, testId }: { href: string; children: ReactNode; className?: string; testId?: string }) {
  return (
    <Link
      href={href}
      data-testid={testId}
      className={cn(
        "focus-ring -my-2 inline-flex min-h-11 items-center rounded-xs text-sm font-semibold text-action-text underline-offset-4 hover:underline",
        className,
      )}
    >
      {children}
    </Link>
  );
}

/** Section frame: one width and one vertical rhythm for every section. */
export function Band({ id, labelledBy, className, children }: { id?: string; labelledBy: string; className?: string; children: ReactNode }) {
  return (
    <section id={id} aria-labelledby={labelledBy} className={cn("scroll-mt-24", className)}>
      <div className="mx-auto flex max-w-6xl flex-col gap-8 px-5 py-12 lg:px-8">{children}</div>
    </section>
  );
}

export const liftClass = s.lift;
export const guideLineClass = s.gline;
export const guideTickClass = s.gtick;
