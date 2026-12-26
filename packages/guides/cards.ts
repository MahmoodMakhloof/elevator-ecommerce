// The picture each guide is shared with (tools/guide-models/cards.py makes them). Its name is the part's model, or a
// plain word for the guides taught on the whole lift. Pure data.
import { ALL_GUIDES } from './index'
import { lessonOf } from './lessons'

const NAMES: Record<string, string> = {
  'المصعد-لا-يتحرك': 'not-moving',
  'أبواب-المصعد-لا-تغلق': 'door-wont-close',
  'المصعد-يقف-بين-الأدوار': 'stuck-between-floors',
  'المصعد-يصدر-صوت-عالي': 'loud-noise',
  'المصعد-يهتز': 'vibration',
  'دائرة-الأمان': 'safety-chain',
  'فحوص-زيارة-الصيانة': 'maintenance-visit',
  'إرشادات-استخدام-المصعد': 'safe-use',
  'اشتراطات-الصيانة': 'owner-maintenance',
}
/** A close-up that says more than the whole lift. */
const PICTURES: Record<string, string> = { 'door-wont-close': 'elevator-landing', 'not-moving': 'elevator-machine-room', 'safe-use': 'elevator-car' }

export const HUB_CARD = 'guides'
export const cardOf = (slug: string): string => lessonOf(slug)?.model.key ?? NAMES[slug] ?? HUB_CARD

export const shareCards = (): { key: string; title: string; picture: string }[] => [
  { key: HUB_CARD, title: 'كيف يعمل كل جزء، ولماذا يتعطل', picture: 'elevator' },
  ...ALL_GUIDES.map((g) => {
    const key = cardOf(g.slug)
    return { key, title: g.titleAr, picture: lessonOf(g.slug)?.model.key ?? PICTURES[key] ?? 'elevator' }
  }),
]
