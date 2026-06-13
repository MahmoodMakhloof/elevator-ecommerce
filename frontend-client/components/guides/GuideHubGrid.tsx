import Link from 'next/link'
import type { MaintenanceGuide, GuideCategory } from '@/content/guides/types'

const GROUP_TITLES: Partial<Record<GuideCategory, string>> = {
  electrical: 'الأعطال الكهربائية',
  mechanical: 'الأعطال الميكانيكية',
  foundational: 'أساسيات',
  symptom: 'حسب العَرَض',
}

export function GuideHubGrid({ guides }: { guides: MaintenanceGuide[] }) {
  const order: GuideCategory[] = ['symptom', 'electrical', 'mechanical', 'foundational']
  return (
    <div dir="rtl" className="space-y-10">
      {order.map((cat) => {
        const list = guides.filter((g) => g.category === cat)
        if (!list.length) return null
        return (
          <section key={cat}>
            <h2 className="mb-4 text-xl font-bold">{GROUP_TITLES[cat]}</h2>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {list.map((g) => (
                <Link key={g.slug} href={`/دليل-صيانة-المصاعد/${encodeURIComponent(g.slug)}`}
                  className="rounded-xl border border-border bg-card p-4 transition hover:border-primary">
                  <div className="font-bold">{g.titleAr}</div>
                  <p className="mt-1 line-clamp-2 text-sm text-muted-foreground">{g.metaDescriptionAr}</p>
                </Link>
              ))}
            </div>
          </section>
        )
      })}
    </div>
  )
}
