import Link from 'next/link'
import { ChevronDown, Cpu, Wrench } from 'lucide-react'
import { techPath } from '@/content/guides/tech'
import { fetchCodesByGuide } from '@/lib/fault-codes/api'
import { boardLabel } from '@/lib/fault-codes/reader'
import { faultPath } from '@/lib/fault-codes/seo'

/** «ترتيب الفحص للفني»: the short ordered path of the guide (packages/guides/tech.ts; the app twin: core TechParts). */
export function TechPath({ slug }: { slug: string }) {
  const path = techPath(slug)
  if (!path.length) return null
  return (
    <section id="tech-path" aria-labelledby="tech-path-title" className="scroll-mt-28 rounded-2xl border border-border bg-card p-5">
      <h3 id="tech-path-title" className="mb-1 flex items-center gap-2 font-bold">
        <Wrench className="size-5 text-primary" />
        ترتيب الفحص للفني
      </h3>
      <p className="mb-3 text-xs text-muted-foreground">
        من الأسهل إلى الأصعب. اعزل الكهرباء قبل الفك، ولا تعمل كوبري على أي نقطة أمان.
      </p>
      <ol className="list-decimal space-y-2 ps-5 text-sm leading-7">
        {path.map((s) => (
          <li key={s}>{s}</li>
        ))}
      </ol>
    </section>
  )
}

/** The fault codes that lead to this guide, card by card (reviewed library). Nothing when there are none. */
export async function GuideCodes({ slug }: { slug: string }) {
  const boards = await fetchCodesByGuide(slug)
  if (!boards.length) return null
  return (
    <section id="guide-codes" aria-labelledby="guide-codes-title" className="scroll-mt-28 rounded-2xl border border-border bg-card p-5">
      <h3 id="guide-codes-title" className="mb-1 flex items-center gap-2 font-bold">
        <Cpu className="size-5 text-primary" />
        أكواد تقودك إلى هذا الدليل
      </h3>
      <p className="mb-3 text-xs text-muted-foreground">اختر كارتك، ثم الكود الظاهر أمامك.</p>
      <div className="divide-y divide-divider rounded-lg border border-border">
        {boards.map((b, i) => (
          <details key={`${b.brand.slug}/${b.model.slug}`} open={i === 0} className="group">
            <summary className="focus-ring flex min-h-12 cursor-pointer list-none items-center justify-between gap-3 px-4 py-2 text-sm font-bold hover:bg-surface [&::-webkit-details-marker]:hidden">
              <span className="flex flex-wrap items-baseline gap-x-2">
                <bdi>{boardLabel(b, 'ar')}</bdi>
                <span className="font-normal text-muted-foreground">{b.codes.length} كود</span>
              </span>
              <ChevronDown className="size-4 shrink-0 text-muted-foreground group-open:rotate-180" />
            </summary>
            <ul className="px-2 pb-2">
              {b.codes.map((c) => (
                <li key={c.codeSlug}>
                  <Link
                    href={faultPath(b.brand.slug, b.model.slug, c.codeSlug)}
                    className="focus-ring flex min-h-11 items-center gap-3 rounded-md px-2 py-2 text-sm hover:bg-accent"
                  >
                    <bdi className="min-w-12 font-bold tabular-nums text-primary">{c.code}</bdi>
                    <span className="leading-6">{c.meaningAr}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </details>
        ))}
      </div>
      <Link href="/fault-codes" className="mt-3 inline-flex min-h-11 items-center text-sm font-semibold text-primary hover:underline">
        كل أكواد الأعطال
      </Link>
    </section>
  )
}
