import Link from 'next/link'
import {
  AlertTriangle,
  CheckCircle2,
  Cpu,
  ListOrdered,
  Lock,
  Phone,
  Search,
  Send,
  Wrench,
} from 'lucide-react'
import type { MaintenanceGuide } from '@/content/guides/types'
import { GUIDE_TOPIC_LABELS_AR } from '@/content/guides/types'
import { GUIDE_ENTRAPMENT_SLUG, guideAudience, guideTopic, splitGuideTitle } from '@/content/guides/hub'
import { quickOf } from '@/content/guides/quick'
import { GuideCodes, TechPath } from './GuideTech'
import { offerRequestHref } from '@/lib/services/offer-request'

const AUDIENCE_AR = { owner: 'للمالك', technician: 'للفني', both: 'للمالك والفني' } as const
const LEVEL_AR = { easy: 'مناسب لأي حد', medium: 'يحتاج خبرة', expert: 'فني معتمد' } as const

/** `/market?from=fault&…`: the existing title + note prefill of the quote request (lib/fault-codes/request.ts). */
function partRequestHref(term: string, guideName: string) {
  const q = new URLSearchParams({
    from: 'fault',
    title: term.slice(0, 200),
    note: `من دليل الصيانة: ${guideName}`.slice(0, 500),
  })
  return `/market?${q.toString()}`
}

/**
 * «الدليل السريع» (the app twin: mobile GuideQuick): what a person reads first.
 * Stop now → symptoms → likely causes (simplest to check first, not a frequency claim) →
 * check yourself (observation only) → certified technician only → common parts → fault codes.
 */
