'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Maximize2, Minimize2, Minus, Pause, Play, Plus, RotateCcw, Rotate3d, type LucideIcon } from 'lucide-react'
import { apart } from '@/content/guides/apart'
import type { GuideView } from '@/content/guides/views'
import type { Spot } from '@/lib/guide3d/viewer'
import { nodesOf } from '@/lib/guide3d/motion'
import { cn } from '@/lib/utils'
import { ExplodeIcon } from './ExplodeIcon'
import type { Stage } from './useStage'

export interface Pin {
  /** A piece of the model, or the start of several pieces' names. */
  key: string
  label: string
  n: number
}

function Tool({ icon: Icon, label, text, on, onClick, className }: { icon: LucideIcon | typeof ExplodeIcon; label: string; text?: string; on?: boolean; onClick: () => void; className?: string }) {
  return (
    <button
      type="button"
      aria-pressed={on}
      aria-label={label}
      title={label}
      onClick={onClick}
      className={cn(
        'focus-ring pointer-events-auto inline-flex h-10 shrink-0 items-center justify-center gap-2 rounded-lg border text-sm font-semibold shadow-1 transition-colors',
        text ? 'px-3' : 'w-10',
        on ? 'border-primary bg-primary text-primary-foreground' : 'border-border bg-card text-foreground hover:bg-surface',
        className,
      )}
    >
      <Icon className="size-5" strokeWidth={1.75} aria-hidden />
      {text}
    </button>
  )
}

/** Between two numbers, middle to middle (CSS px): each can be read and tapped. */
const GAP = 28
/** A phone's width, for the numbers on the picture: placed before the page knows its own. */
const PHONE = 390

/** The picture's own shape inside whatever frame it is given. */
const boxed = (aspect: number): React.CSSProperties => ({ width: `min(100cqw, calc(100cqh * ${aspect}))`, aspectRatio: aspect })

/**
 * The model in its frame: the picture and its numbers from the first paint, then the live model in the same place and
 * from the same angle. One finger turns it and still scrolls the page; full screen gives it every gesture.
 */
