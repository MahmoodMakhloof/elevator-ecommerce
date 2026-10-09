import type { SVGProps } from "react";
import type { CoreServiceId } from "@/lib/home/core-services";
import { cn } from "@/lib/utils";

/**
 * Line-art spot illustrations for the hero's four core services and the
 * price-tools section. Same 160×120 canvas and stroke rules as
 * `ServiceIllustrations.tsx`, but the hero tiles sit on a photo under a dark
 * scrim, so lines use the ink foreground (which the hero flips to the scrim
 * foreground on an image banner) and the electric accent.
 *
 * Every drawing is decorative (`aria-hidden`); the tile title carries the
 * meaning for screen readers.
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
      {children}
    </svg>
  );
}

// Stroke/fill recipes. `currentColor` follows the tile's text colour, so the
// same drawing works on the hero photo and on a light card.
const LINE = "stroke-current opacity-80";
const HAIR = "stroke-current opacity-35";
const BODY = "fill-current/10 stroke-current opacity-80";
const SOFT = "fill-electric/15 stroke-electric";
const ACCENT = "fill-electric stroke-electric";

/** Parts: a traction sheave with its rope beside a gear. */
function PartsArt(props: IllustrationProps) {
  return (
    <Canvas {...props}>
      {/* gear */}
      <g transform="translate(52 64)">
        {Array.from({ length: 8 }).map((_, i) => (
          <rect
            key={i}
            x="-4"
            y="-32"
            width="8"
            height="10"
            rx="2"
            transform={`rotate(${i * 45})`}
            className={BODY}
          />
        ))}
        <circle r="24" className={BODY} />
        <circle r="9" className={SOFT} />
      </g>
      {/* sheave */}
      <circle cx="112" cy="50" r="22" className={BODY} />
      <circle cx="112" cy="50" r="14" className={HAIR} />
      <circle cx="112" cy="50" r="4" className={ACCENT} />
      {/* rope over the sheave down to a hook */}
      <path d="M90 50v44M134 50v30" className={LINE} />
      <path d="M86 94h8M130 80h8" className={LINE} />
      <path d="M90 50a22 22 0 0 1 44 0" className="stroke-electric" strokeWidth={3} />
    </Canvas>
  );
}

/** Installation: a building with an open shaft and a cabin rising inside it. */
function InstallationArt(props: IllustrationProps) {
  return (
    <Canvas {...props}>
      {/* building */}
      <path d="M28 108V26l12-10h60l12 10v82" className={BODY} />
      <path d="M28 108h84" className={LINE} />
      {/* windows */}
      {[0, 1, 2].map((r) =>
        [0, 1].map((c) => (
          <rect
            key={`${r}-${c}`}
            x={36 + c * 56}
            y={36 + r * 22}
            width="12"
            height="12"
            rx="2"
            className={HAIR}
          />
        )),
      )}
      {/* shaft */}
      <rect x="58" y="30" width="24" height="78" rx="2" className={HAIR} strokeDasharray="4 4" />
      {/* cabin, rising */}
      <rect x="61" y="54" width="18" height="24" rx="2" className={SOFT} />
      <path d="M70 58v16" className="stroke-electric" />
      <path d="M70 36l-6 7M70 36l6 7M70 36v12" className="stroke-electric" strokeWidth={2.5} />
      {/* crane hook */}
      <path d="M112 16h24M136 16v14a6 6 0 0 1-12 0" className={LINE} />
    </Canvas>
  );
}