export function GuideQuick({ guide }: { guide: MaintenanceGuide }) {
  const quick = quickOf(guide.slug)
  if (!quick) return null
  const [name] = splitGuideTitle(guide.titleAr)
  const audience = guideAudience(guide)
  const list = guide.relatedPartKeywords?.length ? guide.relatedPartKeywords : guide.keywords
  const arabic = list.filter((k) => /[؀-ۿ]/.test(k))
  const terms = guide.relatedPartCategories.length
    ? Array.from(new Set(arabic.length ? arabic : list)).slice(0, 3)
    : []
  const referenceOnly =
    guide.category === 'foundational' && !quick.causes.length && audience === 'technician'

  return (
    <section id="for-owner" aria-labelledby="quick-title" className="scroll-mt-28 space-y-4">
      {guide.slug !== GUIDE_ENTRAPMENT_SLUG && (
        <Link
          href={`/guides/${encodeURIComponent(GUIDE_ENTRAPMENT_SLUG)}`}
          className="flex items-center gap-3 rounded-xl border border-warning/30 bg-warning-soft px-4 py-3 text-sm font-semibold"
        >
          <Phone className="size-5 shrink-0 text-warning" />
          محتجز الآن؟ اقرأ هذا أولاً
        </Link>
      )}

      <div>
        <h2 id="quick-title" className="text-xl font-bold">
          الدليل السريع
        </h2>
        <p className="mt-2 leading-8">{quick.oneLineAr}</p>
        <p className="mt-3 flex flex-wrap gap-2 text-xs">
          {[
            GUIDE_TOPIC_LABELS_AR[guideTopic(guide)],
            AUDIENCE_AR[audience],
            LEVEL_AR[quick.level],
          ].map((l) => (
            <span key={l} className="rounded-md border border-border bg-card px-3 py-1 font-medium">
              {l}
            </span>
          ))}
        </p>
      </div>

      {quick.stopNow && quick.stopNow.length > 0 && (
        <div className="rounded-2xl border border-destructive/30 bg-destructive-soft p-5">
          <h3 className="mb-2 flex items-center gap-2 font-bold text-destructive">
            <AlertTriangle className="size-5" />
            توقف فوراً واتصل
          </h3>
          {quick.stopNow.map((s) => (
            <p key={s} className="text-sm leading-8">
              {s}
            </p>
          ))}
        </div>
      )}

      {guide.symptoms.length > 0 && (
        <div className="rounded-2xl border border-border bg-card p-5">
          <h3 className="mb-3 flex items-center gap-2 font-bold">
            <Search className="size-5 text-primary" />
            ما الذي قد تلاحظه؟
          </h3>
          <ul className="list-disc space-y-1 ps-5 text-sm leading-7 text-muted-foreground">
            {guide.symptoms.map((s) => (
              <li key={s}>{s}</li>
            ))}
          </ul>
        </div>
      )}

      {quick.causes.length > 0 && (
        <div className="rounded-2xl border border-border bg-card p-5">
          <h3 className="mb-1 flex items-center gap-2 font-bold">
            <ListOrdered className="size-5 text-primary" />
            الأسباب المحتملة
          </h3>
          <p className="mb-3 text-xs text-muted-foreground">
            مرتبة من الأبسط فحصاً، وليست بترتيب الأكثر حدوثاً.
          </p>
          <ol className="list-decimal space-y-1.5 ps-5 text-sm leading-7">
            {quick.causes.map((c) => (
              <li key={c}>{c}</li>
            ))}
          </ol>
        </div>
      )}

      <TechPath slug={guide.slug} />
      <GuideCodes slug={guide.slug} />

      {referenceOnly ? (
        <p className="text-sm text-muted-foreground">
          صفحة مرجعية للفني. لا يلزمك أي إجراء كمالك.
        </p>
      ) : (
        <div className="rounded-2xl border border-primary/20 bg-accent/40 p-5">
          <h3 className="mb-1 flex items-center gap-2 font-bold">
            <CheckCircle2 className="size-5 text-primary" />
            افحص بنفسك
          </h3>
          <p className="mb-3 text-xs text-muted-foreground">
            ملاحظة وإجراءات آمنة فقط. لا تفتح لوحة ولا تدخل غرفة الماكينة أو البئر.
          </p>
          <ul className="list-disc space-y-1.5 ps-5 text-sm leading-7">
            {quick.ownerChecks.map((c) => (
              <li key={c}>{c}</li>
            ))}
          </ul>
        </div>
      )}

      <div className="rounded-2xl border-2 border-destructive/40 bg-card p-5">
        <h3 className="mb-1 flex items-center gap-2 font-bold text-destructive">
          <Lock className="size-5" />
          فني معتمد فقط
        </h3>
        <p className="mb-3 text-xs text-muted-foreground">لا تحاول تنفيذ هذه الخطوات بنفسك.</p>
        <ul className="list-disc space-y-1.5 ps-5 text-sm leading-7">
          {quick.techOnly.map((c) => (
            <li key={c}>{c}</li>
          ))}
        </ul>
        <Link
          href={offerRequestHref('repair', { title: name })}
          className="mt-4 inline-flex items-center gap-2 rounded-lg border border-primary px-4 py-3 text-sm font-semibold text-primary hover:bg-accent"
        >
          <Wrench className="size-4" />
          اطلب فنياً يعاين
        </Link>
      </div>

      {terms.length > 0 && (
        <div className="rounded-2xl border border-border bg-card p-5">
          <h3 className="mb-1 font-bold">قطع غيار شائعة</h3>
          <p className="mb-3 text-xs text-muted-foreground">
            اطلب سعر القطعة من التجار. يحدد الفني المواصفة بعد المعاينة.
          </p>
          <div className="flex flex-wrap gap-2">
            {terms.map((t) => (
              <Link
                key={t}
                href={partRequestHref(t, name)}
                className="inline-flex items-center gap-2 rounded-lg border border-border px-4 py-2 text-sm font-medium text-primary hover:bg-accent"
              >
                <Send className="size-4" />
                اطلب سعر {t}
              </Link>
            ))}
          </div>
        </div>
      )}

      {quick.faultCodes && (
        <Link
          href="/fault-codes"
          className="flex items-center gap-3 rounded-xl bg-accent px-4 py-3 text-sm font-semibold"
        >
          <Cpu className="size-5 shrink-0 text-primary" />
          ظهر كود على الشاشة؟ ابحث عنه
        </Link>
      )}
    </section>
  )
}
