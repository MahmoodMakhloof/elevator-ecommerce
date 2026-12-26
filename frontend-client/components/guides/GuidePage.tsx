import Link from 'next/link'
import { ArrowLeft, ArrowRight, ArrowUpRight, ChevronDown, ChevronLeft, Send, TriangleAlert, Wrench } from 'lucide-react'
import { WANTS, guideBuy, uniqueWants } from '@/content/guides/buy'
import { GUIDE_ENTRAPMENT_SLUG, TRAPPED_NOW, ownerAdvice } from '@/content/guides/hub'
import { ELEVATOR_MODEL } from '@/content/guides/lessons/elevator'
import { SAFETY_LESSON, lessonOf } from '@/content/guides/lessons'
import { neighbours, placeOf } from '@/content/guides/places'
import { SAFETY_GUIDE_SLUG, VISIT_GUIDE_SLUG, techPath } from '@/content/guides/tech'
import { SYMPTOM_TREES, type SymptomTree as Tree } from '@/content/guides/trees'
import { STEP_TITLES_AR, type GuideStep, type MaintenanceGuide } from '@/content/guides/types'
import { GUIDE_VIEWS } from '@/content/guides/views'
import { fetchParts } from '@/lib/guides/parts'
import { offerRequestHref } from '@/lib/services/offer-request'
import { GuideCodes } from './GuideCodes'
import { GuideIndexSheet } from './GuideIndexSheet'
import { GuideJsonLd } from './GuideJsonLd'
import { guideHref, guideIndex, partCard, shortName } from './guide-data'
import { askForPart } from './href'
import { LessonView } from './lesson/LessonView'
import { SafetyLesson } from './lift/SafetyLesson'
import { SymptomTree } from './lift/SymptomTree'
import { VisitOnLift } from './lift/VisitOnLift'
import { BuyParts, PartsProvider } from './parts/BuyParts'

const LIFT = GUIDE_VIEWS[ELEVATOR_MODEL.key]

/** Everything after the lesson folds, so the page ends soon; the words are in it for search engines all the same. */
function Fold({ id, title, note, open, children }: { id?: string; title: string; note?: string; open?: boolean; children: React.ReactNode }) {
  return (
    <details id={id} open={open} className="group scroll-mt-28 border-b border-divider last:border-b-0">
      <summary className="focus-ring flex min-h-14 cursor-pointer list-none items-center gap-3 rounded-md px-4 py-3 hover:bg-surface [&::-webkit-details-marker]:hidden">
        <h2 className="min-w-0 flex-1 font-bold leading-6">
          {title}
          {note && <span className="ms-2 text-sm font-normal text-muted-foreground">{note}</span>}
        </h2>
        <ChevronDown className="size-5 shrink-0 text-muted-foreground transition-transform group-open:rotate-180" aria-hidden />
      </summary>
      <div className="px-4 pb-5">{children}</div>
    </details>
  )
}

function Steps({ steps }: { steps: GuideStep[] }) {
  return (
    <div className="max-w-3xl space-y-6">
      {steps.map((s) => (
        <section key={s.key} id={`step-${s.key}`} className="scroll-mt-28">
          <h3 className="font-bold">{s.titleAr ?? STEP_TITLES_AR[s.key]}</h3>
          {s.body?.map((p) => (
            <p key={p} className="mt-2 leading-8">
              {p}
            </p>
          ))}
          {s.list?.intro && <p className="mt-2 leading-8">{s.list.intro}</p>}
          {s.list && (
            <ul className={`mt-2 space-y-1 ps-6 leading-8 ${s.list.ordered ? 'list-decimal' : 'list-disc'}`}>
              {s.list.items.map((it) => (
                <li key={it}>{it}</li>
              ))}
            </ul>
          )}
        </section>
      ))}
    </div>
  )
}

