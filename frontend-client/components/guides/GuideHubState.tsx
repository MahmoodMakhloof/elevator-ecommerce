'use client'

import { createContext, useContext, useState, type ReactNode } from 'react'
import type { GuideCategory, GuideTopic, GuideZone } from '@/content/guides/types'

type HubState = {
  query: string
  setQuery: (q: string) => void
  category: GuideCategory | 'all'
  setCategory: (c: GuideCategory | 'all') => void
  zone: GuideZone | 'all'
  setZone: (z: GuideZone | 'all') => void
  topic: GuideTopic | 'all'
  setTopic: (t: GuideTopic | 'all') => void
  audience: 'all' | 'owner' | 'technician'
  setAudience: (a: 'all' | 'owner' | 'technician') => void
  reset: () => void
}

const Ctx = createContext<HubState | null>(null)

/** Shares search + filters between the hero (search, hoistway map) and the library. */
export function GuideHubProvider({ children }: { children: ReactNode }) {
  const [query, setQuery] = useState('')
  const [category, setCategory] = useState<GuideCategory | 'all'>('all')
  const [zone, setZone] = useState<GuideZone | 'all'>('all')
  const [topic, setTopic] = useState<GuideTopic | 'all'>('all')
  const [audience, setAudience] = useState<'all' | 'owner' | 'technician'>('all')
  const reset = () => {
    setTopic('all')
    setAudience('all')
    setQuery('')
    setCategory('all')
    setZone('all')
  }
  return (
    <Ctx.Provider
      value={{
        query,
        setQuery,
        category,
        setCategory,
        zone,
        setZone,
        topic,
        setTopic,
        audience,
        setAudience,
        reset,
      }}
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
