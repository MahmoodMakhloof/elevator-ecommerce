/**
 * Arabic -> English vocabulary for elevator spare parts. The source catalogue is
 * Arabic-only but `Item.name` is a non-null English column, so this supplies the
 * domain vocabulary once instead of translating per family.
 * Unmatched tokens fall through unchanged — a name is never silently dropped.
 */
export const GLOSSARY: Record<string, string> = {
  // core components
  'سلك': 'Wire', 'أسلاك': 'Wires', 'لفة': 'Roll', 'كابل': 'Cable',
  'ماكينة': 'Traction Machine', 'ماكينات': 'Traction Machines', 'موتور': 'Motor',
  'كونتاكتور': 'Contactor', 'كونتاكتورات': 'Contactors', 'مرحل': 'Relay',
  'دليل': 'Guide Rail', 'أدلة': 'Guide Rails', 'فلنشة': 'Fishplate',
  'باب': 'Door', 'أبواب': 'Doors', 'قفل': 'Lock', 'أقفال': 'Locks',
  'كابينة': 'Cabin', 'كبينة': 'Cabin', 'حبل': 'Rope', 'حبال': 'Ropes',
  'لوحة': 'Control Panel', 'لوحات': 'Control Panels', 'كارت': 'Board',
  'زر': 'Push Button', 'أزرار': 'Push Buttons', 'مفتاح': 'Switch',
  'حساس': 'Sensor', 'حساسات': 'Sensors', 'بطارية': 'Battery',
  'انفرتر': 'Inverter', 'محول': 'Transformer', 'قاطع': 'Circuit Breaker',
  'مسامير': 'Bolts', 'مسمار': 'Bolt', 'وزن': 'Counterweight',
  'طلمبة': 'Pump', 'زيت': 'Oil', 'فرامل': 'Brake', 'فرملة': 'Brake',
  'شاسيه': 'Sling', 'عربية': 'Car Frame', 'بكرة': 'Sheave', 'بكر': 'Sheaves',
  'حاكم': 'Governor', 'مصعد': 'Elevator', 'مصاعد': 'Elevators',
  'اسانسير': 'Elevator', 'أسانسير': 'Elevator',
  'طوارئ': 'Emergency', 'إنارة': 'Lighting', 'انارة': 'Lighting',
  'شاشة': 'Display', 'عداد': 'Counter', 'جرس': 'Bell', 'انتركم': 'Intercom',
  'مروحة': 'Fan', 'سكينة': 'Isolator', 'ترابيزة': 'Bracket',
  // qualifiers
  'كهربائي': 'Electric', 'كهربائية': 'Electric', 'أوتوماتيك': 'Automatic',
  'يدوي': 'Manual', 'مزدوج': 'Double', 'مفرد': 'Single',
  'علوي': 'Upper', 'سفلي': 'Lower', 'خارجي': 'External', 'داخلي': 'Internal',
  'ثقيل': 'Heavy Duty', 'صيني': 'Chinese', 'إيطالي': 'Italian', 'ايطالي': 'Italian',
  'تركي': 'Turkish', 'مصري': 'Egyptian', 'ألماني': 'German', 'الماني': 'German',
  'كامل': 'Complete', 'طقم': 'Set', 'قطعة': 'Piece',
  // units (kept so names read naturally)
  'مم': 'mm', 'ملم': 'mm', 'سم': 'cm', 'متر': 'm',
  'كجم': 'kg', 'كيلو': 'kg', 'حصان': 'HP', 'أمبير': 'A', 'امبير': 'A',
  'فولت': 'V', 'وات': 'W', 'مقاس': 'Size',
}

const isLatinOrNumeric = (token: string): boolean => /^[A-Za-z0-9./-]+$/.test(token)

export const translateTerm = (arabic: string): string | null =>
  GLOSSARY[arabic.trim()] ?? null

/** Translates token-by-token, preserving latin/numeric tokens and unknown Arabic. */
export const translateName = (nameAr: string): string =>
  nameAr
    .split(/\s+/)
    .filter((t) => t.length > 0)
    .map((token) => (isLatinOrNumeric(token) ? token : translateTerm(token) ?? token))
    .join(' ')
    .replace(/\s+/g, ' ')
    .trim()
