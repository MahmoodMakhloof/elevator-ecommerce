// What to buy for a fault, once it is proven: every fault of the lessons, every ending of the complaint trees and every
// guide names its parts by these keys. A part the store sells has its shelf (category address) and, on a mixed shelf,
// the words its name carries; one it does not list is asked for by name, and the traders answer. Pure data, no React/DOM.

export type Want = {
  /** What a technician asks a shop for. */
  nameAr: string
  shelf?: string
  /** Every word must be in the product's name. */
  words?: string
}

const want = (nameAr: string, shelf?: string, words?: string): Want => ({ nameAr, ...(shelf ? { shelf } : {}), ...(words ? { words } : {}) })

export const WANTS = {
  // machine room
  machine: want('ماكينة مصعد', 'geared-machines'),
  gearless: want('ماكينة جيرلس', 'gearless-machines'),
  brakeLining: want('تيل فرامل'),
  brakeCoil: want('ملف فرامل'),
  brakeSwitch: want('سويتش مراقبة الفرامل'),
  bearing: want('رولمان بلي للماكينة'),
  seal: want('سيل عمود الماكينة'),
  motorFan: want('مروحة تبريد المحرك'),
  encoder: want('إنكودر'),
  gearOil: want('زيت جير', 'oils-and-lubricants', 'زيت تروس'),
  machinePad: want('كاوتش ماكينة', 'oils-and-lubricants', 'كاوتش'),
  tractionSheave: want('طارة جر', 'sheaves-and-pulleys', 'طارة جر'),
  ropes: want('حبال صلب', 'steel-wire-ropes', 'حبل صلب'),
  ropeTension: want('شداد حبال', 'rope-attachments', 'شداد'),
  ropeClip: want('كلبس حبال', 'rope-attachments', 'كلبس'),
  governor: want('منظم سرعة', 'governors-and-safety-gear', 'منظم'),
  governorRope: want('حبل باراشوت', 'steel-wire-ropes', 'براشوت'),
  safetySwitch: want('سويتش باراشوت', 'governors-and-safety-gear', 'سويتش'),
  // panel
  panel: want('لوحة كنترول', 'control-panels'),
  card: want('كارت تحكم', 'control-cards'),
  inverter: want('انفرتر', 'inverters-and-drives'),
  brakeResistor: want('مقاومة فرملة للانفرتر'),
  coolingFan: want('مروحة تبريد اللوحة', 'cabin-accessories', 'تبريد'),
  contactor: want('كونتاكتور', 'contactors'),
  coilFilter: want('فلتر RC لملف الكونتاكتور'),
  relay: want('ريلاي', 'relays', 'ريلاي'),
  relayBase: want('قاعدة ريلاي', 'relays', 'قاعدة'),
  breaker: want('قاطع تيار', 'circuit-breakers'),
  overload: want('أوفرلود', 'overload-relays'),
  phaseRelay: want('ريلاي سقوط فاز', 'phase-protection', 'سقوط'),
  phaseFixer: want('مصحح فازات', 'phase-protection', 'مصحح'),
  transformer: want('ترانس كنترول', 'transformers-and-bridges', 'ترانس'),
  bridge: want('بريدج', 'transformers-and-bridges', 'بريدج'),
  fuse: want('فيوز'),
  terminal: want('روزتة', 'terminals-and-trunking', 'روزتة'),
  wire: want('سلك توصيل', 'wires-and-rolls', 'لفة سلك'),
  travellingCable: want('كابل مرن', 'travelling-cables', 'كابل مرن'),
  rescue: want('كنترول طوارئ', 'emergency-rescue-devices'),
  battery: want('بطارية 12 فولت', 'batteries-and-chargers', 'بطارية'),
  // doors
  lock: want('كالون باب', 'door-locks', 'كالون'),
  cam: want('كامة باب', 'door-cams', 'كامة'),
  closer: want('طلمبة باب', 'door-closers'),
  curtain: want('ستارة ضوئية', 'photocells-and-light-curtains', 'ستارة'),
  doorShoes: want('شوز باب أوتوماتيك', 'door-parts', 'شوز'),
  doorCard: want('كارتة باب', 'door-parts', 'كارتة باب'),
  doorContact: want('كونتاكت باب', 'door-parts', 'كونتاكت'),
  doorRoller: want('بكر باب أوتوماتيك'),
  doorBelt: want('سير باب أوتوماتيك'),
  doorMotor: want('محرك باب أوتوماتيك'),
  // cabin and calls
  cop: want('بوتونيرة كابينة', 'car-operating-panels', 'بوتونيرة'),
  hallCall: want('طلب دور', 'hall-call-stations'),
  button: want('زر طلب', 'push-buttons-and-indicators', 'زرار'),
  indicator: want('مبين أدوار', 'push-buttons-and-indicators', 'مبين'),
  loadDevice: want('جهاز وزن حمولة', 'cabin-accessories', 'وزن'),
  // shaft and pit
  rail: want('دليل', 'guide-rails'),
  // Two different pieces: the plate behind a joint of two rails, and the clip that holds a rail's foot on its bracket.
  fishplate: want('فلانشة دليل', 'rail-brackets-and-fishplates', 'فلانشة'),
  railClip: want('سبورتينة دليل', 'rail-brackets-and-fishplates', 'سبورتينة'),
  shoes: want('كرسي حركة', 'guide-shoes-and-liners', 'كرسي كابينة'),
  liners: want('حشو كراسي', 'guide-shoes-and-liners', 'حشو'),
  lubricator: want('مزيتة سكة', 'oils-and-lubricants', 'مزيتة'),
  weights: want('زهر تقل', 'counterweight-parts'),
  limit: want('نهاية مشوار', 'limit-switches'),
  magnet: want('مغناطيس دور', 'magnetic-switches', 'بولة'),
  magneticSwitch: want('مفتاح مغناطيس', 'magnetic-switches', 'مفتاح'),
  spring: want('سوستة بئر', 'buffers-and-pit', 'سوستة'),
  buffer: want('بفر هيدروليك', 'buffers-and-pit', 'بفر'),
  pitStop: want('ستوب بئر', 'buffers-and-pit', 'ستوب'),
  // hydraulic
  hydraulicOil: want('زيت هيدروليك', 'oils-and-lubricants', 'زيت هيدروليك'),
  hydraulicSeal: want('سيل بستم هيدروليك'),
  hydraulicFilter: want('فلتر مضخة هيدروليك'),
  valveCoil: want('ملف صمام هيدروليك'),
  hydraulicPump: want('مضخة هيدروليك', 'hydraulic-units', 'مضخة'),
} satisfies Record<string, Want>

