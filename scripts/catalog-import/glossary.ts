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

  // --- Terms harvested from the real crawled corpus (frequency-ranked). ---
  // Components and assemblies
  'كالون': 'Door Lock', 'طارة': 'Sheave', 'كامة': 'Cam', 'بوتونيرة': 'Push Button Panel',
  'كرسي': 'Bracket', 'جير': 'Gearbox', 'جيرلس': 'Gearless',
  'كنترول': 'Control', 'جهاز': 'Unit', 'مناول': 'Selector', 'سنتر': 'Centre',
  'ليفت': 'Lift', 'دور': 'Floor', 'ركاب': 'Passenger', 'حمولة': 'Capacity',
  'سرعة': 'Speed', 'سرعتان': 'Two Speed', 'سرعتين': 'Two Speed', 'تيار': 'Current',
  // Materials and finishes
  'ستانليس': 'Stainless', 'ستيل': 'Steel', 'صلب': 'Steel', 'ايبوكسي': 'Epoxy',
  'فورجيه': 'Wrought Iron', 'ديكوري': 'Decorative', 'بيج': 'Beige',
  'أرضية': 'Floor', 'ارضية': 'Floor', 'مرن': 'Flexible', 'نمطي': 'Standard',
  // Orientation and qualifiers
  'يمين': 'Right', 'شمال': 'Left', 'واحدة': 'Single', 'نصف': 'Half',
  'شكل': 'Type', 'بدون': 'Without', 'المنشأ': 'Origin',
  'أتوماتيك': 'Automatic', 'اتوماتيك': 'Automatic',
  'ياباني': 'Japanese', 'ايطالى': 'Italian',

  // --- Second harvest pass over the full 4087-product corpus. ---
  'للمصاعد': 'for Elevators', 'مع': 'with', 'و': 'and',
  'فولدنج': 'Folding', 'الضلف': 'Door Panels', 'ضلفة': 'Door Panel',
  'زهر': 'Cast Iron', 'صاج': 'Sheet Metal', 'لون': 'Colour',
  'مستورد': 'Imported', 'استانلس': 'Stainless', 'كابينه': 'Cabin',
  'ريلاي': 'Relay', 'فاز': 'Phase', 'ثلاثي': 'Three Phase',
  'مغناطيس': 'Magnet', 'شداد': 'Tensioner', 'حشو': 'Filler',
  'منظم': 'Regulator', 'تقل': 'Ballast', 'كيلووات': 'kW',
  'خدمة': 'Service', 'طلب': 'Order', 'الهندسية': 'Engineering',
  // origin adjectives (spelling variants the site uses interchangeably)
  'أسباني': 'Spanish', 'اسباني': 'Spanish', 'كوري': 'Korean',
  'فييتنامي': 'Vietnamese', 'صينى': 'Chinese', 'مصرى': 'Egyptian',
  'تركى': 'Turkish', 'خارجى': 'External',
}

/**
 * Manufacturer names, matched against the WHOLE brand string before tokenisation.
 * Brands are proper nouns: letter-by-letter transliteration mangles them
 * ("سيكور" -> "Sykwr" rather than "Sicor"), and the crawled corpus contains only
 * 22 distinct brands, so they are enumerated rather than guessed.
 */
export const BRANDS: Record<string, string> = {
  'الجمل لمهمات المصاعد': 'El Gamal Elevator Supplies',
  'المصرية الأوروبية': 'Egyptian European',
  'الغانم للمصاعد': 'El Ghanem Elevators',
  'سيجما لأنظمة المصاعد': 'Sigma Elevator Systems',
  'الهندسية لتصنيع قطع غيار المصاعد': 'El Handasia Elevator Spare Parts',
  'الصفا الهندسية لماكينات اللحام': 'El Safa Engineering Welding Machines',
  'مصاعد مصر - Egylifts': 'Egylifts',
  'توب للمصاعد': 'Top Elevators',
  'هورس باور': 'Horse Power',
}

/** Brand words that also appear inside product names, so they need token entries too. */
export const BRAND_TOKENS: Record<string, string> = {
  'شنايدر': 'Schneider', 'سيكور': 'Sicor', 'ميتسوبيشي': 'Mitsubishi',
  'مونتناري': 'Montanari', 'ألبرتو': 'Alberto', 'البرتو': 'Alberto', 'ساسي': 'Sassi',
  'سيلكم': 'Selcom', 'أوتاك': 'OTAK', 'اوتاك': 'OTAK', 'كاس': 'KAS',
  'فيرميتور': 'Fermator', 'هاس': 'HAS', 'تيمكو': 'Temeco', 'لايف': 'Life',
  'الدار': 'Al Dar', 'المتحدة': 'Almotaheda', 'حسين': 'Hussein',
  'سانش': 'Sanch', 'فوجي': 'Fuji', 'شينت': 'Chint',
}

const isLatinOrNumeric = (token: string): boolean => /^[A-Za-z0-9./-]+$/.test(token)

