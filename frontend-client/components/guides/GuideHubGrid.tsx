import Link from 'next/link'
import { Activity, Zap, Cog, GraduationCap, ArrowLeft } from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import type { MaintenanceGuide, GuideCategory } from '@/content/guides/types'
import { toArabicDigits } from '@/lib/utils'

const GROUPS: { cat: GuideCategory; title: string; desc: string; icon: LucideIcon }[] = [
  { cat: 'symptom', title: 'حسب العَرَض', desc: 'ابدأ من اللي بيشتكي منه المصعد', icon: Activity },
  { cat: 'electrical', title: 'الأعطال الكهربائية', desc: 'الكارتة، الكونتاكتور، الانفرتر، المحرك، الحساسات…', icon: Zap },
  { cat: 'mechanical', title: 'الأعطال الميكانيكية', desc: 'الفرامل، الجير بوكس، الباراشوت، الأبواب…', icon: Cog },
  { cat: 'foundational', title: 'أساسيات ومرجع', desc: 'دوائر الجهد، إرشادات الاستخدام، واشتراطات الصيانة', icon: GraduationCap },
]

export function GuideHubGrid({ guides }: { guides: MaintenanceGuide[] }) {
  return (
    <div dir="rtl" className="space-y-14">
      {GROUPS.map((g) => {
        const list = guides.filter((x) => x.category === g.cat)
        if (!list.length) return null
        const Icon = g.icon
        return (
          <section key={g.cat} id={g.cat} className="scroll-mt-24">
            <div className="mb-5 flex items-start gap-3">
              <span className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-electric/10 text-electric">
                <Icon className="size-6" />
              </span>
              <div>
                <h2 className="flex items-center gap-2 text-xl font-bold md:text-2xl">
                  {g.title}
                  <span className="rounded-full bg-muted px-2 py-0.5 text-xs font-semibold text-muted-foreground">
                    {toArabicDigits(list.length)}
                  </span>
                </h2>
                <p className="text-sm text-muted-foreground">{g.desc}</p>
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {list.map((guide) => (
                <Link
                  key={guide.slug}
                  href={`/guides/${encodeURIComponent(guide.slug)}`}
                  className="group relative flex flex-col rounded-xl border border-border bg-card p-5 shadow-sm transition-all duration-200 hover:-translate-y-0.5 hover:border-electric/50 hover:shadow-electric"
                >
                  <h3 className="font-bold leading-7 transition-colors group-hover:text-electric">
                    {guide.titleAr}
                  </h3>
                  <p className="mt-1.5 line-clamp-2 flex-1 text-sm leading-6 text-muted-foreground">
                    {guide.metaDescriptionAr}
                  </p>
                  <span className="mt-3 inline-flex items-center gap-1 text-sm font-semibold text-electric">
                    اقرأ الدليل
                    <ArrowLeft className="size-4 transition-transform duration-200 group-hover:-translate-x-1" />
                  </span>
                </Link>
              ))}
            </div>
          </section>
        )
      })}
    </div>
  )
}
