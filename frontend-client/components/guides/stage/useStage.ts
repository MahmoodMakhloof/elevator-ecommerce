'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { GuideModel, Show } from '@/content/guides/lesson-types'
import { stepAt } from '@/lib/guide3d/motion'
import type { Spot } from '@/lib/guide3d/viewer'
import { usePartViewer } from './usePartViewer'

/** What the movement is doing: which clip, which caption is in force, running or held. */
export interface Run {
  clip: string
  step: number
  on: boolean
}

/**
 * One 3D model on a page and everything that can be asked of it. The page's lists and the model share this state:
 * tapping either side moves the other. Before the live model arrives the same state drives the pictures.
 */
export function useStage(
  model: GuideModel,
  /** Of the model's files (content/guides/views.ts), so a rebuilt model is never read from an old cache. */
  version: string,
  { focus = false, tap }: { /** Fly to a piece when it is chosen (the whole lift). */ focus?: boolean; /** Takes over what a tap on the model does. */ tap?: (node: string | null) => void } = {},
) {
  const [host, mount] = useState<HTMLDivElement | null>(null)
  /** Numbers and clock are followed on every drawn frame, without rendering the page. */
  const spots = useRef<((s: Spot[]) => void) | null>(null)
  const time = useRef<((t: number) => void) | null>(null)
  const clock = useRef(0)
  const [picked, setPicked] = useState<string | null>(null)
  const [lit, setLit] = useState<string[] | null>(null)
  const [open, setOpen] = useState(false)
  const [run, setRun] = useState<Run | null>(null)
  const [view, setView] = useState<string | null>(null)
  const motion = model.motion
  const starts = useMemo(() => motion?.steps.map((s) => s.t) ?? [], [motion])
  const keys = useMemo(() => new Set(model.items.map((i) => i.key)), [model])
  const pickRef = useRef<(k: string | null) => void>(() => undefined)
  const tapRef = useRef(tap)

  const { phase, act } = usePartViewer(host, model.key, version, {
    spots: (s) => spots.current?.(s),
    pick: (node) => {
      if (tapRef.current) return tapRef.current(node)
      // The piece tapped, the family it belongs to (lining_l → lining), or the longest name it starts with (door_1l → door_1).
      const k = node && (keys.has(node) ? node : keys.has(node.split('_')[0]) ? node.split('_')[0] : [...keys].filter((x) => node.startsWith(x)).sort((a, b) => b.length - a.length)[0])
      pickRef.current(k || null)
    },
    tick: (t, on) => {
      clock.current = t
      time.current?.(t)
      setRun((r) => {
        if (!r) return r
        const step = r.clip === motion?.clip ? stepAt(starts, t) : -1
        return r.step === step && r.on === on ? r : { ...r, step, on }
      })
    },
  })

  const pick = useCallback(
    (key: string | null) => {
      const next = key && key !== picked ? key : null
      setPicked(next)
      setLit(null)
      setRun(null)
      act((v) => {
        v.stop()
        v.select(next ? [next] : null)
        if (focus) {
          if (next) v.focus([next])
          else v.look(view)
        }
      })
    },
    [act, picked, focus, view],
  )
  useEffect(() => {
    pickRef.current = pick
    tapRef.current = tap
  })

  const play = useCallback(
    (clip?: string, from = 0, to?: number) => {
      const name = clip ?? motion?.clip
      if (!name) return
      setPicked(null)
      setLit(null)
      setOpen(false)
      clock.current = from
      setRun({ clip: name, step: name === motion?.clip ? stepAt(starts, from) : -1, on: true })
      act((v) => {
        v.select(null)
        v.play(name, from, to)
      })
    },
    [act, motion, starts],
  )

  /** Play, hold where it is, go on; from the start again once it has ended. */
  const toggle = useCallback(() => {
    if (!motion) return
    if (run?.clip === motion.clip && run.on) {
      act((v) => v.hold(motion.clip, clock.current))
      setRun({ ...run, on: false })
    } else play(motion.clip, run?.clip === motion.clip && clock.current < motion.seconds - 0.05 ? clock.current : 0)
  }, [act, motion, play, run])

  /** One caption's stretch of the movement. */
  const goStep = useCallback(
    (i: number) => motion && play(motion.clip, motion.steps[i].t, motion.steps[i + 1]?.t ?? motion.seconds),
    [motion, play],
  )

  /** What a line of the lesson asks to see. */
  const show = useCallback(
    (s?: Show) => {
      if (s?.clip) return play(s.clip, s.from ?? 0, s.to)
      setRun(null)
      setLit(null)
      setPicked(s?.piece ?? null)
      act((v) => {
        v.stop()
        v.select(s?.piece ? [s.piece] : null)
        if (focus && s?.piece) v.focus([s.piece])
      })
    },
    [act, play, focus],
  )

  /** Goes to a place of the lift and lights some of its pieces. */
  const visit = useCallback(
    (place: string | null, nodes: string[] | null = null) => {
      setPicked(null)
      setRun(null)
      setOpen(false)
      setView(place)
      setLit(nodes?.length ? nodes : null)
      act((v) => {
        v.stop()
        v.look(place)
        v.select(nodes?.length ? nodes : null)
      })
    },
    [act],
  )

  const spread = useCallback(
    (to: boolean) => {
      setRun(null)
      setOpen(to)
      act((v) => v.setOpen(to ? 1 : 0))
    },
    [act],
  )
  const toggleOpen = useCallback(() => spread(!open), [spread, open])

  const reset = useCallback(() => {
    setPicked(null)
    setLit(null)
    setOpen(false)
    setRun(null)
    setView(null)
    act((v) => v.reset())
  }, [act])

  /** One listener at a time; both give back how to stop listening. */
  const onSpots = useCallback((f: (s: Spot[]) => void) => {
    spots.current = f
    return () => {
      if (spots.current === f) spots.current = null
    }
  }, [])
  const onTime = useCallback((f: (t: number) => void) => {
    time.current = f
    return () => {
      if (time.current === f) time.current = null
    }
  }, [])

  return { model, mount, onSpots, onTime, phase, live: phase === 'ready', act, picked, lit, open, run, view, pick, play, toggle, goStep, show, visit, spread, toggleOpen, reset }
}

export type Stage = ReturnType<typeof useStage>
