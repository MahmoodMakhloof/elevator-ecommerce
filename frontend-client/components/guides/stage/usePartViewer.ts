'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import type { PartViewer, Spot } from '@/lib/guide3d/viewer'

/** idle: the picture; loading; ready: the canvas; off: no WebGL here, the picture stays. */
export type Phase = 'idle' | 'loading' | 'ready' | 'off'

/** When the page has nothing better to do: the picture is already there. */
function whenIdle(f: () => void): () => void {
  if (typeof window.requestIdleCallback !== 'function') {
    const id = window.setTimeout(f, 350)
    return () => window.clearTimeout(id)
  }
  const id = window.requestIdleCallback(f, { timeout: 1500 })
  return () => window.cancelIdleCallback(id)
}

/**
 * Brings the 3D part in when its place on the page comes near the screen (or at once when asked), and takes it
 * away with the page. On a metered connection it waits for a tap.
 */
export function usePartViewer(
  host: HTMLDivElement | null,
  key: string,
  version: string,
  on: { spots: (s: Spot[]) => void; pick: (node: string | null) => void; tick: (t: number, running: boolean) => void },
) {
  const viewer = useRef<PartViewer | null>(null)
  const handlers = useRef(on)
  const queue = useRef<((v: PartViewer) => void)[]>([])
  const start = useRef<() => void>(() => undefined)
  const [phase, setPhase] = useState<Phase>('idle')
  useEffect(() => {
    handlers.current = on
  })

  useEffect(() => {
    if (!host) return
    // Of this mount only: a part that arrives after its page went away is put back.
    let gone = false, wanted = false
    const load = () => {
      if (wanted || gone) return
      wanted = true
      setPhase('loading')
      import('@/lib/guide3d/viewer')
        .then(({ PartViewer }) =>
          PartViewer.create(host, key, version, {
            spots: (s) => handlers.current.spots(s),
            pick: (n) => handlers.current.pick(n),
            tick: (t, r) => handlers.current.tick(t, r),
            lost: () => setPhase('off'),
          }),
        )
        .then((v) => {
          if (gone) return v.dispose()
          viewer.current = v
          setPhase('ready')
          for (const f of queue.current.splice(0)) f(v)
        })
        .catch(() => !gone && setPhase('off'))
    }
    start.current = load
    const saving = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData
    let calledOff = () => {}
    const seen = new IntersectionObserver(
      ([e]) => {
        if (!e.isIntersecting) return
        seen.disconnect()
        calledOff = whenIdle(load)
      },
      { rootMargin: '120px' },
    )
    if (!saving) seen.observe(host)
    // Asked for before the page was ready.
    if (queue.current.length) load()
    return () => {
      gone = true
      start.current = () => undefined
      calledOff()
      seen.disconnect()
      viewer.current?.dispose()
      viewer.current = null
      setPhase('idle')
    }
  }, [host, key, version])

  /** Does it now, or as soon as the part is here (a tap also brings it in). */
  const act = useCallback((f: (v: PartViewer) => void) => {
    if (viewer.current) f(viewer.current)
    else {
      queue.current.push(f)
      start.current()
    }
  }, [])
  return { phase, act }
}
