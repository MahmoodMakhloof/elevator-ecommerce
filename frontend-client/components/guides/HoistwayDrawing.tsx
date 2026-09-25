import type { GuideZone } from '@/content/guides/types'

/**
 * Line drawing of a machine-room traction lift, built from design tokens so it
 * sits on the navy `scrim` surface in both themes. Conceptual only — it shows
 * where parts live, never installation dimensions.
 *
 * The viewBox reserves x 0–180 for callout labels (rendered as HTML by the
 * caller); the lift itself occupies x 190–450.
 */
export const HOISTWAY_VIEWBOX = { w: 460, h: 540 }

/** Where each zone's callout leaves the label column, and where it lands. */
export const ZONE_CALLOUTS: Record<
  Exclude<GuideZone, 'system'>,
  { y: number; path: string; dot: [number, number] }
> = {
  machine: { y: 22, path: 'M180 22 H318 L332 54', dot: [332, 54] },
  controller: { y: 86, path: 'M180 86 H214', dot: [214, 86] },
  shaft: { y: 176, path: 'M180 176 H286', dot: [288, 176] },
  cabin: { y: 256, path: 'M180 256 H290 L302 274', dot: [302, 274] },
  landing: { y: 452, path: 'M180 452 H268', dot: [270, 452] },
}

const LINE = 'var(--color-scrim-foreground)'
const HOT = 'var(--color-electric)'

