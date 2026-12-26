'use client'

import { useEffect, useRef } from 'react'
import type { Show } from '@/content/guides/lesson-types'
import type { Stage } from './useStage'

/**
 * The model inside the Montra apps. They show /guides/3d/<key> in a WebView and draw everything round it themselves
 * (mobile/packages/core/src/guides/stage), so the two sides only pass short messages. Keep both files in step.
 *
 * App → page, as `window.__montraStage(message)`: what to show.
 * Page → app, as JSON `{ source: 'montra-stage', ... }`: what is on show, whoever asked for it.
 */
export type StageOrder =
  | { do: 'show'; show?: Show }
  | { do: 'pick'; key: string | null }
  | { do: 'toggle' }
  | { do: 'step'; i: number }
  | { do: 'visit'; place: string | null; nodes?: string[] | null }
  | { do: 'spread'; open: boolean }
  | { do: 'reset' }
  /** Which numbers stand on the model; the page starts with the lesson's own. */
  | { do: 'pins'; pins: { key: string; label: string; n: number }[] }
  /** The lift's place names on or off. */
  | { do: 'places'; on: boolean }
  /** Every drag is the model's (full screen), or only the sideways ones, inside a list that scrolls. */
  | { do: 'free'; on: boolean }

export type StageReport = {
  ready: boolean
  off: boolean
  picked: string | null
  open: boolean
  view: string | null
  run: Stage['run']
  /** A piece of the lift, or one of its named places, was tapped: the app decides what that means. */
  tapped?: string | null
  place?: string
}

declare global {
  interface Window {
    __montraStage?: (order: StageOrder) => void
  }
}

export function tellApp(report: Partial<StageReport>) {
  try {
    window.ReactNativeWebView?.postMessage(JSON.stringify({ source: 'montra-stage', ...report }))
  } catch {
    // Best effort: the model keeps working without the app hearing of it.
  }
}

/** Follows the app's orders and tells it what is on show. */
export function useAppStage(stage: Stage, extra: { pins: (p: { key: string; label: string; n: number }[]) => void; places: (on: boolean) => void; free: (on: boolean) => void }) {
  const now = useRef({ stage, extra })
  useEffect(() => {
    now.current = { stage, extra }
  })
  useEffect(() => {
    window.__montraStage = (o) => {
      const { stage: s, extra: x } = now.current
      if (o.do === 'show') s.show(o.show)
      else if (o.do === 'pick') s.show(o.key ? { piece: o.key } : undefined)
      else if (o.do === 'toggle') s.toggle()
      else if (o.do === 'step') s.goStep(o.i)
      else if (o.do === 'visit') s.visit(o.place, o.nodes ?? null)
      else if (o.do === 'spread') s.spread(o.open)
      else if (o.do === 'reset') s.reset()
      else if (o.do === 'pins') x.pins(o.pins)
      else if (o.do === 'places') x.places(o.on)
      else if (o.do === 'free') x.free(o.on)
    }
    return () => {
      delete window.__montraStage
    }
  }, [])
  const { phase, picked, open, view, run } = stage
  useEffect(() => {
    tellApp({ ready: phase === 'ready', off: phase === 'off', picked, open, view, run })
  }, [phase, picked, open, view, run])
}
