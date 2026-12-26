import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { ELEVATOR_MODEL, GUIDE_LESSONS } from '@/content/guides/lessons'
import { GUIDE_VIEWS } from '@/content/guides/views'
import { LIFT_ASPECT } from '@/components/guides/lift/aspect'
import { StageOnly } from '@/components/guides/stage/StageOnly'

const MODELS = Object.fromEntries([ELEVATOR_MODEL, ...Object.values(GUIDE_LESSONS).map((l) => l.model)].map((m) => [m.key, m]))

// The lessons are the pages to find: this one is only their model on its own.
export const metadata: Metadata = { title: 'مجسم من دليل الصيانة', robots: { index: false, follow: false } }
export const dynamicParams = false

export const generateStaticParams = () => [...Object.keys(MODELS).map((key) => ({ key }))]

export default async function ModelPage({ params }: { params: Promise<{ key: string }> }) {
  const model = MODELS[(await params).key]
  const view = model && GUIDE_VIEWS[model.key]
  if (!view) notFound()
  const lift = model === ELEVATOR_MODEL
  return (
    <>
      <style>{'html,body{overflow:hidden;overscroll-behavior:none}'}</style>
      <StageOnly model={model} view={view} lift={lift} aspect={lift ? LIFT_ASPECT : 4 / 3} />
    </>
  )
}
