'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { cn } from '@/lib/utils'

export interface LessonTab {
  key: string
  label: string
  /** What the panel answers, in words people search for: for screen readers, search engines and paper. */
  title: string
  panel: React.ReactNode
}

/**
 * The lesson beside (or, on a phone, under) its model. Every panel is in the page from the start, so search engines
 * and readers without scripts get the whole guide; the address keeps the open one (#faults).
 */
export function LessonTabs({ tabs, active, onChange, label }: { tabs: LessonTab[]; active: string; onChange: (key: string) => void; label: string }) {
  const top = useRef<HTMLDivElement>(null)
  const list = useRef<HTMLDivElement>(null)
  const go = (key: string) => {
    onChange(key)
    window.history.replaceState(null, '', `#${key}`)
    // Start of the panel, unless the reader is still above it.
    const el = top.current
    if (el && el.getBoundingClientRect().top < parseFloat(getComputedStyle(el).scrollMarginTop)) el.scrollIntoView({ block: 'start' })
  }
  useEffect(() => {
    const b = list.current?.querySelector<HTMLElement>('[aria-selected=true]')
    const l = list.current
    if (b && l) l.scrollTo({ left: b.offsetLeft - (l.clientWidth - b.offsetWidth) / 2, behavior: 'smooth' })
  }, [active])
  const keys = (e: React.KeyboardEvent) => {
    const i = tabs.findIndex((t) => t.key === active)
    const by = e.key === 'ArrowLeft' ? 1 : e.key === 'ArrowRight' ? -1 : 0
    if (!by) return
    e.preventDefault()
    const next = tabs[(i + by + tabs.length) % tabs.length].key
    go(next)
    list.current?.querySelector<HTMLElement>(`#tab-${next}`)?.focus()
  }
  return (
    <div ref={top} className="min-w-0 scroll-mt-[calc(var(--header-h)+var(--stage-h))] lg:scroll-mt-24">
      <div className="sticky top-[calc(var(--header-h)+var(--stage-h))] z-10 -mx-5 border-b border-border bg-background px-3 lg:top-[var(--header-h)] lg:mx-0 lg:px-0 lg:pt-2 print:hidden">
        <div ref={list} role="tablist" aria-label={label} onKeyDown={keys} className="flex overflow-x-auto [scrollbar-width:none]">
          {tabs.map((t) => {
            const on = t.key === active
            return (
              <button
                key={t.key}
                id={`tab-${t.key}`}
                type="button"
                role="tab"
                aria-selected={on}
                aria-controls={`panel-${t.key}`}
                tabIndex={on ? 0 : -1}
                onClick={() => go(t.key)}
                className={cn('focus-ring relative min-h-12 shrink-0 px-3 text-sm font-semibold transition-colors sm:px-4 sm:text-base', on ? 'text-primary' : 'text-muted-foreground hover:text-foreground')}
              >
                {t.label}
                <span aria-hidden className={cn('absolute inset-x-3 bottom-0 h-0.5 rounded-full', on ? 'bg-primary' : 'bg-transparent')} />
              </button>
            )
          })}
        </div>
      </div>
      {tabs.map((t) => (
        <div key={t.key} id={`panel-${t.key}`} role="tabpanel" aria-labelledby={`tab-${t.key}`} hidden={t.key !== active} className="pt-5 print:block">
          <h2 className="sr-only print:not-sr-only print:mb-3 print:text-xl print:font-bold">{t.title}</h2>
          {t.panel}
        </div>
      ))}
    </div>
  )
}

/** The open tab, taken from the address when it names one. */
export function useTab(keys: string[], first: string): [string, (k: string) => void] {
  const [tab, setTab] = useState(first)
  const all = keys.join()
  const read = useCallback(() => {
    const h = decodeURIComponent(window.location.hash.slice(1))
    if (h && all.split(',').includes(h)) setTab(h)
  }, [all])
  useEffect(() => {
    // After hydration: the server always draws the first tab.
    const id = requestAnimationFrame(read)
    window.addEventListener('hashchange', read)
    return () => {
      cancelAnimationFrame(id)
      window.removeEventListener('hashchange', read)
    }
  }, [read])
  return [tab, setTab]
}