export function HoistwayDrawing({
  active = null,
  showCallouts = true,
  className = '',
  title,
}: {
  active?: GuideZone | null
  showCallouts?: boolean
  className?: string
  title?: string
}) {
  const lit = (z: GuideZone) => active === z || active === 'system'
  const faded = (z: GuideZone) => active !== null && !lit(z)
  const part = (z: GuideZone) => ({
    stroke: lit(z) ? HOT : LINE,
    strokeOpacity: lit(z) ? 1 : 0.62,
    opacity: faded(z) ? 0.32 : 1,
    style: { transition: 'opacity 240ms ease, stroke 240ms ease' },
  })
  const fill = (z: GuideZone) =>
    lit(z)
      ? { fill: HOT, fillOpacity: 0.16 }
      : { fill: LINE, fillOpacity: 0.05 }

  const floors = [212, 352, 492]

  return (
    <svg
      viewBox={
        showCallouts
          ? `0 0 ${HOISTWAY_VIEWBOX.w} ${HOISTWAY_VIEWBOX.h}`
          : `186 0 ${HOISTWAY_VIEWBOX.w - 186} ${HOISTWAY_VIEWBOX.h}`
      }
      role={title ? 'img' : undefined}
      aria-label={title}
      aria-hidden={title ? undefined : true}
      className={className}
      fill="none"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {/* building: machine room, shaft walls, floor slabs */}
      <g stroke={LINE} strokeOpacity={0.3} strokeWidth={1.5}>
        <rect x="196" y="12" width="250" height="100" rx="3" />
        <path d="M430 112 V510 M196 112 H446" />
        {floors.map((y) => (
          <rect
            key={y}
            x="196"
            y={y}
            width="74"
            height="7"
            fill={LINE}
            fillOpacity={0.08}
          />
        ))}
        {/* shaft front wall, broken by a landing opening at every floor */}
        <path d="M270 112 V150 M270 212 V290 M270 352 V430 M270 492 V510" />
      </g>

      {/* guide rails: car pair + counterweight pair */}
      <g {...part('shaft')} strokeWidth={2.5}>
        <path d="M290 116 V506 M388 116 V506" />
        <path d="M400 116 V506 M426 116 V506" strokeWidth={1.5} />
      </g>
      {/* position sensors / vanes on the rail */}
      <g {...part('shaft')} strokeWidth={1.5}>
        {[176, 316, 456].map((y) => (
          <rect key={y} x="283" y={y - 6} width="10" height="12" rx="1.5" {...fill('shaft')} />
        ))}
      </g>
      {/* counterweight */}
      <g {...part('shaft')} strokeWidth={1.8}>
        <rect x="404" y="140" width="18" height="96" rx="2" {...fill('shaft')} />
        {[164, 188, 212].map((y) => (
          <path key={y} d={`M404 ${y} H422`} strokeWidth={1} />
        ))}
      </g>

      {/* controller cabinet in the machine room */}
      <g {...part('controller')} strokeWidth={1.8}>
        <rect x="214" y="36" width="38" height="68" rx="2.5" {...fill('controller')} />
        <path d="M214 52 H252" />
        {[62, 72, 82, 92].map((y) => (
          <path key={y} d={`M222 ${y} H244`} strokeWidth={2.2} />
        ))}
        <circle cx="222" cy="44" r="2" fill={lit('controller') ? HOT : LINE} />
        <circle cx="230" cy="44" r="2" fill={lit('controller') ? HOT : LINE} />
        {/* travelling cable down the shaft */}
        <path d="M252 96 C 268 100, 280 120, 296 128 C 312 136, 318 200, 318 266" strokeDasharray="3 4" strokeWidth={1.2} />
      </g>

      {/* traction machine: sheave, motor, brake, bedplate, governor */}
      <g {...part('machine')} strokeWidth={1.8}>
        <rect x="306" y="94" width="120" height="7" rx="1.5" {...fill('machine')} />
        <circle cx="346" cy="72" r="19" {...fill('machine')} />
        <circle cx="346" cy="72" r="13" />
        <circle cx="346" cy="72" r="3.5" fill={lit('machine') ? HOT : LINE} />
        <rect x="370" y="40" width="48" height="26" rx="4" {...fill('machine')} />
        <path d="M382 40 V66 M394 40 V66 M406 40 V66" strokeWidth={1} />
        <rect x="362" y="66" width="10" height="24" rx="2" {...fill('machine')} />
        <circle cx="286" cy="84" r="9" {...fill('machine')} />
        <path d="M286 93 V506" strokeWidth={0.9} strokeDasharray="1 5" />
      </g>

      {/* suspension ropes: sheave → car, sheave → counterweight */}
      <g {...part('machine')} strokeWidth={1.1}>
        <path d="M328 74 V264 M332 76 V264" />
        <path d="M362 78 L409 140 M365 76 L416 140" />
      </g>

      {/* car */}
      <g {...part('cabin')} strokeWidth={1.8}>
        <path d="M306 264 H374 M326 264 V272 M354 264 V272" />
        <rect x="298" y="272" width="84" height="80" rx="2.5" {...fill('cabin')} />
        <rect x="314" y="284" width="52" height="68" rx="1" />
        <path d="M340 284 V352" />
        <rect x="370" y="300" width="5" height="16" rx="1" fill={lit('cabin') ? HOT : LINE} />
      </g>

      {/* landing doors: one per floor, sitting in the wall openings */}
      <g {...part('landing')} strokeWidth={3.2}>
        {floors.map((y) => (
          <path key={y} d={`M270 ${y - 62} V${y}`} />
        ))}
      </g>
      <g {...part('landing')} strokeWidth={1.2}>
        {floors.map((y) => (
          <rect key={y} x="262" y={y - 44} width="5" height="9" rx="1" {...fill('landing')} />
        ))}
      </g>

      {/* pit and buffers */}
      <g stroke={LINE} strokeOpacity={0.3} strokeWidth={1.5}>
        <path d="M270 510 V532 H430 V510" />
      </g>
      <g {...part('shaft')} strokeWidth={1.5}>
        <rect x="333" y="494" width="14" height="16" rx="2" {...fill('shaft')} />
        <rect x="406" y="498" width="14" height="12" rx="2" {...fill('shaft')} />
      </g>

      {showCallouts &&
        (Object.keys(ZONE_CALLOUTS) as (keyof typeof ZONE_CALLOUTS)[]).map(
          (z) => {
            const c = ZONE_CALLOUTS[z]
            return (
              <g
                key={z}
                stroke={lit(z) ? HOT : LINE}
                strokeOpacity={lit(z) ? 1 : 0.4}
                opacity={faded(z) ? 0.4 : 1}
                style={{ transition: 'opacity 240ms ease' }}
              >
                <path d={c.path} strokeWidth={1} />
                <circle
                  cx={c.dot[0]}
                  cy={c.dot[1]}
                  r={3}
                  fill={lit(z) ? HOT : LINE}
                  strokeWidth={0}
                />
              </g>
            )
          },
        )}
    </svg>
  )
}