export function StageFrame({
  stage,
  view,
  pins,
  className,
  caption,
  inline,
  embedded,
  pan,
  onPlay,
  children,
  aspect = 4 / 3,
}: {
  stage: Stage
  /** Where the pieces sit on the pictures (content/guides/views.ts). */
  view: GuideView
  pins: Pin[]
  className?: string
  /** In full screen, where the page's lists are out of sight. */
  caption?: React.ReactNode
  /** Shows the caption in the page as well. */
  inline?: boolean
  /** Inside the app, where the frame is the whole page: every gesture is the model's and the app has its own full screen. */
  embedded?: boolean
  /** Embedded in a list that scrolls: up-and-down drags are the list's. */
  pan?: boolean
  /** Replaces the plain start of the movement (a page may also open its captions). */
  onPlay?: () => void
  /** Drawn over the model instead of the numbers (the lift's place names). */
  children?: React.ReactNode
  /** Of the picture in its resting state. */
  aspect?: number
}) {
  const { model, live, phase, act, onSpots, mount } = stage
  const layer = useRef<HTMLDivElement>(null)
  const [full, setFull] = useState(false)
  const motion = model.motion
  const closeUp = stage.view ? view.viewSpots?.[stage.view] : undefined
  const at = stage.open && view.openSpots ? view.openSpots : (closeUp ?? view.spots)
  const names = useMemo(() => Object.keys(at), [at])
  const picture = (size = '') => `/images/guides/3d/${model.key}${stage.open && view.openSpots ? '-parts' : closeUp ? `-${stage.view}` : ''}${size}.webp?v=${view.v}`
  const shape = closeUp ? 4 / 3 : aspect
  const pinKeys = pins.map((p) => p.key).join()
  /** On the picture: each number's place, and how far it steps aside for its neighbours. */
  const marks = useMemo(() => {
    const on = pins.flatMap((p) => {
      const s = at[nodesOf(names, p.key)[0]]
      return s ? [{ p, s, x: s[0] * PHONE, y: (s[1] * PHONE) / shape }] : []
    })
    return apart(on, GAP).map((m, i) => ({ p: m.p, left: `calc(${m.s[0] * 100}% + ${(m.x - on[i].x).toFixed(1)}px)`, top: `calc(${m.s[1] * 100}% + ${(m.y - on[i].y).toFixed(1)}px)` }))
  }, [pins, at, names, shape])

  // The live numbers follow the model without rendering the page.
  const place = useCallback((all: Spot[]) => {
    const el = layer.current
    if (!el) return
    const by = new Map(all.map((s) => [s.key, s]))
    const seen: { b: HTMLElement; x: number; y: number }[] = []
    for (const b of el.querySelectorAll<HTMLElement>('[data-spot]')) {
      let s: Spot | undefined
      for (const k of nodesOf(by.keys(), b.dataset.spot!)) {
        const c = by.get(k)!
        if (!s || c.shown > s.shown) s = c
      }
      b.style.opacity = s ? String(s.shown) : '0'
      b.style.pointerEvents = s?.shown ? '' : 'none'
      if (s?.shown) seen.push({ b, x: s.x, y: s.y })
      else if (s) b.style.transform = `translate(${s.x}px, ${s.y}px) translate(-50%, -50%)`
    }
    for (const { b, x, y } of apart(seen, GAP)) b.style.transform = `translate(${x}px, ${y}px) translate(-50%, -50%)`
  }, [])
  // What stands over the model instead of the numbers follows pieces of its own.
  const covered = !!children
  useEffect(() => (covered ? undefined : onSpots(place)), [onSpots, place, covered])
  useEffect(() => {
    if (live && !covered) act((v) => v.setPins(pinKeys ? pinKeys.split(',') : []))
  }, [live, act, pinKeys, covered])

  useEffect(() => {
    if (live) act((v) => v.setImmersive(full || (!!embedded && !pan)))
    if (!full) return
    const was = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setFull(false)
    window.addEventListener('keydown', onKey)
    return () => {
      document.body.style.overflow = was
      window.removeEventListener('keydown', onKey)
    }
  }, [full, embedded, pan, live, act])

  const busy = stage.picked || stage.open || stage.run || stage.lit || stage.view
  const running = !!stage.run && stage.run.clip === motion?.clip
  const dot = (p: Pin, style?: React.CSSProperties) => {
    const on = stage.picked === p.key
    return (
      <button
        key={p.key}
        type="button"
        data-spot={p.key}
        aria-pressed={on}
        aria-label={`${p.n}. ${p.label}`}
        onClick={() => stage.pick(p.key)}
        style={style}
        className="group pointer-events-auto absolute left-0 top-0 grid size-9 place-items-center rounded-full outline-none transition-opacity duration-200"
      >
        <span
          className={cn(
            'grid place-items-center rounded-full border-2 border-white text-xs font-bold tabular-nums shadow-2 transition-[width,height,background-color] duration-150 group-focus-visible:ring-2 group-focus-visible:ring-ring',
            on ? 'size-8 bg-primary text-primary-foreground' : 'size-6 bg-scrim/85 text-scrim-foreground',
          )}
        >
          {p.n}
        </span>
      </button>
    )
  }

  return (
    <figure
      data-stage={model.key}
      data-phase={phase}
      className={cn('overflow-hidden bg-photo [container-type:size]', full ? 'fixed inset-0 z-[70] h-dvh w-screen' : cn('relative w-full', className))}
    >
      <div className={cn('absolute inset-0 grid place-items-center transition-opacity duration-300', live && 'pointer-events-none opacity-0')}>
        <div className="relative" style={boxed(shape)}>
          <img
            src={picture()}
            srcSet={`${picture('-m')} ${shape >= 1 ? 800 : 720}w, ${picture()} ${shape >= 1 ? 1200 : 900}w`}
            sizes={full ? '100vw' : shape >= 1 ? '(min-width: 1024px) 700px, 100vw' : '(min-width: 1024px) 500px, 94vw'}
            alt={model.altAr}
            width={shape >= 1 ? 1200 : 900}
            height={shape >= 1 ? 900 : 1200}
            fetchPriority="high"
            className="absolute inset-0 size-full object-contain"
          />
          {!live && !children && (
            <div dir="ltr" className="absolute inset-0">
              {marks.map(({ p, left, top }) => dot(p, { left, top, transform: 'translate(-50%, -50%)' }))}
            </div>
          )}
        </div>
      </div>
      <div ref={mount} className={cn('absolute inset-0 transition-opacity duration-300', live ? 'cursor-grab opacity-100 active:cursor-grabbing' : 'pointer-events-none opacity-0')} />
      {live && !children && (
        <div ref={layer} dir="ltr" className="pointer-events-none absolute inset-0">
          {pins.map((p) => dot(p, { opacity: 0 }))}
        </div>
      )}
      {children}

      <div className="pointer-events-none absolute end-2 top-2 flex flex-col gap-2 print:hidden">
        {!embedded && <Tool icon={full ? Minimize2 : Maximize2} label={full ? 'إغلاق ملء الشاشة' : 'ملء الشاشة'} onClick={() => setFull(!full)} />}
        {live && !embedded && (
          <span className={cn('flex flex-col gap-2', !full && 'max-lg:hidden')}>
            <Tool icon={Plus} label="تقريب" onClick={() => act((v) => v.zoom(0.78))} />
            <Tool icon={Minus} label="إبعاد" onClick={() => act((v) => v.zoom(1.28))} />
          </span>
        )}
      </div>
      <p
        aria-hidden
        className={cn('pointer-events-none absolute start-3 top-3 flex items-center gap-2 rounded-md bg-card/90 px-2 py-1 text-xs font-medium text-muted-foreground transition-opacity', (busy || phase === 'off') && 'opacity-0')}
      >
        <Rotate3d className="size-4" />
        {phase === 'loading' ? 'يجري تحميل المجسم' : 'اسحب للتدوير'}
      </p>
      <div className={cn('pointer-events-none absolute inset-x-2 bottom-2 flex flex-col gap-2 print:hidden', full && 'pb-[env(safe-area-inset-bottom)]')}>
        {(full || inline) && caption && <div className="pointer-events-auto max-w-xl rounded-xl border border-border bg-card/95 px-4 py-3 shadow-2">{caption}</div>}
        <div className="flex items-center gap-2">
          {motion && (
            <Tool icon={stage.run?.on && running ? Pause : Play} label={stage.run?.on && running ? 'إيقاف الحركة' : motion.labelAr} text={stage.run?.on && running ? 'إيقاف' : 'شغّل'} on={running} onClick={onPlay ?? stage.toggle} />
          )}
          {view.openSpots && <Tool icon={ExplodeIcon} label={stage.open ? 'تجميع' : 'تفكيك'} text={stage.open ? 'تجميع' : 'فكّك'} on={stage.open} onClick={stage.toggleOpen} />}
          {busy && <Tool icon={RotateCcw} label="إعادة العرض" onClick={stage.reset} />}
        </div>
      </div>
    </figure>
  )
}
