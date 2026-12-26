// How a part is taught: the idea first, then the part at work on its 3D model, then what goes wrong and why, then a
// few «what if» questions. Pure data, no React/DOM. The shapes themselves are built by tools/guide-models, and every
// piece, movement and moment named here is checked against them (lessons.test.ts).

import type { WantKey } from './buy'

/** What the 3D does when a line is opened: lights a piece up, or runs a stretch of a movement. */
export type Show = { piece?: string; clip?: string; from?: number; to?: number }

export type ModelItem = {
  /** The piece in the model: `lining` also stands for lining_l and lining_r. */
  key: string
  nameAr: string
  /** What it is called on site, when that differs. */
  tradeAr?: string
  nameEn: string
  roleAr: string
  checkAr?: string
}

export type ModelStep = { t: number; titleAr: string; textAr: string }

export type GuideModel = {
  key: string
  /** What the picture shows, for whoever cannot see it and for image search. */
  altAr: string
  items: ModelItem[]
  /** The part at work: captions along the clip. */
  motion?: { clip: string; seconds: number; labelAr: string; steps: ModelStep[]; noteAr?: string }
}

/** One thing that goes wrong, told as a chain: what you see → why → how to be sure → what to do. */
export type LessonFault = { seeAr: string; whyAr: string; proveAr: string; fixAr: string; show?: Show; /** The parts to buy once it is proven (buy.ts). None: nothing to buy, it is set or cleaned. */ buy?: WantKey[] }

export type LessonQuestion = { askAr: string; options: string[]; /** Its place among the options. */ answer: number; whyAr: string; show?: Show }

/** A number worth knowing by its reason, always with the standard or maker it comes from. */
export type LessonValue = { nameAr: string; valueAr: string; whyAr: string; source: ValueSource }

export const VALUE_SOURCES = {
  en81: { title: 'EN 81-20: قواعد أمان إنشاء وتركيب المصاعد', url: 'https://nobelcert.com/DataFiles/FreeUpload/EN%2081-20-2014.pdf' },
  drako: { title: 'Pfeifer Drako: كتالوج حبال المصاعد وحدود الاستبدال', url: 'https://www.spanset.com/uploads/cms-files/it/pfeifer-drako-elevator-products-brochure-en.pdf' },
  iph: { title: 'IPH: تركيب وصيانة حبال المصاعد', url: 'https://www.iphglobal.com/uploads/downloads/929460001694625576.pdf' },
} as const
export type ValueSource = keyof typeof VALUE_SOURCES

export type GuideLesson = {
  /** The short name used in lists and beside the 3D: «الفرامل». */
  nameAr: string
  /** Why the part exists and how it does its job, in a sentence or two. */
  ideaAr: string
  /** Something everyday that works the same way. */
  likeAr: string
  model: GuideModel
  faults: LessonFault[]
  values?: LessonValue[]
  quiz: LessonQuestion[]
}

/* Short constructors keep the lessons readable as text. */
export const piece = (key: string, nameAr: string, nameEn: string, roleAr: string, checkAr?: string, tradeAr?: string): ModelItem => ({ key, nameAr, nameEn, roleAr, ...(checkAr ? { checkAr } : {}), ...(tradeAr ? { tradeAr } : {}) })
export const fault = (seeAr: string, whyAr: string, proveAr: string, fixAr: string, show?: Show, buy?: WantKey[]): LessonFault => ({ seeAr, whyAr, proveAr, fixAr, ...(show ? { show } : {}), ...(buy?.length ? { buy } : {}) })
export const ask = (askAr: string, options: string[], answer: number, whyAr: string, show?: Show): LessonQuestion => ({ askAr, options, answer, whyAr, ...(show ? { show } : {}) })
export const step = (t: number, titleAr: string, textAr: string): ModelStep => ({ t, titleAr, textAr })
