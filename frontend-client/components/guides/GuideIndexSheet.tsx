'use client'

import { useState } from 'react'
import Link from 'next/link'
import { ListTree } from 'lucide-react'
import { Dialog, DialogContent, DialogTitle, DialogTrigger } from '@/components/ui/dialog'
import { cn } from '@/lib/utils'
import type { IndexGroup } from './guide-data'

/** «الفهرس»: the whole guide in one list, from any of its pages, with the open page marked. */
export function GuideIndexSheet({ groups, current }: { groups: IndexGroup[]; current: string }) {
  const [open, setOpen] = useState(false)
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <button type="button" className="focus-ring inline-flex min-h-11 shrink-0 items-center gap-2 rounded-lg border border-border bg-card px-3 text-sm font-semibold hover:bg-surface">
          <ListTree className="size-5 text-primary" aria-hidden />
          الفهرس
        </button>
      </DialogTrigger>
      <DialogContent dir="rtl" aria-describedby={undefined} className="max-h-[85dvh] max-w-2xl grid-rows-[auto_minmax(0,1fr)] p-0 max-sm:bottom-0 max-sm:top-auto max-sm:translate-y-0 max-sm:rounded-b-none">
        <DialogTitle className="px-5 pt-5 text-lg font-bold">فهرس الدليل</DialogTitle>
        <nav aria-label="فهرس الدليل" className="overflow-y-auto overscroll-contain px-5 pb-6 sm:columns-2 sm:gap-8">
          {groups.map((g) => (
            <section key={g.key} className="mb-5 break-inside-avoid">
              <h3 className="text-sm font-bold text-muted-foreground">{g.titleAr}</h3>
              <ul className="mt-1">
                {g.items.map((it) => {
                  const here = it.href === current
                  return (
                    <li key={it.href}>
                      <Link href={it.href} aria-current={here ? 'page' : undefined} onClick={() => setOpen(false)} className={cn('focus-ring flex min-h-11 items-center rounded-lg px-3 font-semibold', here ? 'bg-accent text-primary' : 'hover:bg-surface')}>
                        {it.nameAr}
                      </Link>
                    </li>
                  )
                })}
              </ul>
            </section>
          ))}
        </nav>
      </DialogContent>
    </Dialog>
  )
}