/** The tree written out: every question with how to answer it, then every cause it can lead to. */
function TreeText({ tree }: { tree: Tree }) {
  return (
    <div className="max-w-3xl">
      <ol className="list-decimal space-y-3 ps-6 leading-7">
        {tree.steps.map((s) => (
          <li key={s.id}>
            <strong className="font-bold">{s.askAr}</strong> {s.howAr} <span className="text-muted-foreground">{s.whyAr}</span>
          </li>
        ))}
      </ol>
      <h3 className="mt-6 font-bold">الأسباب التي تصل إليها</h3>
      <ul className="mt-2 list-disc space-y-2 ps-6 leading-7">
        {tree.ends.map((e) => (
          <li key={e.id}>
            {e.slug ? (
              <Link href={`${guideHref(e.slug)}#faults`} className="font-bold text-primary underline underline-offset-4">
                {e.titleAr}
              </Link>
            ) : (
              <strong className="font-bold">{e.titleAr}</strong>
            )}
            : {e.textAr}
          </li>
        ))}
      </ul>
    </div>
  )
}

function Neighbour({ slug, dir }: { slug: string; dir: 'prev' | 'next' }) {
  const c = partCard(slug)
  if (!c) return <span />
  const Icon = dir === 'prev' ? ArrowRight : ArrowLeft
  return (
    <Link href={guideHref(slug)} rel={dir} className={`focus-ring group flex min-w-0 items-center gap-3 rounded-xl border border-border bg-card p-2 hover:border-primary ${dir === 'next' ? 'flex-row-reverse text-end' : ''}`}>
      <img src={c.thumb} alt="" width={72} height={54} loading="lazy" className="h-14 w-18 shrink-0 rounded-lg bg-photo object-contain max-sm:hidden" />
      <span className="min-w-0 flex-1 px-1">
        <span className="flex items-center gap-1 text-sm text-muted-foreground" style={dir === 'next' ? { flexDirection: 'row-reverse' } : undefined}>
          <Icon className="size-4" aria-hidden />
          {dir === 'prev' ? 'السابق' : 'التالي'}
        </span>
        <span className="block truncate font-bold group-hover:text-primary">{c.nameAr}</span>
      </span>
    </Link>
  )
}

/** Before any question about the lift: a rider may be reading this from inside it. */
function TrappedNow() {
  return (
    <section aria-labelledby="trapped-now" className="mb-5 rounded-xl border border-destructive/30 bg-destructive-soft px-4 py-3">
      <h2 id="trapped-now" className="flex items-center gap-2 font-bold text-destructive">
        <TriangleAlert className="size-5 shrink-0" aria-hidden />
        {TRAPPED_NOW.titleAr}
      </h2>
      <ol className="mt-1 list-decimal space-y-1 ps-6 leading-7">
        {TRAPPED_NOW.stepsAr.map((s) => (
          <li key={s}>{s}</li>
        ))}
      </ol>
    </section>
  )
}