export type WantKey = keyof typeof WANTS

/** The parts of each guide's subject: under the whole guide, and for a code that names no part of its own. */
export const GUIDE_BUY: Record<string, WantKey[]> = {
  'فرامل-المصعد': ['brakeLining', 'brakeCoil', 'bridge'],
  'محرك-المصعد': ['gearless', 'machine', 'encoder'],
  'الجير-بوكس': ['machine', 'gearOil', 'tractionSheave'],
  'حبال-المصعد': ['ropes', 'ropeTension', 'ropeClip'],
  'منظم-السرعة': ['governor', 'governorRope'],
  'باراشوت-المصعد': ['governor', 'safetySwitch', 'governorRope'],
  'المصعد-الهيدروليك': ['hydraulicPump', 'hydraulicOil', 'hydraulicSeal'],
  'كارتة-التشغيل': ['card', 'transformer'],
  'الانفرتر': ['inverter', 'encoder', 'brakeResistor'],
  'الكونتاكتور': ['contactor'],
  'الريلاي': ['relay', 'relayBase'],
  'قاطع-التيار': ['breaker'],
  'الأوفرلود': ['overload'],
  'الفاز-سيكونز': ['phaseRelay', 'phaseFixer'],
  'المحول': ['transformer', 'fuse'],
  'البريدج': ['bridge'],
  'دوائر-الجهد': ['panel', 'transformer', 'terminal'],
  'حساسات-المصعد': ['magneticSwitch', 'magnet', 'limit'],
  'دلائل-المصعد': ['shoes', 'liners', 'fishplate'],
  'ثقل-الموازنة': ['weights', 'liners'],
  'لوحة-الطلبات': ['button', 'cop', 'hallCall'],
  'الكامة': ['cam', 'bridge'],
  'أبواب-المصعد': ['doorShoes', 'curtain', 'closer'],
  'أقفال-الأبواب': ['lock', 'cam'],
  'حفرة-المصعد': ['spring', 'buffer', 'pitStop'],
  'دائرة-الأمان': ['lock', 'doorContact', 'limit'],
  'المصعد-لا-يتحرك': ['lock', 'contactor', 'card'],
  'أبواب-المصعد-لا-تغلق': ['closer', 'curtain', 'lock'],
  'المصعد-يقف-بين-الأدوار': ['magneticSwitch', 'lock', 'rescue'],
  'المصعد-يصدر-صوت-عالي': ['liners', 'contactor', 'gearOil'],
  'المصعد-يهتز': ['liners', 'shoes', 'ropeTension'],
}

export const guideBuy = (slug: string): WantKey[] => GUIDE_BUY[slug] ?? []

/** How a list of parts is asked for in one request: `shelf` or `shelf~words`, in order. */
export const wantParam = (w: Want): string | null => (w.shelf ? (w.words ? `${w.shelf}~${w.words}` : w.shelf) : null)

/** Every part these lists name, once. */
export const uniqueWants = (lists: readonly (readonly WantKey[] | undefined)[]): WantKey[] => [...new Set(lists.flatMap((l) => l ?? []))]

/** One part of a fault code: a shelf its card names, or a part by key. */
export type CodeWant = { key: string; param: string | null; /** Null for a shelf: the store has its name. */ nameAr: string | null }

/** What to buy for a code: the shelves its card names, then the parts its guides name on other shelves. Four at most. */
export function codeBuy(shelves: string[], guides: string[], most = 4): CodeWant[] {
  const out: CodeWant[] = shelves.map((slug) => ({ key: slug, param: slug, nameAr: null }))
  const seen = new Set(shelves)
  for (const key of uniqueWants(guides.slice(0, 2).map((g) => GUIDE_BUY[g]))) {
    const w: Want = WANTS[key]
    if (w.shelf && seen.has(w.shelf)) continue
    if (w.shelf) seen.add(w.shelf)
    out.push({ key, param: wantParam(w), nameAr: w.nameAr })
  }
  return out.slice(0, most)
}
