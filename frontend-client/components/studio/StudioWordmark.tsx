import { cn } from "@/lib/utils";
import { WORDMARK_PATH } from "@/components/brand/montra-glyphs";

/**
 * "MONTRA STUDIO" — the outlined MONTRA wordmark followed by "STUDIO" drawn
 * on the same grid as the logo: cap height 100, monoline stroke 12.5, 38
 * between letters, geometric bowls (S/D/U) like the R and O of the
 * wordmark. MONTRA inherits `currentColor`; STUDIO uses the brand electric.
 * Laid out left-to-right on RTL pages too, like the logo lockup.
 */
const SW = 12.5; // stroke width (same as the wordmark's stems)
const H = SW / 2;
const GAP = 38; // letter spacing of the wordmark
const WORD_GAP = 76; // MONTRA ⟷ STUDIO

const S_X = 763.2 + WORD_GAP;
const T_X = S_X + 80 + GAP;
const U_X = T_X + 86 + GAP;
const D_X = U_X + 84 + GAP;
const I_X = D_X + 90 + GAP;
const O_X = I_X + SW + GAP;
const WIDTH = O_X + 103.2;

const rS = (50 - H) / 2; // S bowls
const rU = (84 - SW) / 2; // U bottom
const rD = (100 - SW) / 2; // D bowl

export function StudioWordmark({ className }: { className?: string }) {
  return (
    <svg
      viewBox={`0 -6 ${WIDTH} 112`}
      aria-hidden="true"
      focusable="false"
      className={cn("inline-block h-4 w-auto shrink-0", className)}
    >
      <path d={WORDMARK_PATH} className="fill-current" />
      <g className="text-electric" fill="none" stroke="currentColor" strokeWidth={SW} strokeLinejoin="miter" strokeLinecap="butt">
        {/* S */}
        <path
          d={`M${S_X + 80} ${H} H${S_X + H + rS} A${rS} ${rS} 0 0 0 ${S_X + H + rS} 50 H${S_X + 80 - H - rS} A${rS} ${rS} 0 0 1 ${S_X + 80 - H - rS} ${100 - H} H${S_X}`}
        />
        {/* U */}
        <path d={`M${U_X + H} 0 V${100 - H - rU} A${rU} ${rU} 0 0 0 ${U_X + 84 - H} ${100 - H - rU} V0`} />
        {/* D */}
        <path d={`M${D_X + H} ${H} H${D_X + 90 - H - rD} A${rD} ${rD} 0 0 1 ${D_X + 90 - H - rD} ${100 - H} H${D_X + H} Z`} />
        {/* O (same ring as the wordmark's O) */}
        <circle cx={O_X + 51.6} cy={50} r={44.97} strokeWidth={13.25} />
      </g>
      <g className="text-electric fill-current">
        {/* T (bar 12, stem 12.5 — as in the wordmark) */}
        <rect x={T_X} y={0} width={86} height={12} />
        <rect x={T_X + 43 - H} y={0} width={SW} height={100} />
        {/* I */}
        <rect x={I_X} y={0} width={SW} height={100} />
      </g>
    </svg>
  );
}
