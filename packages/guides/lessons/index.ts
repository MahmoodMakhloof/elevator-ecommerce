// Every taught part, by the slug of its guide. Pure data.
import type { GuideLesson } from '../lesson-types'
import { MACHINE_LESSONS } from './machine'
import { PANEL_LESSONS } from './panel'
import { SHAFT_LESSONS } from './shaft'

export const GUIDE_LESSONS: Record<string, GuideLesson> = { ...MACHINE_LESSONS, ...PANEL_LESSONS, ...SHAFT_LESSONS }

export const lessonOf = (slug: string): GuideLesson | undefined => GUIDE_LESSONS[slug]

export { ELEVATOR_MODEL } from './elevator'
export { SAFETY_LESSON } from './safety'