/** Maintenance: cabin doors with a wrench and a check badge. */
function MaintenanceArt(props: IllustrationProps) {
  return (
    <Canvas {...props}>
      {/* door frame */}
      <rect x="40" y="16" width="64" height="92" rx="4" className={BODY} />
      <path d="M72 16v92" className={LINE} />
      <path d="M48 24h16M80 24h16" className={HAIR} />
      {/* floor indicator */}
      <rect x="60" y="6" width="24" height="8" rx="2" className={SOFT} />
      {/* wrench */}
      <g transform="rotate(-40 104 76)">
        <rect x="98" y="54" width="12" height="46" rx="4" className={ACCENT} />
        <path d="M96 48a10 10 0 1 1 16 0l-4 6h-8z" className={ACCENT} />
      </g>
      {/* check badge */}
      <circle cx="124" cy="30" r="13" className="fill-success stroke-card" strokeWidth={3} />
      <path d="M118 30.5l4 4 7.5-8" className="stroke-success-foreground" strokeWidth={2.5} />
    </Canvas>
  );
}

/** Cabin design: an isometric cabin with an open front and three finish swatches. */
function CabinArt(props: IllustrationProps) {
  return (
    <Canvas {...props}>
      {/* cabin box */}
      <path d="M44 42l36-16 36 16v50l-36 16-36-16z" className={BODY} />
      <path d="M44 42l36 16 36-16M80 58v50" className={LINE} />
      {/* back wall panel + handrail */}
      <path d="M52 50v34l24 10" className={HAIR} />
      <path d="M58 70l18 8M88 78l18-8" className="stroke-electric" strokeWidth={2.5} />
      {/* ceiling light */}
      <path d="M68 38l12-5 12 5" className="stroke-electric" />
      {/* swatches */}
      <circle cx="118" cy="98" r="8" className={ACCENT} />
      <circle cx="136" cy="92" r="8" className="fill-current/20 stroke-current opacity-80" />
      <circle cx="130" cy="110" r="8" className={SOFT} />
    </Canvas>
  );
}

export function CoreServiceArt({ id, ...props }: IllustrationProps & { id: CoreServiceId }) {
  switch (id) {
    case "parts":
      return <PartsArt {...props} />;
    case "installation":
      return <InstallationArt {...props} />;
    case "maintenance":
      return <MaintenanceArt {...props} />;
    case "cabin":
      return <CabinArt {...props} />;
  }
}

/** Price calculator: a calculator with an answer on the display and a price tag. */
export function CalculatorArt(props: IllustrationProps) {
  return (
    <Canvas {...props}>
      <rect x="46" y="12" width="68" height="96" rx="8" className={BODY} />
      <rect x="54" y="20" width="52" height="20" rx="3" className={SOFT} />
      <path d="M96 30h-8" className="stroke-electric" strokeWidth={3} />
      {[0, 1, 2].map((r) =>
        [0, 1, 2].map((c) => (
          <rect
            key={`${r}-${c}`}
            x={56 + c * 17}
            y={48 + r * 17}
            width="12"
            height="12"
            rx="3"
            className={r === 2 && c === 2 ? ACCENT : "fill-current/15"}
            strokeWidth={0}
          />
        )),
      )}
      {/* price tag */}
      <g transform="rotate(20 128 40)">
        <path d="M116 30h20l8 10-8 10h-20z" className={ACCENT} />
        <circle cx="121" cy="40" r="2" className="fill-card" strokeWidth={0} />
      </g>
    </Canvas>
  );
}

/** Project quote: a document with a checked list and a stamp. */
export function ProjectQuoteArt(props: IllustrationProps) {
  return (
    <Canvas {...props}>
      <path d="M46 14h48l20 20v74H46z" className={BODY} />
      <path d="M94 14v20h20" className={LINE} />
      {[0, 1, 2].map((i) => (
        <g key={i} transform={`translate(0 ${i * 18})`}>
          <circle cx="60" cy="52" r="5" className={SOFT} />
          <path d="M57.5 52l2 2 3.5-4" className="stroke-electric" strokeWidth={1.8} />
          <path d="M72 52h30" className={HAIR} strokeWidth={3} />
        </g>
      ))}
      {/* stamp */}
      <circle cx="104" cy="96" r="14" className="fill-electric/15 stroke-electric" strokeWidth={2.5} />
      <path d="M97 96l5 5 9-10" className="stroke-electric" strokeWidth={2.5} />
    </Canvas>
  );
}
