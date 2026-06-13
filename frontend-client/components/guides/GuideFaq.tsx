import type { FaqItem } from '@/content/guides/types'

export function GuideFaq({ faq }: { faq: FaqItem[] }) {
  if (!faq.length) return null
  return (
    <section dir="rtl" className="mt-10">
      <h2 className="mb-4 text-xl font-bold">أسئلة شائعة</h2>
      <div className="space-y-3">
        {faq.map((f, i) => (
          <details key={i} className="rounded-lg border border-border bg-card p-4">
            <summary className="cursor-pointer font-semibold">{f.q}</summary>
            <p className="mt-2 leading-8 text-muted-foreground">{f.a}</p>
          </details>
        ))}
      </div>
    </section>
  )
}
