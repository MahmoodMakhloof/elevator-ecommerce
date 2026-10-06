import type { GuideZone } from '@/content/guides/types'
import { ZONE_LABELS_AR } from '@/content/guides/types'

/**
 * Cross-section of a traction elevator that highlights the zone the guide is
 * about. Conceptual: it answers "where does this part live", not "how is it
 * installed". Drawn with design tokens so it reads in light and dark.
 */
export function GuideLocationMap({
  zone,
  className = '',
}: {
  zone: GuideZone
  className?: string
}) {
  // Every zone but the active one recedes; `system` keeps the whole car visible.
  const on = (z: GuideZone) => zone === z || zone === 'system'
  const stroke = (z: GuideZone) =>
    on(z) ? 'var(--color-primary)' : 'var(--color-border-strong)'
  const fill = (z: GuideZone) =>
    on(z) ? 'var(--color-accent)' : 'var(--color-muted)'
  const dim = (z: GuideZone) => (on(z) ? 1 : 0.45)

  return (
    <figure className={className}>
      <svg
        viewBox="0 0 320 380"
        role="img"
        aria-label={`مقطع توضيحي لمصعد جر، الجزء المميّز: ${ZONE_LABELS_AR[zone]}`}
        className="w-full rounded-lg border border-border bg-card"
      >
        {/* shaft enclosure */}
        <rect
          x="96"
          y="62"
          width="150"
          height="266"
          rx="6"
          fill="var(--color-background)"
          stroke="var(--color-border)"
          strokeWidth="2"
        />

        {/* guide rails */}
        <g opacity={dim('shaft')}>
          <line
            x1="112"
            y1="70"
            x2="112"
            y2="320"
            stroke={stroke('shaft')}
            strokeWidth="4"
            strokeLinecap="round"
          />
          <line
            x1="230"
            y1="70"
            x2="230"
            y2="320"
            stroke={stroke('shaft')}
            strokeWidth="4"
            strokeLinecap="round"
          />
        </g>

        {/* machine space: beam, traction sheave, motor */}
        <g opacity={dim('machine')}>
          <rect
            x="96"
            y="40"
            width="150"
            height="14"
            rx="3"
            fill={fill('machine')}
            stroke={stroke('machine')}
            strokeWidth="2"
          />
          <circle
            cx="150"
            cy="24"
            r="16"
            fill={fill('machine')}
            stroke={stroke('machine')}
            strokeWidth="2.5"
          />
          <circle cx="150" cy="24" r="4" fill={stroke('machine')} />
          <rect
            x="176"
            y="12"
            width="38"
            height="24"
            rx="4"
            fill={fill('machine')}
            stroke={stroke('machine')}
            strokeWidth="2.5"
          />
        </g>

        {/* suspension ropes: sheave to car, sheave to counterweight */}
        <g opacity={dim('machine')} stroke={stroke('machine')} strokeWidth="1.6">
          <line x1="140" y1="38" x2="140" y2="150" />
          <line x1="146" y1="38" x2="146" y2="150" />
          <line x1="158" y1="38" x2="212" y2="96" />
          <line x1="164" y1="38" x2="218" y2="96" />
        </g>

        {/* counterweight */}
        <rect
          x="205"
          y="96"
          width="20"
          height="62"
          rx="3"
          opacity={dim('shaft')}
          fill={fill('shaft')}
          stroke={stroke('shaft')}
          strokeWidth="2"
        />

        {/* car */}
        <g opacity={dim('cabin')}>
          <rect
            x="118"
            y="150"
            width="84"
            height="80"
            rx="5"
            fill={fill('cabin')}
            stroke={stroke('cabin')}
            strokeWidth="2.5"
          />
          {/* car operating panel */}
          <rect
            x="192"
            y="166"
            width="6"
            height="20"
            rx="2"
            fill={stroke('cabin')}
          />
          {/* car door opening */}
          <line
            x1="160"
            y1="196"
            x2="160"
            y2="230"
            stroke={stroke('cabin')}
            strokeWidth="2"
          />
        </g>

        {/* landing door at the floor below the car */}
        <g opacity={dim('landing')}>
          <line
            x1="96"
            y1="286"
            x2="246"
            y2="286"
            stroke="var(--color-border)"
            strokeWidth="2"
          />
          <rect
            x="120"
            y="286"
            width="36"
            height="42"
            fill={fill('landing')}
            stroke={stroke('landing')}
            strokeWidth="2.5"
          />
          <rect
            x="156"
            y="286"
            width="36"
            height="42"
            fill={fill('landing')}
            stroke={stroke('landing')}
            strokeWidth="2.5"
          />
          {/* interlock on the landing door */}
          <circle cx="156" cy="298" r="5" fill={stroke('landing')} />
        </g>

        {/* controller cabinet, outside the shaft */}
        <g opacity={dim('controller')}>
          <rect
            x="22"
            y="92"
            width="58"
            height="96"
            rx="5"
            fill={fill('controller')}
            stroke={stroke('controller')}
            strokeWidth="2.5"
          />
          <line
            x1="22"
            y1="116"
            x2="80"
            y2="116"
            stroke={stroke('controller')}
            strokeWidth="2"
          />
          {[128, 144, 160].map((y) => (
            <line
              key={y}
              x1="34"
              y1={y}
              x2="68"
              y2={y}
              stroke={stroke('controller')}
              strokeWidth="3"
              strokeLinecap="round"
            />
          ))}
          {/* travelling cable to the shaft */}
          <path
            d="M80 140 C 92 150, 92 160, 96 168"
            fill="none"
            stroke={stroke('controller')}
            strokeWidth="1.8"
            strokeDasharray="4 3"
          />
        </g>

        {/* pit */}
        <rect
          x="96"
          y="328"
          width="150"
          height="14"
          rx="3"
          fill="var(--color-muted)"
          stroke="var(--color-border)"
          strokeWidth="2"
        />
      </svg>
      <figcaption className="mt-2 text-center text-caption leading-6 text-muted-foreground">
        موضع الجزء: {ZONE_LABELS_AR[zone]} — مقطع تعليمي مبسّط، لا يُستخدم
        للتركيب.
      </figcaption>
    </figure>
  )
}
