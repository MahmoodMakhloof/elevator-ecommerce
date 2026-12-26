'use client'

import { createContext, useContext } from 'react'
import { WANTS, type WantKey } from '@/content/guides/buy'
import { askForPart } from '../href'
import { PartsRow } from './PartsRow'
import type { FoundParts, PartEntry } from './types'

const Parts = createContext<{ found: FoundParts; guide: string }>({ found: {}, guide: '' })

/** What the store has of every part this guide names, read once with the page. */
export function PartsProvider({ found, guide, children }: { found: FoundParts; guide: string; children: React.ReactNode }) {
  return <Parts.Provider value={{ found, guide }}>{children}</Parts.Provider>
}

/** The parts to buy once a fault is proven, under the fault itself. Nothing where nothing is bought. */
export function BuyParts({ wants, title = 'القطع المناسبة', note, className }: { wants?: WantKey[]; title?: string; note?: string; className?: string }) {
  const { found, guide } = useContext(Parts)
  if (!wants?.length) return null
  const entries: PartEntry[] = wants.map((key) => ({ key, nameAr: WANTS[key].nameAr, found: found[key], askHref: askForPart(WANTS[key].nameAr, guide) }))
  return (
    <section aria-label={title} className={className}>
      <h4 className="font-bold leading-6">{title}</h4>
      <p className="mb-2 text-sm leading-6 text-muted-foreground">{note ?? 'بعد أن تتأكد من العطل. طابق الموديل والبيانات المكتوبة على القديمة.'}</p>
      <PartsRow entries={entries} />
    </section>
  )
}
