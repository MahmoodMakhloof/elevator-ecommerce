import type { FaqItem } from '@/content/guides/types'

export function GuideFaq({ faq }: { faq: FaqItem[] }) {
  if (!faq.length) return null
  return (
    <section dir="rtl" className="mt-10 first:mt-0">
      <h2 className="mb-4 text-h2">أسئلة شائعة</h2>
      <div className="space-y-3">
        {faq.map((f, i) => (
          <details key={i} className="rounded-md border border-border bg-card">
            <summary className="cursor-pointer px-4 py-4 text-body font-semibold">{f.q}</summary>
            <p className="px-4 pb-4 text-body leading-8 text-muted-foreground">{f.a}</p>
          </details>
        ))}
      </div>
    </section>
  )
}
