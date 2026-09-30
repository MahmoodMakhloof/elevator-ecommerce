import type { SVGProps } from "react";
import { cn } from "@/lib/utils";

/**
 * Line-art spot illustrations for the home page's installation and
 * maintenance sections — one picture per step/service so the offer reads at
 * a glance without the copy. Drawn on a shared 160×120 canvas with theme
 * tokens only (fill-card, stroke-foreground, electric accent), so they follow
 * light and dark mode with no per-theme artwork.
 *
 * Every drawing is decorative (`aria-hidden`); the step/card title carries
 * the meaning for screen readers.
 */

type IllustrationProps = SVGProps<SVGSVGElement>;

function Canvas({ className, children, ...props }: IllustrationProps) {
  return (
    <svg
      viewBox="0 0 160 120"
      fill="none"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
      focusable="false"
      className={cn("h-auto w-full", className)}
      {...props}
    >
      {/* Ground shadow shared by every scene. */}
      <ellipse
        cx="80"
        cy="110"
        rx="56"
        ry="5"
        className="fill-foreground/[0.06]"
      />
      {children}
    </svg>
  );
}

// Reused stroke/fill recipes.
const LINE = "stroke-foreground/70";
const BODY = "fill-card stroke-foreground/70";
const SOFT = "fill-electric/12 stroke-electric";
const ACCENT = "fill-electric stroke-electric";
const HAIR = "stroke-foreground/25";

/** Book the survey: a phone showing a calendar with the picked day, and a paid tick. */
export function BookSurveyArt(props: IllustrationProps) {
  return (
    <Canvas {...props}>
      {/* card behind the phone */}
      <g transform="rotate(-10 40 74)">
        <rect x="18" y="62" width="40" height="26" rx="4" className={BODY} />
        <path d="M18 70h40" className="stroke-electric" strokeWidth={4} />
        <path d="M24 80h10" className={HAIR} strokeWidth={3} />
      </g>
      <rect x="52" y="14" width="56" height="94" rx="10" className={BODY} />
      <rect
        x="72"
        y="19"
        width="16"
        height="3"
        rx="1.5"
        className="fill-foreground/25"
      />
      {/* calendar header */}
      <rect x="60" y="30" width="40" height="10" rx="3" className={SOFT} />
      {/* date grid */}
      {[0, 1, 2, 3].map((r) =>
        [0, 1, 2, 3].map((c) => {
          const picked = r === 2 && c === 1;
          return (
            <rect
              key={`${r}-${c}`}
              x={61 + c * 10}
              y={46 + r * 10}
              width="7"
              height="7"
              rx="2"
              className={picked ? ACCENT : "fill-foreground/10"}
              strokeWidth={picked ? 2 : 0}
            />
          );
        }),
      )}
      <rect x="62" y="90" width="36" height="9" rx="4.5" className={ACCENT} />
      {/* paid tick */}
      <circle
        cx="112"
        cy="30"
        r="13"
        className="fill-success stroke-card"
        strokeWidth={3}
      />
      <path
        d="M106 30.5l4 4 7.5-8"
        className="stroke-success-foreground"
        strokeWidth={2.5}
      />
    </Canvas>
  );
}

/** Site survey: an open shaft with width and depth dimension lines. */
export function SiteSurveyArt(props: IllustrationProps) {
  return (
    <Canvas {...props}>
      {/* shaft walls */}
      <path d="M48 106V18h64v88" className={LINE} />
      <path d="M48 18l10-8h64l-10 8M122 10v88l-10 8" className={HAIR} />
      {/* rails */}
      <path d="M58 22v84M102 22v84" className={HAIR} strokeDasharray="3 4" />
      {/* width dimension */}
      <path d="M48 62h64" className="stroke-electric" />
      <path d="M53 58l-5 4 5 4M107 58l5 4-5 4" className="stroke-electric" />
      <rect
        x="68"
        y="54"
        width="24"
        height="16"
        rx="4"
        className="fill-card stroke-electric"
      />
      <path d="M74 62h12" className="stroke-electric" strokeWidth={2.5} />
      {/* height dimension */}
      <path d="M36 18v88" className="stroke-electric" strokeDasharray="4 4" />
      <path d="M31 18h10M31 106h10" className="stroke-electric" />
      {/* tape measure */}
      <circle cx="130" cy="88" r="12" className={BODY} />
      <circle cx="130" cy="88" r="4" className={SOFT} />
      <path d="M118 96h-12" className="stroke-warning" strokeWidth={3} />
    </Canvas>
  );
}

