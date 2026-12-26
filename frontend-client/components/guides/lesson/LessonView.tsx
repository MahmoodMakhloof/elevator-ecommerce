'use client'

import { useMemo } from 'react'
import type { GuideLesson } from '@/content/guides/lesson-types'
import type { GuideView } from '@/content/guides/views'
import { StageFrame, type Pin } from '../stage/StageFrame'
import { useStage } from '../stage/useStage'
import { Checks } from './Checks'
import { Faults } from './Faults'
import { LessonTabs, useTab, type LessonTab } from './LessonTabs'
import { Pieces } from './Pieces'
import { Quiz } from './Quiz'
import { StageCaption } from './StageCaption'
import { Works } from './Works'

/** Height of the model on a phone, where it stays above the lesson while it scrolls. */
export const STAGE_VARS = { '--stage-h': 'min(75vw, 38svh)' } as React.CSSProperties

/** One part, taught: the model stays in sight, the lesson moves beside it. */
export function LessonView({ lesson, view, checks, safety }: { lesson: GuideLesson; view: GuideView; checks: string[]; safety: string[] }) {
  const stage = useStage(lesson.model, view.v)
  const pins = useMemo<Pin[]>(() => lesson.model.items.map((it, i) => ({ key: it.key, label: it.nameAr, n: i + 1 })), [lesson])
  const tabs: LessonTab[] = [
    { key: 'work', label: 'كيف يعمل', title: `طريقة عمل ${lesson.nameAr}`, panel: <Works lesson={lesson} stage={stage} /> },
    { key: 'parts', label: 'الأجزاء', title: `أجزاء ${lesson.nameAr} ووظيفة كل جزء`, panel: <Pieces items={lesson.model.items} stage={stage} /> },
    { key: 'faults', label: 'الأعطال', title: `أعطال ${lesson.nameAr} وأسبابها`, panel: <Faults faults={lesson.faults} stage={stage} /> },
    { key: 'check', label: 'الفحص', title: `فحص ${lesson.nameAr} خطوة بخطوة`, panel: <Checks steps={checks} values={lesson.values} safety={safety} /> },
    { key: 'quiz', label: 'اختبر نفسك', title: `أسئلة تختبر فهمك: ${lesson.nameAr}`, panel: <Quiz questions={lesson.quiz} stage={stage} /> },
  ]
  const [tab, setTab] = useTab(tabs.map((t) => t.key), 'work')
  /** Each tab starts from a clean model; the pieces are easier to tell apart when they stand apart. */
  const change = (key: string) => {
    setTab(key)
    stage.reset()
    if (key === 'parts' && view.openSpots) stage.spread(true)
  }
  return (
    <div style={STAGE_VARS} className="lg:grid lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)] lg:items-start lg:gap-8">
      <div className="sticky top-[var(--header-h)] z-20 -mx-5 lg:top-24 lg:mx-0">
        <StageFrame
          stage={stage}
          view={view}
          pins={pins}
          className="h-[var(--stage-h)] border-b border-border lg:aspect-[4/3] lg:h-auto lg:rounded-xl lg:border"
          caption={<StageCaption stage={stage} />}
          onPlay={() => {
            if (tab !== 'work') setTab('work')
            stage.toggle()
          }}
        />
      </div>
      <LessonTabs tabs={tabs} active={tab} onChange={change} label={`درس ${lesson.nameAr}`} />
    </div>
  )
}
