'use client'

import { useEffect, useMemo } from 'react'
import Link from 'next/link'
import { ArrowLeft } from 'lucide-react'
import { ELEVATOR_MODEL } from '@/content/guides/lessons/elevator'
import { partAt, type PlaceKey } from '@/content/guides/places'
import { PLACE_SHELF } from '@/content/guides/shelves'
import type { GuideView } from '@/content/guides/views'
import { cn } from '@/lib/utils'
import type { PlaceCards } from '../guide-data'
import { guideHref } from '../href'
import { StageFrame, type Pin } from '../stage/StageFrame'
import { useStage } from '../stage/useStage'
import { PlaceLabels } from './PlaceLabels'
import { LIFT_ASPECT } from './aspect'

/**
 * The way into the guide: the whole lift with its places named. Choosing one flies there and lists its parts; a piece
 * tapped on the model says what it is and opens its lesson.
 */
export function LiftMap({ places, view }: { places: PlaceCards[]; view: GuideView }) {
  const stage = useStage(ELEVATOR_MODEL, view.v, { focus: true, tap })
  const place = stage.view as PlaceKey | null
  const here = places.find((p) => p.key === place)
  const all = useMemo(() => new Map(places.flatMap((p) => p.parts.map((x) => [x.slug, x] as const))), [places])
  const pins = useMemo<Pin[]>(() => here?.parts.map((x, i) => ({ key: x.node, label: x.nameAr, n: i + 1 })) ?? [], [here])
  // The piece in hand, whether its number, its card or the model itself was tapped.
  const hit = stage.picked ? partAt(stage.picked) : undefined
  const chosen = here?.parts.find((x) => x.node === stage.picked) ?? (hit && all.get(hit.slug))
  const step = stage.run && stage.run.step >= 0 ? ELEVATOR_MODEL.motion!.steps[stage.run.step] : undefined

  const go = (key: PlaceKey | null) => {
    if (key) stage.visit(key)
    else stage.reset()
  }
  function tap(node: string | null) {
    const at = node ? partAt(node) : undefined
    // From far away a tap goes to the place; close up it names the piece.
    if (!place) return go(at?.place ?? (node === 'panel' || node === 'leaf' ? 'panel' : node === 'cabin' ? 'car' : null))
    if (at) stage.show({ piece: here!.parts.find((x) => x.slug === at.slug)?.node ?? node! })
    else if (stage.picked) go(place)
  }

  // /guides#panel opens on that place (the lessons' «back to its place» links).
  const { visit } = stage
  useEffect(() => {
    const read = () => {
      const h = window.location.hash.slice(1)
      if (places.some((p) => p.key === h)) visit(h)
    }
    const id = requestAnimationFrame(read)
    window.addEventListener('hashchange', read)
    return () => {
      cancelAnimationFrame(id)
      window.removeEventListener('hashchange', read)
    }
  }, [places, visit])

  const caption = chosen ? (
    <div className="flex items-end gap-3">
      <div className="min-w-0 flex-1">
        <p className="font-bold leading-6">{chosen.nameAr}</p>
        <p className="mt-1 line-clamp-3 text-sm leading-6 text-muted-foreground">{chosen.ideaAr}</p>
      </div>
      <Link href={guideHref(chosen.slug)} className="focus-ring inline-flex min-h-11 shrink-0 items-center gap-2 rounded-lg bg-primary px-4 text-sm font-bold text-primary-foreground hover:bg-primary-hover">
        افتح
        <ArrowLeft className="size-4" aria-hidden />
      </Link>
    </div>
  ) : step ? (
    <div aria-live="polite">
      <p className="font-bold leading-6">{step.titleAr}</p>
      <p className="mt-1 text-sm leading-6 text-muted-foreground">{step.textAr}</p>
    </div>
  ) : null

  return (
    <div className="lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)] lg:items-start lg:gap-8">
      <div className="-mx-5 lg:sticky lg:top-24 lg:mx-0">
        <StageFrame
          stage={stage}
          view={view}
          pins={pins}
          aspect={LIFT_ASPECT}
          className="h-[min(115vw,56svh)] border-y border-border lg:h-[min(76vh,720px)] lg:rounded-xl lg:border"
          caption={caption}
          inline
        >
          {!place && !stage.run && !stage.picked ? <PlaceLabels stage={stage} view={view} aspect={LIFT_ASPECT} onChoose={go} /> : undefined}
        </StageFrame>
      </div>

      <div className="min-w-0">
        <div role="group" aria-label="أماكن المصعد" className="-mx-5 flex gap-2 overflow-x-auto px-5 py-3 [scrollbar-width:none] lg:mx-0 lg:flex-wrap lg:px-0 lg:pt-0">
          {[null, ...places.map((p) => p.key)].map((k) => {
            const on = place === k
            return (
              <button key={k ?? 'all'} type="button" aria-pressed={on} onClick={() => go(k)} className={cn('focus-ring min-h-11 shrink-0 rounded-full border px-4 text-sm font-semibold transition-colors', on ? 'border-primary bg-primary text-primary-foreground' : 'border-border bg-card hover:bg-surface')}>
                {k ? places.find((p) => p.key === k)!.nameAr : 'المصعد كله'}
              </button>
            )
          })}
        </div>
        {places.map((p) => (
          <section key={p.key} hidden={!!place && place !== p.key} aria-labelledby={`place-${p.key}`} className="mt-3 first-of-type:mt-0">
            <div className="flex items-end justify-between gap-3">
              <h3 id={`place-${p.key}`} className="flex min-w-0 flex-wrap items-baseline gap-x-2 font-bold">
                {p.nameAr}
                <span className="text-sm font-normal text-muted-foreground">{p.textAr}</span>
              </h3>
              <Link href={`/categories/${PLACE_SHELF[p.key]}`} aria-label={`قطع غيار ${p.nameAr} في المتجر`} className="focus-ring -my-2 inline-flex min-h-11 shrink-0 items-center rounded text-sm font-semibold text-primary hover:underline">
                قطع الغيار
              </Link>
            </div>
            <ul className="mt-2 grid grid-cols-3 gap-2 sm:grid-cols-4 lg:grid-cols-4">
              {p.parts.map((x, i) => (
                <li key={x.slug}>
                  <Link
                    href={guideHref(x.slug)}
                    onPointerEnter={(e) => e.pointerType === 'mouse' && stage.live && place === p.key && stage.act((v) => v.select([x.node]))}
                    onPointerLeave={(e) => e.pointerType === 'mouse' && stage.live && place === p.key && !stage.picked && stage.act((v) => v.select(null))}
                    className={cn('focus-ring group relative flex h-full flex-col overflow-hidden rounded-xl border bg-card transition-colors hover:border-primary', chosen?.slug === x.slug ? 'border-primary' : 'border-border')}
                  >
                    <span className="grid aspect-[4/3] place-items-center bg-photo p-1">
                      <img src={x.thumb} alt="" width={320} height={240} loading="lazy" className="size-full object-contain" />
                    </span>
                    {place === p.key && <span aria-hidden className="absolute start-1 top-1 grid size-6 place-items-center rounded-full bg-scrim text-xs font-bold tabular-nums text-scrim-foreground">{i + 1}</span>}
                    <span className="grid flex-1 place-items-center px-2 py-2 text-center text-sm font-semibold leading-5 group-hover:text-primary">{x.nameAr}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
    </div>
  )
}
