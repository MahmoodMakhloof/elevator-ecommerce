'use client'

import { useMemo } from 'react'
import { SAFETY_LESSON } from '@/content/guides/lessons/safety'
import type { GuideView } from '@/content/guides/views'
import { Checks } from '../lesson/Checks'
import { Faults } from '../lesson/Faults'
import { LessonTabs, useTab, type LessonTab } from '../lesson/LessonTabs'
import { STAGE_VARS } from '../lesson/LessonView'
import { Pieces } from '../lesson/Pieces'
import { Quiz } from '../lesson/Quiz'
import { StageCaption } from '../lesson/StageCaption'
import { Works } from '../lesson/Works'
import { StageFrame, type Pin } from '../stage/StageFrame'
import { useStage } from '../stage/useStage'
import { ChainDrill } from './ChainDrill'
import { LIFT_ASPECT } from './aspect'

/** دائرة الأمان on the whole lift: how it works, every point in its place, and the drill. */
export function SafetyLesson({ view, checks, safety }: { view: GuideView; checks: string[]; safety: string[] }) {
  const lesson = SAFETY_LESSON
  const stage = useStage(lesson.model, view.v, { focus: true })
  const pins = useMemo<Pin[]>(() => lesson.model.items.map((it, i) => ({ key: it.key, label: it.nameAr, n: i + 1 })), [lesson])
  const tabs: LessonTab[] = [
    { key: 'work', label: 'كيف تعمل', title: 'طريقة عمل دائرة الأمان', panel: <Works lesson={lesson} stage={stage} /> },
    { key: 'parts', label: 'النقاط', title: 'نقاط دائرة الأمان وترتيبها', panel: <><p className="mb-3 text-sm leading-6 text-muted-foreground">ترتيب شائع من غرفة الماكينة إلى الكوالين. الترتيب الفعلي من مخطط المصعد.</p><Pieces items={lesson.model.items} stage={stage} /></> },
    { key: 'drill', label: 'تدريب', title: 'تدريب: أين انقطعت دائرة الأمان؟', panel: <ChainDrill stage={stage} /> },
    { key: 'faults', label: 'الأعطال', title: 'أعطال دائرة الأمان وأسبابها', panel: <Faults faults={lesson.faults} stage={stage} /> },
    { key: 'check', label: 'الفحص', title: 'فحص دائرة الأمان خطوة بخطوة', panel: <Checks steps={checks} safety={safety} /> },
    { key: 'quiz', label: 'اختبر نفسك', title: 'أسئلة تختبر فهمك: دائرة الأمان', panel: <Quiz questions={lesson.quiz} stage={stage} /> },
  ]
  const [tab, setTab] = useTab(tabs.map((t) => t.key), 'work')
  const change = (key: string) => {
    setTab(key)
    stage.reset()
  }
  return (
    <div style={STAGE_VARS} className="lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:items-start lg:gap-8">
      <div className="sticky top-[var(--header-h)] z-20 -mx-5 lg:top-24 lg:mx-0">
        <StageFrame
          stage={stage}
          view={view}
          pins={tab === 'parts' ? pins : []}
          aspect={LIFT_ASPECT}
          className="h-[var(--stage-h)] border-b border-border lg:h-[min(72vh,680px)] lg:rounded-xl lg:border"
          caption={<StageCaption stage={stage} />}
          onPlay={() => {
            if (tab !== 'work') setTab('work')
            stage.toggle()
          }}
        />
      </div>
      <LessonTabs tabs={tabs} active={tab} onChange={change} label="درس دائرة الأمان" />
    </div>
  )
}