/** One guide: what it teaches first and in full, everything else folded under it. */
export async function GuidePage({ guide }: { guide: MaintenanceGuide }) {
  const { slug } = guide
  const lesson = lessonOf(slug)
  const tree = SYMPTOM_TREES[slug]
  const place = placeOf(slug)
  const name = shortName(slug)
  const { prev, next } = neighbours(slug)
  const owner = ownerAdvice(guide)
  const forOwner = !lesson && !tree && slug !== SAFETY_GUIDE_SLUG && slug !== VISIT_GUIDE_SLUG
  const buy = guideBuy(slug)
  const part = buy.length ? WANTS[buy[0]].nameAr : undefined
  const faults = lesson?.faults ?? (slug === SAFETY_GUIDE_SLUG ? SAFETY_LESSON.faults : [])
  const found = await fetchParts(uniqueWants([buy, ...faults.map((f) => f.buy), ...(tree?.ends ?? []).map((e) => e.buy)]))
  const siblings = place?.parts.filter((x) => x.slug !== slug) ?? []
  const names = Object.fromEntries((tree?.ends ?? []).filter((e) => e.slug).map((e) => [e.slug!, shortName(e.slug!)]))

  // A complaint is searched by whoever rides or owns the lift: there, what they can do comes first and open.
  const ownerFold = !forOwner && owner.length > 0 && (
    <Fold title="لست فنيًا؟ ماذا تفعل" id="for-owner" open={!!tree}>
          <ul className="max-w-3xl list-disc space-y-2 ps-6 leading-7">
            {owner.map((o) => (
              <li key={o}>{o}</li>
            ))}
          </ul>
          <p className="mt-3 max-w-3xl leading-7">
            <strong className="font-bold text-destructive">أوقف المصعد وأبلغ: </strong>
            {guide.stopConditions.join(' ')}
          </p>
        </Fold>
  )

  return (
    <PartsProvider found={found} guide={name}>
    <div dir="rtl" className="container mx-auto max-w-6xl px-5 pb-16 lg:px-8">
      <GuideJsonLd guide={guide} image={lesson?.model.key ?? (forOwner ? undefined : ELEVATOR_MODEL.key)} />
      <header className="py-4 lg:py-6">
        <div className="flex items-center justify-between gap-3">
          <nav aria-label="مسار التنقل" className="flex min-w-0 flex-wrap items-center gap-1 text-sm text-muted-foreground">
            <Link href="/guides" className="focus-ring rounded py-2 font-semibold text-primary hover:underline">
              دليل الصيانة
            </Link>
            {place && (
              <>
                <ChevronLeft className="size-4 shrink-0" aria-hidden />
                <Link href={`/guides#${place.key}`} className="focus-ring rounded py-2 hover:text-primary hover:underline">
                  {place.nameAr}
                </Link>
              </>
            )}
          </nav>
          <GuideIndexSheet groups={guideIndex()} current={guideHref(slug)} />
        </div>
        <h1 className="mt-2 text-2xl font-extrabold leading-9 sm:text-3xl sm:leading-[1.4]">{guide.titleAr}</h1>
        {forOwner && <p className="mt-2 max-w-3xl leading-7 text-muted-foreground">{guide.summaryAr[0]}</p>}
      </header>

      {slug === GUIDE_ENTRAPMENT_SLUG && <TrappedNow />}
      {lesson && <LessonView lesson={lesson} view={GUIDE_VIEWS[lesson.model.key] ?? { v: '', spots: {} }} checks={techPath(slug)} safety={guide.safetyWarnings} />}
      {tree && <SymptomTree tree={tree} view={LIFT} names={names} />}
      {slug === SAFETY_GUIDE_SLUG && <SafetyLesson view={LIFT} checks={techPath(slug)} safety={guide.safetyWarnings} />}
      {slug === VISIT_GUIDE_SLUG && <VisitOnLift view={LIFT} />}
      {forOwner && (
        <div className="max-w-3xl">
          <Steps steps={guide.steps} />
          <p className="mt-6 flex items-start gap-3 rounded-xl bg-destructive-soft px-4 py-3 leading-7">
            <TriangleAlert className="mt-1 size-5 shrink-0 text-destructive" aria-hidden />
            <span>
              <strong className="font-bold">أوقف المصعد وأبلغ: </strong>
              {guide.stopConditions.join(' ')}
            </span>
          </p>
        </div>
      )}

      <div className="mt-8 space-y-5 print:hidden">
        <BuyParts wants={buy} title={lesson ? `${lesson.nameAr} في المتجر` : 'قطع مرتبطة بالعطل'} note="من تجار مونترا. طابق الموديل والبيانات المكتوبة على القديمة." className="rounded-xl border border-border bg-card p-4" />
        <div className="flex flex-col gap-3 sm:flex-row">
          {part && (
            <Link href={askForPart(part, name)} className="focus-ring inline-flex min-h-12 flex-1 items-center justify-center gap-2 rounded-lg border border-border bg-card px-4 font-bold hover:border-primary">
              <Send className="size-5 text-primary rtl:-scale-x-100" aria-hidden />
              اطلب سعر {part}
            </Link>
          )}
          <Link href={offerRequestHref('repair', { title: name })} className="focus-ring inline-flex min-h-12 flex-1 items-center justify-center gap-2 rounded-lg border border-border bg-card px-4 font-bold hover:border-primary">
            <Wrench className="size-5 text-primary" aria-hidden />
            اطلب فنيًا يعاين
          </Link>
        </div>

        {siblings.length > 0 && (
          <nav aria-label={`أجزاء ${place!.nameAr}`}>
            <h2 className="text-sm font-bold text-muted-foreground">أجزاء {place!.nameAr}</h2>
            <ul className="mt-2 flex flex-wrap gap-2">
              {siblings.map((x) => (
                <li key={x.slug}>
                  <Link href={guideHref(x.slug)} className="focus-ring inline-flex min-h-11 items-center rounded-full border border-border bg-card px-4 text-sm font-semibold hover:border-primary hover:text-primary">
                    {shortName(x.slug)}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
        )}

        <div className="rounded-xl border border-border bg-card">
          {tree && ownerFold}
          <GuideCodes slug={slug} fold={Fold} />
          {tree && (
            <Fold title="كل الأسئلة والأسباب" note={`${tree.steps.length} أسئلة`}>
              <TreeText tree={tree} />
            </Fold>
          )}
          <Fold title="أسئلة شائعة" open={!lesson && !tree}>
            <dl className="max-w-3xl space-y-5">
              {guide.faq.map((f) => (
                <div key={f.q}>
                  <dt className="font-bold leading-7">{f.q}</dt>
                  <dd className="mt-1 leading-7">{f.a}</dd>
                </div>
              ))}
            </dl>
          </Fold>
          {!forOwner && (
            <Fold title="شرح مفصل">
              <p className="mb-5 max-w-3xl leading-8">{guide.summaryAr.join(' ')}</p>
              <Steps steps={guide.steps} />
              <h3 className="mt-6 font-bold">معلومة تستحق التصحيح</h3>
              <p className="mt-2 max-w-3xl leading-8">{guide.correctionAr}</p>
            </Fold>
          )}
          {!tree && ownerFold}
          <Fold title="المراجع" id="guide-sources">
            <ul className="max-w-3xl space-y-3">
              {guide.sources.map((s) => (
                <li key={s.url}>
                  <a href={s.url} target="_blank" rel="noopener noreferrer" className="focus-ring inline-flex items-center gap-1 rounded font-semibold text-primary hover:underline">
                    {s.title}
                    <ArrowUpRight className="size-4 shrink-0" aria-hidden />
                    <span className="sr-only">يفتح في نافذة جديدة</span>
                  </a>
                  <p className="text-sm leading-6 text-muted-foreground">{s.scope}</p>
                </li>
              ))}
            </ul>
            <p className="mt-4 max-w-3xl text-sm leading-6 text-muted-foreground">
              مرجع تعليمي عام، وتعليمات مصنع جهازك مقدمة عليه. آخر تحديث{' '}
              <time dateTime={guide.updatedAt}>{new Date(`${guide.updatedAt}T00:00:00Z`).toLocaleDateString('ar-EG-u-nu-latn', { year: 'numeric', month: 'long', day: 'numeric', timeZone: 'UTC' })}</time>.
            </p>
          </Fold>
        </div>


        {(prev || next) && (
          <nav aria-label="التنقل بين الأجزاء" className="grid grid-cols-2 gap-3">
            {prev ? <Neighbour slug={prev} dir="prev" /> : <span />}
            {next ? <Neighbour slug={next} dir="next" /> : <span />}
          </nav>
        )}
      </div>
    </div>
    </PartsProvider>
  )
}