/** Report and quote: a document with a total line and an approval seal. */
export function QuoteArt(props: IllustrationProps) {
  return (
    <Canvas {...props}>
      <path d="M48 12h46l18 18v76H48z" className={BODY} />
      <path d="M94 12v18h18" className={LINE} />
      <path
        d="M58 36h26M58 48h44M58 58h44M58 68h32"
        className={HAIR}
        strokeWidth={3}
      />
      {/* total row */}
      <rect x="56" y="80" width="48" height="14" rx="3" className={SOFT} />
      <path d="M62 87h14" className="stroke-electric" strokeWidth={3} />
      <path d="M88 87h10" className="stroke-electric" strokeWidth={3} />
      {/* approval seal */}
      <circle cx="114" cy="92" r="15" className="fill-card stroke-success" />
      <circle
        cx="114"
        cy="92"
        r="10"
        className="fill-success/15 stroke-success"
        strokeWidth={1.5}
      />
      <path
        d="M109 92l3.5 3.5 6.5-7"
        className="stroke-success"
        strokeWidth={2.5}
      />
      {/* discount chip: the survey fee comes off the quote */}
      <rect
        x="28"
        y="24"
        width="26"
        height="14"
        rx="7"
        className="fill-warning stroke-warning"
      />
      <path
        d="M36 31h10"
        className="stroke-warning-foreground"
        strokeWidth={2.5}
      />
    </Canvas>
  );
}

/** Install and hand over: a finished landing door with a floor indicator and a warranty shield. */
export function HandoverArt(props: IllustrationProps) {
  return (
    <Canvas {...props}>
      {/* landing wall + frame */}
      <rect x="40" y="16" width="72" height="90" rx="3" className={BODY} />
      <rect
        x="50"
        y="34"
        width="52"
        height="72"
        className="fill-surface stroke-foreground/70"
      />
      {/* doors ajar, cabin light behind */}
      <rect
        x="72"
        y="34"
        width="8"
        height="72"
        className="fill-electric/25"
        strokeWidth={0}
      />
      <path d="M72 34v72M80 34v72" className={LINE} />
      {/* indicator */}
      <rect
        x="64"
        y="21"
        width="24"
        height="9"
        rx="2"
        className="fill-foreground/80"
        strokeWidth={0}
      />
      <path d="M72 27.5l3-3 3 3" className="stroke-electric" />
      <path d="M81 24h3" className="stroke-electric" />
      {/* call button */}
      <rect x="116" y="60" width="8" height="14" rx="2" className={BODY} />
      <circle
        cx="120"
        cy="67"
        r="2"
        className="fill-electric"
        strokeWidth={0}
      />
      {/* warranty shield */}
      <path
        d="M128 20l14 5v10c0 9-6 15-14 18-8-3-14-9-14-18V25z"
        className="fill-success/15 stroke-success"
      />
      <path d="M122 35l4 4 8-8" className="stroke-success" strokeWidth={2.5} />
    </Canvas>
  );
}