export const translateTerm = (arabic: string): string | null => {
  const key = arabic.trim()
  return GLOSSARY[key] ?? BRAND_TOKENS[key] ?? null
}

/**
 * Whole-string brand lookup, tried before tokenised translation. Brand names are
 * multi-word proper nouns ("الجمل لمهمات المصاعد"), so translating them token by
 * token produces nonsense.
 */
export const translateBrand = (arabic: string): string | null =>
  BRANDS[arabic.trim()] ?? null

/**
 * Approximate letter-by-letter Arabic -> Latin transliteration, used only as a last
 * resort when a token has no glossary entry. It exists so English-facing fields
 * (`nameEn`, `descriptionEn`) never leak raw Arabic script — the transliteration does
 * not need to be linguistically perfect, only Latin-script and readable.
 */
export const AR_TO_LATIN: Record<string, string> = {
  'ا': 'a', 'أ': 'a', 'إ': 'i', 'آ': 'aa', 'ب': 'b', 'ت': 't', 'ث': 'th',
  'ج': 'j', 'ح': 'h', 'خ': 'kh', 'د': 'd', 'ذ': 'dh', 'ر': 'r', 'ز': 'z',
  'س': 's', 'ش': 'sh', 'ص': 's', 'ض': 'd', 'ط': 't', 'ظ': 'z', 'ع': 'a',
  'غ': 'gh', 'ف': 'f', 'ق': 'q', 'ك': 'k', 'ل': 'l', 'م': 'm', 'ن': 'n',
  'ه': 'h', 'و': 'w', 'ي': 'y', 'ى': 'a', 'ة': 'a', 'ء': '', 'ئ': 'i', 'ؤ': 'u',
  'َ': '', 'ُ': '', 'ِ': '', 'ّ': '', 'ْ': '', 'ٌ': '', 'ٍ': '', 'ً': '',
}

/**
 * Romanises an Arabic word or phrase, letter by letter, capitalising each resulting
 * word. Latin/numeric characters pass through untouched. Unknown characters (rare
 * punctuation, etc.) are dropped rather than surfaced as Arabic script.
 */
export const transliterate = (input: string): string =>
  input
    .split(/\s+/)
    .filter((word) => word.length > 0)
    .map((word) =>
      [...word]
        .map((ch) => {
          if (ch in AR_TO_LATIN) return AR_TO_LATIN[ch]
          return /^[A-Za-z0-9./-]$/.test(ch) ? ch : ''
        })
        .join(''),
    )
    .filter((word) => word.length > 0)
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(' ')

/**
 * Arabic unit words that Stage 3 can leave dangling at the end of a base name once it
 * has stripped the numeric measurement (e.g. "لفة سلك 0.5 مم" -> "لفة سلك مم"). Mirrors
 * the "units" section of GLOSSARY.
 */
export const TRAILING_UNITS = new Set([
  'مم', 'ملم', 'سم', 'متر', 'كجم', 'كيلو', 'حصان', 'أمبير', 'امبير', 'فولت', 'وات', 'مقاس',
])

/** Strips trailing dangling unit words (see TRAILING_UNITS) from an Arabic name. */
export const stripTrailingUnits = (nameAr: string): string => {
  const tokens = nameAr.split(/\s+/).filter((t) => t.length > 0)
  while (tokens.length > 0 && TRAILING_UNITS.has(tokens[tokens.length - 1])) {
    tokens.pop()
  }
  return tokens.join(' ').trim()
}

/**
 * Translates token-by-token, preserving latin/numeric tokens.
 * Default behaviour (no opts): unknown Arabic tokens are kept verbatim — correct when
 * the output is meant to stay bilingual (e.g. Arabic copy embedding a proper noun).
 * `{ romanise: true }`: unknown Arabic tokens are transliterated to Latin script
 * instead — required for English-only fields, which must never contain Arabic script.
 */
export const translateName = (nameAr: string, opts: { romanise?: boolean } = {}): string =>
  nameAr
    .split(/\s+/)
    .filter((t) => t.length > 0)
    .map((token) => {
      if (isLatinOrNumeric(token)) return token
      const known = translateTerm(token)
      if (known) return known
      return opts.romanise ? transliterate(token) : token
    })
    .join(' ')
    .replace(/\s+/g, ' ')
    .trim()

/**
 * Builds a guaranteed-Latin-script English name: strips dangling trailing unit words
 * (see TRAILING_UNITS), then translates/romanises the remainder so the result never
 * contains Arabic script and never ends in a bare unit word. Intended for fields that
 * back non-null English columns (`Item.name`) — a name must never be silently dropped
 * nor left partially untranslated.
 */
export const toEnglishName = (nameAr: string): string => {
  const trimmed = nameAr.trim()
  // A known brand is a proper noun: take its curated name whole rather than
  // translating it word by word.
  const brand = translateBrand(trimmed)
  if (brand) return brand
  const stripped = stripTrailingUnits(trimmed)
  return translateName(stripped || trimmed, { romanise: true })
}
