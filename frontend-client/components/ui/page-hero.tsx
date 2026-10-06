"use client";
import * as React from "react";
import Image from "next/image";
import { Pause, Play } from "lucide-react";
import { cn } from "@/lib/utils";
import { useI18n } from "@/lib/i18n";

type Media = { src: string; alt: string };
type VideoSource = { src: string; type: string; media?: string };

export interface PageHeroProps {
  variant: "video" | "photo" | "navy" | "compact";
  eyebrow?: React.ReactNode;
  title: React.ReactNode;
  description?: React.ReactNode;
  actions?: React.ReactNode;
  image?: Media;
  video?: { poster: string; sources: VideoSource[] };
  /** Photo variant: slow transform-only zoom/pan of the still (off under reduced motion). */
  kenBurns?: boolean;
  /** Media variants: "tall" fills most of a phone screen (home); "medium" suits inner landings. */
  size?: "tall" | "medium";
  /** `sizes` for the hero image; default "100vw". Narrow it on phones to keep the download light. */
  imageSizes?: string;
  /** Extra classes for the hero image, e.g. a phone `object-position` for a wide still. */
  imageClassName?: string;
  children?: React.ReactNode;
  className?: string;
}

/** Plays only when the visitor can afford it: no reduced-motion, no data saver. */
function useCanPlayVideo() {
  const [ok, setOk] = React.useState(false);
  React.useEffect(() => {
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const saveData = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData;
    if (reduced || saveData) return;
    const w = window as Window & { requestIdleCallback?: (cb: () => void) => number };
    const start = () => setOk(true);
    if (w.requestIdleCallback) w.requestIdleCallback(start); else setTimeout(start, 800);
  }, []);
  return ok;
}

export function PageHero({ variant, eyebrow, title, description, actions, image, video, kenBurns, size = "tall", imageSizes = "100vw", imageClassName, children, className }: PageHeroProps) {
  const { locale } = useI18n();
  const canPlay = useCanPlayVideo();
  const [ready, setReady] = React.useState(false);
  const [paused, setPaused] = React.useState(false);
  const ref = React.useRef<HTMLVideoElement>(null);
  const media = variant === "video" || variant === "photo";
  const poster = variant === "video" ? video?.poster : image?.src;
  const minH = size === "medium" ? "min-h-[60svh] md:min-h-[480px]" : "min-h-[85svh] md:min-h-[640px]";

  if (variant === "compact") {
    return (
      <header className={cn("border-b border-border bg-surface", className)}>
        <div className="container px-4 py-8 sm:px-6 md:py-12 lg:px-8">
          {eyebrow ? <p className="mb-2 text-small font-medium text-primary">{eyebrow}</p> : null}
          <h1 className="text-h1 text-foreground">{title}</h1>
          {description ? <p className="mt-3 max-w-2xl text-body text-muted-foreground">{description}</p> : null}
          {actions ? <div className="mt-6 flex flex-wrap gap-3">{actions}</div> : null}
        </div>
      </header>
    );
  }

  return (
    <header className={cn("relative isolate overflow-hidden bg-navy text-navy-foreground", media && minH, className)}>
      {media && poster ? (
        // The hero still is the LCP candidate: preloaded from <head> at high priority.
        // Ken Burns is transform-only on a fixed `fill` box, so it never shifts layout.
        <Image src={poster} alt={variant === "photo" ? image?.alt ?? "" : ""} fill preload fetchPriority="high" sizes={imageSizes} className={cn("-z-20 object-cover", variant === "photo" && kenBurns && "ken-burns", imageClassName)} />
      ) : null}
      {variant === "video" && video && canPlay ? (
        <video
          ref={ref}
          className={cn("absolute inset-0 -z-10 h-full w-full object-cover transition-opacity duration-700", ready ? "opacity-100" : "opacity-0")}
          autoPlay muted loop playsInline preload="none" poster={video.poster} aria-hidden="true"
          onCanPlay={() => { setReady(true); setPaused(ref.current?.paused ?? true); }}
          onPlay={() => setPaused(false)}
          onPause={() => setPaused(true)}
        >
          {video.sources.map((s) => <source key={s.src} src={s.src} type={s.type} media={s.media} />)}
        </video>
      ) : null}
      {/* Navy gradient keeps text legible over any frame. On md+ the text sits at the inline-start
          side, so the darkest stop must start there: left in LTR (to-r), right in RTL (to-l). */}
      {/* Measured (canvas model of photo + scrim, every text pixel): all hero text >= 4.5:1. The
          medium hero puts its copy higher up the frame on phones, so its phone scrim is denser. */}
      {media ? (
        <div
          className={cn(
            "absolute inset-0 -z-10 bg-gradient-to-t from-navy md:bg-gradient-to-r md:rtl:bg-gradient-to-l md:from-navy/95 md:via-navy/70 md:to-transparent",
            size === "medium" ? "via-navy/85 to-navy/50" : "via-navy/70 to-navy/20",
          )}
        />
      ) : (
        <div className="blueprint-grid absolute inset-0 -z-10" />
      )}
      <div className={cn("container flex px-4 sm:px-6 lg:px-8", media ? cn(minH, "items-end pb-10 pt-24 md:items-center md:pb-16") : "py-14 md:py-24")}>
        <div className="max-w-2xl">
          {eyebrow ? <p className={cn("mb-3 text-small font-medium", media ? "text-navy-foreground/90" : "text-navy-foreground/80")}>{eyebrow}</p> : null}
          <h1 className="text-display text-navy-foreground">{title}</h1>
          {description ? <p className={cn("mt-4 text-body md:text-lg", media ? "text-navy-foreground/90" : "text-navy-foreground/80")}>{description}</p> : null}
          {actions ? <div className="mt-7 flex flex-col gap-3 sm:flex-row sm:flex-wrap">{actions}</div> : null}
          {children ? <div className="mt-7">{children}</div> : null}
        </div>
      </div>
      {variant === "video" && video && canPlay && ready ? (
        <button
          type="button"
          onClick={() => { const v = ref.current; if (!v) return; if (v.paused) v.play().catch(() => {}); else v.pause(); }}
          className="absolute bottom-4 end-4 inline-flex h-11 w-11 items-center justify-center rounded-full bg-navy/60 text-navy-foreground backdrop-blur hover:bg-navy/80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          aria-label={paused ? (locale === "ar" ? "تشغيل الفيديو" : "Play video") : (locale === "ar" ? "إيقاف الفيديو" : "Pause video")}
        >
          {paused ? <Play className="h-4 w-4" /> : <Pause className="h-4 w-4" />}
        </button>
      ) : null}
    </header>
  );
}
