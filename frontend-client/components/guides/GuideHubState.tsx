'use client'

import { createContext, useContext, useState, type ReactNode } from 'react'
import type { GuideCategory, GuideZone } from '@/content/guides/types'

type HubState = {
  query: string
  setQuery: (q: string) => void
  category: GuideCategory | 'all'
  setCategory: (c: GuideCategory | 'all') => void
  zone: GuideZone | 'all'
  setZone: (z: GuideZone | 'all') => void
  reset: () => void
}

const Ctx = createContext<HubState | null>(null)

/** Shares search + filters between the hero (search, hoistway map) and the library. */
export function GuideHubProvider({ children }: { children: ReactNode }) {
  const [query, setQuery] = useState('')
  const [category, setCategory] = useState<GuideCategory | 'all'>('all')
  const [zone, setZone] = useState<GuideZone | 'all'>('all')
  const reset = () => {
    setQuery('')
    setCategory('all')
    setZone('all')
  }
  return (
    <Ctx.Provider
      value={{ query, setQuery, category, setCategory, zone, setZone, reset }}
    >
      {children}
    </Ctx.Provider>
  )
}

export function useGuideHub() {
  const ctx = useContext(Ctx)
  if (!ctx) throw new Error('useGuideHub must be used inside GuideHubProvider')
  return ctx
}

export function scrollToLibrary() {
  document
    .getElementById('guide-library')
    ?.scrollIntoView({ behavior: 'smooth', block: 'start' })
}
