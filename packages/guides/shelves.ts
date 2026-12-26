// The store's shelves by the part of the lift they hold: a place of the lift, then its parts, each with the lesson that
// teaches it. The same division is in the database (migration 20261226120000_catalogue_by_part): the addresses here are
// the categories' addresses (slug). Pure data, no React/DOM.
import type { PlaceKey } from './places'

export type StoreShelf = { slug: string; nameAr: string; /** The lesson that teaches the part. */ guide?: string }
export type StorePlace = { slug: string; nameAr: string; nameEn: string; /** Its close-up in the guide. */ place?: PlaceKey; shelves: StoreShelf[] }

const shelf = (slug: string, nameAr: string, guide?: string): StoreShelf => ({ slug, nameAr, ...(guide ? { guide } : {}) })

export const STORE_PLACES: StorePlace[] = [
  {
    slug: 'machines-and-traction', nameAr: 'غرفة الماكينة', nameEn: 'Machine Room', place: 'machine-room',
    shelves: [
      shelf('geared-machines', 'ماكينات جير', 'الجير-بوكس'),
      shelf('gearless-machines', 'ماكينات جيرلس', 'محرك-المصعد'),
      shelf('sheaves-and-pulleys', 'طارات وبكر', 'الجير-بوكس'),
      shelf('steel-wire-ropes', 'حبال صلب', 'حبال-المصعد'),
      shelf('rope-attachments', 'شدادات وكلبسات الحبال', 'حبال-المصعد'),
      shelf('governors-and-safety-gear', 'منظم السرعة والباراشوت', 'منظم-السرعة'),
      shelf('oils-and-lubricants', 'زيوت وملحقات الماكينة'),
    ],
  },
  {
    slug: 'control-systems', nameAr: 'لوحة التحكم', nameEn: 'Control Panel', place: 'panel',
    shelves: [
      shelf('control-panels', 'لوحات كنترول', 'دوائر-الجهد'),
      shelf('control-cards', 'كروت تحكم', 'كارتة-التشغيل'),
      shelf('inverters-and-drives', 'انفرترات', 'الانفرتر'),
      shelf('contactors', 'كونتاكتورات', 'الكونتاكتور'),
      shelf('circuit-breakers', 'قواطع تيار', 'قاطع-التيار'),
      shelf('overload-relays', 'أوفرلود حراري', 'الأوفرلود'),
      shelf('relays', 'ريليهات', 'الريلاي'),
      shelf('phase-protection', 'حماية الفازات', 'الفاز-سيكونز'),
      shelf('transformers-and-bridges', 'محولات وبريدج', 'البريدج'),
      shelf('emergency-rescue-devices', 'أجهزة الطوارئ والإنقاذ'),
      shelf('batteries-and-chargers', 'بطاريات وشواحن'),
    ],
  },
  {
    slug: 'doors', nameAr: 'الأبواب', nameEn: 'Doors', place: 'landing',
    shelves: [
      shelf('semi-automatic-doors', 'أبواب نصف أوتوماتيك', 'أبواب-المصعد'),
      shelf('automatic-doors', 'أبواب أوتوماتيك', 'أبواب-المصعد'),
      shelf('folding-doors', 'أبواب فولدنج', 'أبواب-المصعد'),
      shelf('door-locks', 'كوالين الأبواب', 'أقفال-الأبواب'),
      shelf('door-cams', 'كامات الأبواب', 'الكامة'),
      shelf('door-closers', 'طلمبات الأبواب', 'أبواب-المصعد'),
      shelf('photocells-and-light-curtains', 'فوتوسيل وستائر ضوئية', 'أبواب-المصعد'),
      shelf('door-parts', 'قطع غيار الأبواب', 'أبواب-المصعد'),
    ],
  },
  {
    slug: 'cabins-and-fixtures', nameAr: 'الكابينة والطلبات', nameEn: 'Cabin & Calls', place: 'car',
    shelves: [
      shelf('car-operating-panels', 'بوتونيرات الكابينة', 'لوحة-الطلبات'),
      shelf('hall-call-stations', 'طلبات الأدوار', 'لوحة-الطلبات'),
      shelf('push-buttons-and-indicators', 'أزرار ومبينات', 'لوحة-الطلبات'),
      shelf('access-control', 'التحكم بالدخول'),
      shelf('cabin-accessories', 'ملحقات الكابينة'),
    ],
  },
  {
    slug: 'rails-and-frame', nameAr: 'البئر والحفرة', nameEn: 'Shaft & Pit', place: 'shaft',
    shelves: [
      shelf('guide-rails', 'الدلائل', 'دلائل-المصعد'),
      shelf('rail-brackets-and-fishplates', 'كوابيل وسبورتينات الدلائل', 'دلائل-المصعد'),
      shelf('guide-shoes-and-liners', 'كراسي الحركة وحشواتها', 'دلائل-المصعد'),
      shelf('counterweight-parts', 'أثقال الموازنة', 'ثقل-الموازنة'),
      shelf('limit-switches', 'نهايات المشوار', 'حساسات-المصعد'),
      shelf('magnetic-switches', 'مفاتيح مغناطيسية', 'حساسات-المصعد'),
      shelf('buffers-and-pit', 'صدادات الحفرة', 'حفرة-المصعد'),
    ],
  },
  {
    slug: 'cables-and-wiring', nameAr: 'الكابلات والتركيب', nameEn: 'Cables & Installation',
    shelves: [
      shelf('travelling-cables', 'كابلات مرنة'),
      shelf('wires-and-rolls', 'أسلاك ولفات'),
      shelf('terminals-and-trunking', 'روزتات وترنكات'),
      shelf('bolts-beams-and-fixings', 'مسامير وكمرات'),
    ],
  },
  {
    slug: 'complete-lifts', nameAr: 'مصاعد كاملة', nameEn: 'Complete Lifts',
    shelves: [shelf('home-lifts', 'مصاعد منزلية'), shelf('hydraulic-units', 'المصعد الهيدروليك', 'المصعد-الهيدروليك')],
  },
]

/** Where each place of the guide is sold. */
export const PLACE_SHELF: Record<PlaceKey, string> = {
  'machine-room': 'machines-and-traction',
  panel: 'control-systems',
  shaft: 'rails-and-frame',
  car: 'cabins-and-fixtures',
  landing: 'doors',
  pit: 'buffers-and-pit',
}

/** The lesson that teaches what is on a shelf; for a place, none: it has many. */
const GUIDE_OF = new Map(STORE_PLACES.flatMap((p) => p.shelves.flatMap((s) => (s.guide ? [[s.slug, s.guide] as const] : []))))
export const guideOfShelf = (slug: string): string | undefined => GUIDE_OF.get(slug)

/** The place a shelf belongs to, or the place itself. */
export const storePlaceOf = (slug: string): StorePlace | undefined => STORE_PLACES.find((p) => p.slug === slug || p.shelves.some((s) => s.slug === slug))
