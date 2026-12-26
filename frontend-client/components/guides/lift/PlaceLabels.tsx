'use client'

import { useCallback, useEffect, useRef } from 'react'
import { GUIDE_PLACES, type PlaceKey } from '@/content/guides/places'
import type { GuideView } from '@/content/guides/views'
import type { Spot } from '@/lib/guide3d/viewer'
import type { Stage } from '../stage/useStage'

const GAP = 48

/** The lift's places named beside it, each tied to its spot by a line. They follow the model as it turns. */
export function PlaceLabels({ stage, view, aspect, onChoose }: { stage: Stage; view: GuideView; aspect: number; onChoose: (place: PlaceKey) => void }) {
  const box = useRef<HTMLDivElement>(null)
  const lines = useRef<SVGSVGElement>(null)

  const lay = useCallback((at: Map<string, { x: number; y: number }>) => {
    const el = box.current, svg = lines.current
    if (!el || !svg) return
    const w = el.clientWidth, h = el.clientHeight
    if (!w || !h) return
    for (const side of ['left', 'right'] as const) {
      const row = GUIDE_PLACES.filter((p) => p.side === side && at.has(p.pin)).sort((a, b) => at.get(a.pin)!.y - at.get(b.pin)!.y)
      // Beside its spot, but never on top of the one above; pushed back up if the column runs out of room.
      const ys = row.map((p) => at.get(p.pin)!.y)
      for (let i = 0; i < ys.length; i++) ys[i] = Math.max(ys[i], i ? ys[i - 1] + GAP : 64)
      for (let i = ys.length - 1; i >= 0; i--) ys[i] = Math.min(ys[i], i === ys.length - 1 ? h - 76 : ys[i + 1] - GAP)
      row.forEach((p, i) => {
        const chip = el.querySelector<HTMLElement>(`[data-place="${p.key}"]`), line = svg.querySelector<SVGLineElement>(`[data-line="${p.key}"]`), dot = svg.querySelector<SVGCircleElement>(`[data-dot="${p.key}"]`)
        if (!chip || !line || !dot) return
        const to = at.get(p.pin)!
        chip.style.top = `${ys[i]}px`
        const x = side === 'left' ? chip.offsetLeft + chip.offsetWidth : chip.offsetLeft
        line.setAttribute('x1', String(x)); line.setAttribute('y1', String(ys[i])); line.setAttribute('x2', String(to.x)); line.setAttribute('y2', String(to.y))
        dot.setAttribute('cx', String(to.x)); dot.setAttribute('cy', String(to.y))
        line.style.opacity = dot.style.opacity = '1'
      })
    }
  }, [])

  // On the picture: from the spots the build measured.
  const still = useCallback(() => {
    const el = box.current
    if (!el) return
    const w = el.clientWidth, h = el.clientHeight, pw = Math.min(w, h * aspect), ph = pw / aspect
    lay(new Map(GUIDE_PLACES.filter((p) => view.spots[p.pin]).map((p) => [p.pin, { x: (w - pw) / 2 + view.spots[p.pin][0] * pw, y: (h - ph) / 2 + view.spots[p.pin][1] * ph }])))
  }, [aspect, lay, view])
  const { onSpots, live, act } = stage
  useEffect(() => {
    if (live) return
    still()
    const ro = new ResizeObserver(still)
    if (box.current) ro.observe(box.current)
    return () => ro.disconnect()
  }, [live, still])
  useEffect(() => {
    if (!live) return
    act((v) => v.setPins(GUIDE_PLACES.map((p) => p.pin)))
    return onSpots((all: Spot[]) => lay(new Map(all.map((s) => [s.key, s]))))
  }, [live, onSpots, act, lay])

  return (
    <div ref={box} dir="ltr" className="pointer-events-none absolute inset-0">
      <svg ref={lines} aria-hidden className="absolute inset-0 size-full text-scrim">
        {GUIDE_PLACES.map((p) => (
          <g key={p.key}>
            <line data-line={p.key} stroke="currentColor" strokeWidth={1.5} style={{ opacity: 0 }} />
            <circle data-dot={p.key} r={3.5} fill="currentColor" style={{ opacity: 0 }} />
          </g>
        ))}
      </svg>
      {GUIDE_PLACES.map((p) => (
        <button
          key={p.key}
          type="button"
          data-place={p.key}
          onClick={() => onChoose(p.key)}
          style={{ top: `${(view.spots[p.pin]?.[1] ?? 0.5) * 100}%` }}
          className={`focus-ring pointer-events-auto absolute inline-flex min-h-10 -translate-y-1/2 items-center rounded-lg bg-scrim px-3 text-sm font-bold text-scrim-foreground shadow-2 transition-colors hover:bg-primary hover:text-primary-foreground ${p.side === 'left' ? 'left-3 lg:left-14' : 'right-3'}`}
        >
          <span dir="rtl">{p.nameAr}</span>
        </button>
      ))}
    </div>
  )
}