/** Repair: a cabin with a fault flag and a wrench across it. */
export function RepairArt(props: IllustrationProps) {
  return (
    <Canvas {...props}>
      <rect x="44" y="18" width="60" height="88" rx="3" className={BODY} />
      <rect
        x="52"
        y="30"
        width="44"
        height="76"
        className="fill-surface stroke-foreground/70"
      />
      <path d="M74 30v76" className={LINE} />
      {/* fault indicator */}
      <rect
        x="62"
        y="21"
        width="24"
        height="6"
        rx="2"
        className="fill-destructive/80"
        strokeWidth={0}
      />
      {/* warning badge */}
      <path d="M118 14l16 28h-32z" className="fill-warning/15 stroke-warning" />
      <path
        d="M118 25v8M118 37.5v.5"
        className="stroke-warning"
        strokeWidth={2.5}
      />
      {/* wrench */}
      <g transform="rotate(-40 100 76)">
        <rect x="70" y="72" width="44" height="9" rx="4.5" className={ACCENT} />
        <path
          d="M114 66a10 10 0 1 1 0 21l-3-5h-5v-11h5z"
          className="fill-electric stroke-electric"
        />
        <circle cx="76" cy="76.5" r="2" className="fill-card" strokeWidth={0} />
      </g>
    </Canvas>
  );
}

/** Maintenance contract: a monthly calendar with repeating visit ticks and a renewal loop. */
export function ContractArt(props: IllustrationProps) {
  return (
    <Canvas {...props}>
      <rect x="30" y="22" width="80" height="80" rx="8" className={BODY} />
      <path d="M30 42h80" className={LINE} />
      <path d="M30 30a8 8 0 0 1 8-8h64a8 8 0 0 1 8 8v12H30z" className={SOFT} />
      <path d="M48 16v12M92 16v12" className={LINE} strokeWidth={3} />
      {/* four monthly visits, all ticked */}
      {[0, 1, 2, 3].map((r) =>
        [0, 1, 2, 3, 4].map((c) => {
          const visit = c === 1 && r < 4;
          return visit ? (
            <g key={`${r}-${c}`}>
              <circle
                cx={42 + c * 14}
                cy={52 + r * 13}
                r="5"
                className="fill-success stroke-success"
              />
              <path
                d={`M${39.5 + c * 14} ${52 + r * 13}l1.8 1.8 3.4-3.6`}
                className="stroke-success-foreground"
                strokeWidth={1.5}
              />
            </g>
          ) : (
            <rect
              key={`${r}-${c}`}
              x={39 + c * 14}
              y={49 + r * 13}
              width="6"
              height="6"
              rx="1.5"
              className="fill-foreground/10"
              strokeWidth={0}
            />
          );
        }),
      )}
      {/* renewal loop */}
      <circle cx="120" cy="84" r="17" className="fill-card stroke-electric" />
      <path
        d="M111 82a9 9 0 0 1 16-4M129 86a9 9 0 0 1-16 4"
        className="stroke-electric"
      />
      <path d="M127 72v6h-6M113 96v-6h6" className="stroke-electric" />
    </Canvas>
  );
}

/** Modernization: an old cabin turned into a new one. */
export function ModernizeArt(props: IllustrationProps) {
  return (
    <Canvas {...props}>
      {/* old */}
      <rect
        x="16"
        y="32"
        width="46"
        height="72"
        rx="2"
        className="fill-foreground/[0.06] stroke-foreground/35"
      />
      <path
        d="M39 40v64M24 40h30v64M24 40v64"
        className="stroke-foreground/35"
      />
      <path
        d="M26 60l8 6M44 78l6 4"
        className="stroke-foreground/30"
        strokeWidth={1.5}
      />
      {/* arrow */}
      <path d="M68 68h22" className="stroke-electric" strokeWidth={3} />
      <path d="M85 61l7 7-7 7" className="stroke-electric" strokeWidth={3} />
      {/* new */}
      <rect
        x="98"
        y="22"
        width="48"
        height="82"
        rx="4"
        className="fill-card stroke-foreground/70"
      />
      <rect
        x="104"
        y="32"
        width="36"
        height="72"
        className="fill-electric/12 stroke-electric"
      />
      <path d="M122 32v72" className="stroke-electric" />
      <rect
        x="112"
        y="25"
        width="20"
        height="4"
        rx="2"
        className="fill-electric"
        strokeWidth={0}
      />
      {/* sparkles */}
      <path
        d="M146 10v10M141 15h10"
        className="stroke-warning"
        strokeWidth={2.5}
      />
      <path d="M92 18v6M89 21h6" className="stroke-warning" />
    </Canvas>
  );
}
