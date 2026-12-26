'use client'

import { useMemo, useState } from 'react'
import Link from 'next/link'
import { ArrowLeft, Cpu, Search, X } from 'lucide-react'
import { textMatchesQuery } from '@/content/guides/hub'
import type { FinderEntry } from '../guide-data'

/** Reads like a card's display: a few letters and digits. */
const looksLikeCode = (q: string) => /^[A-Za-z0-9.\-\s]{1,8}$/.test(q) && /[A-Za-z0-9]/.test(q)

/** The guide's one search: a part, a complaint in everyday words, or a code. */
export function GuideFinder({ entries }: { entries: FinderEntry[] }) {
  const [q, setQ] = useState('')
  const term = q.trim()
  const hits = useMemo(() => (term.length > 1 ? entries.filter((e) => textMatchesQuery(e.search, term)).slice(0, 8) : []), [entries, term])
  const code = looksLikeCode(term)
  return (
    <div role="search" className="relative">
      <div className="flex items-center gap-2 rounded-xl border border-border-strong bg-card ps-4 pe-2 shadow-1 focus-within:border-primary">
        <Search className="size-5 shrink-0 text-muted-foreground" aria-hidden />
        <input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          aria-label="ابحث في دليل الصيانة"
          placeholder="اسم الجزء، أو وصف العطل، أو الكود"
          className="h-12 min-w-0 flex-1 bg-transparent text-base outline-none placeholder:text-muted-foreground"
        />
        {q && (
          <button type="button" onClick={() => setQ('')} aria-label="امسح البحث" className="focus-ring grid size-10 place-items-center rounded-lg text-muted-foreground hover:bg-surface">
            <X className="size-5" />
          </button>
        )}
      </div>
      {term.length > 0 && (code || term.length > 1) && (
        <ul className="mt-2 divide-y divide-divider overflow-hidden rounded-xl border border-border bg-card shadow-2" aria-live="polite">
          {code && (
            <li>
              <Link href={`/fault-codes?q=${encodeURIComponent(term)}`} className="focus-ring flex min-h-14 items-center gap-3 px-4 py-2 hover:bg-surface">
                <span className="grid size-11 shrink-0 place-items-center rounded-lg bg-accent text-primary">
                  <Cpu className="size-5" aria-hidden />
                </span>
                <span className="min-w-0 flex-1 font-bold">
                  ابحث عن <bdi>{term}</bdi> في أكواد الأعطال
                </span>
                <ArrowLeft className="size-5 shrink-0 text-muted-foreground" aria-hidden />
              </Link>
            </li>
          )}
          {hits.map((h) => (
            <li key={h.href}>
              <Link href={h.href} className="focus-ring flex min-h-14 items-center gap-3 px-4 py-2 hover:bg-surface">
                <span className="grid size-11 shrink-0 place-items-center overflow-hidden rounded-lg bg-photo">
                  {h.thumb ? <img src={h.thumb} alt="" width={44} height={33} loading="lazy" className="object-contain" /> : <Search className="size-5 text-muted-foreground" aria-hidden />}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block font-bold leading-6">{h.nameAr}</span>
                  <span className="line-clamp-1 text-sm text-muted-foreground">{h.lineAr}</span>
                </span>
              </Link>
            </li>
          ))}
          {!code && !hits.length && <li className="px-4 py-3 text-sm leading-7 text-muted-foreground">لا توجد نتيجة. جرّب اسم الجزء وحده، مثل: فرامل، أو كالون، أو انفرتر.</li>}
        </ul>
      )}
    </div>
  )
}
