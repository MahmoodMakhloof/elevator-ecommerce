/**
 * Arabic -> English lexicon for the curated catalogue.
 *
 * `glossary.ts` translates token-by-token and romanises anything it does not know, so
 * an unknown word leaks into the storefront as "Hjr Sarwkh 9 Bwsa - Kydas German".
 * This module replaces that behaviour for curation: every Arabic token in the crawled
 * corpus has an entry here, and anything unmatched is REPORTED rather than romanised,
 * so an untranslated word fails the build instead of shipping.
 *
 * Two tables, tried in order:
 *   PHRASES — multi-word entries, matched longest-first. Needed because Arabic
 *             compounds do not translate word-by-word ("باب خارجي" is a landing door,
 *             not an "external door"; "كنترول طعام" is a dumbwaiter controller).
 *   TERMS   — single tokens.
 * Latin and numeric tokens (model codes such as `ATV320U11N4C`, `DR-100/70`) pass
 * through untouched.
 */

/** Arabic-Indic digits, which the source mixes with Western ones. */
const ARABIC_INDIC = '٠١٢٣٤٥٦٧٨٩'

/**
 * Fold the orthographic variation the source uses interchangeably (أ/إ/آ/ا, ى/ي, ة/ه)
 * plus tatweel and diacritics, so one lexicon entry covers every spelling. Applied to
 * both lookup keys and input tokens.
 */
export const normalizeArabic = (input: string): string =>
  input
    .replace(/[ـً-ْٰ]/g, '') // tatweel + harakat
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/ة/g, 'ه')
    .replace(/ؤ/g, 'و')
    .replace(/ئ/g, 'ي')
    .replace(/[^\S\n]+/g, ' ')
    .trim()
    .toLowerCase()

export const normalizeDigits = (input: string): string =>
  input.replace(/[٠-٩]/g, (d) => String(ARABIC_INDIC.indexOf(d)))

/**
 * Multi-word entries. Longest match wins, so a more specific compound
 * ("طارة مناول" -> Diverter Sheave) beats its parts ("طارة" -> Sheave).
 */
export const PHRASES: Record<string, string> = {
  // --- doors -------------------------------------------------------------
  'باب خارجي': 'Landing Door',
  'باب داخلي': 'Car Door',
  'باب اتوماتيك خارجي': 'Automatic Landing Door',
  'باب اتوماتيك داخلي': 'Automatic Car Door',
  'باب اوتوماتيك خارجي': 'Automatic Landing Door',
  'باب اوتوماتيك داخلي': 'Automatic Car Door',
  'باب اتوماتيك': 'Automatic Door',
  'باب اوتوماتيك': 'Automatic Door',
  'نصف اتوماتيك': 'Semi-Automatic',
  'نصف اوتوماتيك': 'Semi-Automatic',
  'طقم باب': 'Door Set',
  'ركبة باب': 'Door Knee Bracket',
  'شداد باب': 'Door Tensioner',
  'مقبض دفن باب': 'Flush Door Handle',
  'شوكة كالون': 'Door Lock Fork',
  'كامة باب': 'Door Cam',
  'كونتاكت عتبة كابينة': 'Car Sill Contact',
  'طقم شوز': 'Door Shoe Set',
  'تجليد ستانليس ستيل': 'Stainless Steel Cladding',
  'تجليد ستانليس': 'Stainless Steel Cladding',
  'شامل الضلف والحلق': 'including Panels and Frame',
  'شامل الضلف': 'including Door Panels',
  'كامل مع الضلف': 'complete with Door Panels',
  'دهان دوكو': 'Duco Paint Finish',
  'صاج دوكو': 'Duco-Painted Sheet Steel',
  'بنز نحاس': 'Brass Bush',
  '2 لون': 'Two-Tone',
  'حرف d': 'D-Pattern',
  'حرف l': 'L-Pattern',
  'حرف s': 'S-Pattern',
  'كريتال ليزر': 'Crystal Laser',
  'مفتاح طوارئ': 'Emergency Switch',

  // --- guide rails and fixings -------------------------------------------
  'طقم دليل': 'Guide Rail Set',
  'طقم دلائل': 'Guide Rail Set',
  'دلائل الحركة': 'Guide Rails',
  'كرسي كابينة': 'Car Guide Shoe',
  'كرسي تقل': 'Counterweight Guide Shoe',
  'طقم كرسي كابينة': 'Car Guide Shoe Set',
  'طقم كرسي تقل': 'Counterweight Guide Shoe Set',
  'طقم كرسي ثابت': 'Fixed Guide Shoe Set',
  'طقم كرسي': 'Guide Shoe Set',
  'كرسي ثابت': 'Fixed Guide Shoe',
  'كرسي درج سلم': 'Stair Lift Chair',
  'طقم حشو': 'Guide Shoe Liner Set',
  'كمر فاصل': 'Divider Beam',
  'كمر يو': 'U-Channel Beam',
  'كمر اتش': 'H-Beam',
  'بالمتر': 'per Metre',
  'قلب كتان': 'Fibre Core',
  'درجة اولي': 'First Grade',
  'مسمار هيلتي': 'Hilti Anchor Bolt',
  'مسمار هلتي': 'Hilti Anchor Bolt',
  'مسمار ماكينة': 'Machine Bolt',
  'كيس مسمار فيشر': 'Fischer Anchor Bolt Bag',
  'كيلو مسمار': 'Bolts per Kilo, Size',
  'كيلو سوسته': 'Spring Washers per Kilo, Size',
  'كيلو بلدي': 'Local-Made Bolts per Kilo, Size',
  'كيلو تقل': 'Counterweight Filler per Kilo',
  'ب زور': 'Spring-Loaded',
  'بزور': 'Spring-Loaded',
  'بزمبه': 'Spring-Loaded',
  'بسوسته': 'Spring-Loaded',

  // --- machines, sheaves, ropes ------------------------------------------
  'ماكينة مصعد': 'Elevator Traction Machine',
  'ماكينة جيرلس': 'Gearless Traction Machine',
  'ماكينة لحام': 'Welding Machine',
  'جير بوكس': 'Gearbox',
  'سرعة واحدة': 'Single Speed',
  'متغيرة السرعات': 'Variable Speed',
  'بدون كرسي': 'without Bedplate',
  'بكرسي': 'with Bedplate',
  'بدون كرس': 'without Bedplate',
  'طارة مناول': 'Diverter Sheave',
  'طارة جر': 'Traction Sheave',
  'حبل صلب': 'Steel Wire Rope',
  'حبال براشوت': 'Governor Ropes',
  'حبل براشوت': 'Governor Rope',
  'حبل براشوت صلب': 'Steel Governor Rope',
  'شداد حبال': 'Rope Tensioner',
  'شداد حبل': 'Rope Tensioner',
  'شداد تيش': 'Rope Hitch Tensioner',
  'كلبس حبل': 'Rope Clamp',
  'حبال جر': 'Traction Ropes',
  'كاوتش ماكينة': 'Machine Rubber Pad',
  'زيت تروس': 'Gear Oil',
  'زيت موتور': 'Motor Oil',
  'زيت هيدروليك': 'Hydraulic Oil',
  'مضخة هيدروليك': 'Hydraulic Pump',
  'هيدروليك بفر': 'Hydraulic Buffer',
  'شاسيه كابينة': 'Car Sling',
  'لف موتور': 'Motor Rewinding',
  'لف مواتير': 'Motor Rewinding',

  // --- safety -------------------------------------------------------------
  'منظم سرعة': 'Overspeed Governor',
  'جهاز منظم سرعة': 'Overspeed Governor Unit',
  'جهاز منظم السرعة': 'Overspeed Governor Unit',
  'نهايات مشوار': 'Travel Limit Switches',
  'نهاية مشوار': 'Travel Limit Switch',
  'ليميت سويتش': 'Limit Switch',
  'خلية فوتوسيل': 'Photocell',
  'فوتوسيل عدسة': 'Lens Photocell',
  'فوتوسيل ستارة': 'Light Curtain',
  'خلية فوتوسيل عدسة': 'Lens Photocell',
  'خلية فوتوسيل ستارة': 'Light Curtain',
  'عدسة خلية فوتوسيل عدسة': 'Photocell Lens',
  'بولة مغناطيس': 'Magnet Slug',
  'شريحة مغناطيس': 'Magnet Strip',
  'مغناطيس مقفول': 'Normally-Closed Magnetic Switch',
  'مغناطيس مفتوح': 'Normally-Open Magnetic Switch',
  'سوسته بئر': 'Pit Spring Buffer',
  'عتب امان': 'Safety Sill',
  'جهاز حمولة': 'Load Weighing Device',
  'ضاغط توقف للطوارئ': 'Emergency Stop Push Button',
  'ستوب بير': 'Pit Stop',
  'الكود المصري للمصاعد': 'Egyptian Elevator Code',

  // --- control panels and cards ------------------------------------------
  'لوحة كنترول': 'Control Panel',
  'لوحة تحكم': 'Control Panel',
  'لوحة صيانة بئر': 'Pit Inspection Box',
  'علبة صيانة وتجميع': 'Inspection and Junction Box',
  'كنترول طوارئ': 'Emergency Rescue Device',
  'كنترول الطوارئ': 'Emergency Rescue Device',
  'كنترول ميكروبروسيسور': 'Microprocessor Controller',
  'كنترول جيرلس': 'Gearless Controller',
  'كنترول هيدروليك': 'Hydraulic Controller',
  'كنترول ديجيتال': 'Digital Controller',
  'كنترول طعام': 'Dumbwaiter Controller',
  'كارت تحكم': 'Control Card',
  'كارت التحكم': 'Control Card',
  'كارت سقوط فازات': 'Phase Failure Card',
  'ريلاي سقوط فاز': 'Phase Failure Relay',
  'ريلاي سقوط او عدم انتظام فازات': 'Phase Failure and Sequence Relay',
  'سقوط فازات': 'Phase Failure',
  'مصحح فازات': 'Phase Corrector',
  'جهاز تصحيح اوجه كهرباء': 'Phase Correction Device',
  'المجموعة الموفرة': 'Energy-Saving Kit',
  'مجموعة كاس الموفرة': 'KAS Energy-Saving Kit',
  'نقط مساعدة': 'Auxiliary Contact Block',
  'نقط مساعد ة': 'Auxiliary Contact Block',
  'حامل ديفاتوري': 'Deviator Bracket',
  'مهمات مرحلة كهرباء كاملة': 'Complete Electrical Stage Kit',
  'سكينة حراري': 'Thermal Overload Relay',
  'ترانس نص كيلو': '0.5 kVA Transformer',
  'التحكم الذكي': 'Smart Control',
  'مجموعة الدوبلكس': 'Duplex Group',
  'مجموعة التربلكس': 'Triplex Group',
  'دايرة مغلقة': 'Closed Loop',
  'دايرة مفتوحة': 'Open Loop',
  'كونتاكت مقفول': 'Normally-Closed Contact',
  'كونتاكت مفتوح': 'Normally-Open Contact',
  'قاطع تيار': 'Circuit Breaker',
  'وحدة ups': 'UPS Unit',

  // --- fixtures ----------------------------------------------------------
  'علبة طلبات': 'Landing Call Station',
  'طلب لطش': 'Flush Call Station',
  'مبين اتجاه': 'Direction Indicator',
  'مبين سيريال': 'Serial Indicator',
  'مبين ديجيتال': 'Digital Indicator',
  'زرار مدور': 'Round Push Button',
  'زرار مربع': 'Square Push Button',
  'اكسس كنترول': 'Access Control Unit',
  'جهاز اكسس': 'Access Control Unit',
  'جهاز باسوورد': 'Keypad Access Unit',
  'ميدالية باسوورد': 'Access Key Fob',
  'شفرة اكسس': 'Access Key Card',
  'جهاز ريموت': 'Remote Control Unit',
  'ريموت وايرليس': 'Wireless Remote',
  'جونج دعاء': 'Prayer Chime Gong',
  'جونج ستوب': 'Stop Gong',
  'مروحة تبريد': 'Cooling Fan',
  'مروحة كابينة': 'Car Fan',

  // --- cables -------------------------------------------------------------
  'كابل مرن': 'Travelling Cable',
  'حامل كابل مرن': 'Travelling Cable Bracket',
  'حامل كابل': 'Cable Bracket',
  'كاوتش حامل كابل مرن': 'Travelling Cable Bracket Rubber',
  'كاوتش حامل كابل': 'Cable Bracket Rubber',
  'لفة سلك': 'Wire Roll',
  'سلك نت': 'Network Cable',
  'عود ترنك': 'Trunking Length',
  'عود روزته': 'Terminal Block Strip',
  'روزته علي باره': 'DIN-Rail Terminal Block',
  'شريط عازل': 'Insulating Tape',
  'كيس حزام': 'Cable Belt Pouch',
  'لفة خيط بلاستيك': 'Plastic Plumb Line Roll',

  // --- cabins -------------------------------------------------------------
  'كابينة مصعد ركاب': 'Passenger Elevator Cabin',
  'كابينة مصعد بانوراما': 'Panoramic Elevator Cabin',
  'كابينة مصعد بضاعة': 'Freight Elevator Cabin',
  'كابينة ديكورية': 'Decorative Cabin',
  'ارضية كابينة': 'Cabin Flooring',
  'المصعد المنزلي': 'Home Lift',
  'مصاعد منزلية': 'Home Lifts',
  'الفئة الاساسية': 'Standard Class',
  'الفئة الثانية': 'Second Class',
  'طقم مزيته': 'Rail Lubricator Set',
  'سقالة خشب': 'Wooden Scaffold',
  'لاعمال المصاعد': 'for Elevator Works',

  // --- commerce / qualifiers ---------------------------------------------
  'صناعة مصرية': 'Egyptian Made',
  'فخر الصناعة المصرية': 'Egyptian Made',
  'صناعة مصري': 'Egyptian Made',
  'صناعة ايطالي': 'Italian Made',
  'صناعة تركي': 'Turkish Made',
  'صناعة صيني': 'Chinese Made',
  // Unit compounds. Written as two words in the source, one unit in English —
  // "كيلو" alone is kg, so without this "10 كيلو وات" renders as "10 kg W".
  'كيلو وات': 'kW',
  'كيلو جرام': 'kg',
  'بطارية جهاز طوارئ': 'Emergency Device Battery',
  'شاحن طوارئ': 'Emergency Charger',
  'المنشا': 'Origin',
  'مقاسات مختلفة': 'Assorted Sizes',
  'ضمان كامل': 'Full Warranty',
  'حجر صاروخ': 'Angle Grinder Disc',
  'بنطة هيلتي': 'Hilti Drill Bit',
  'ك ف ا': 'kVA',
  'ك.ف.ا': 'kVA',
}

/** Single-token vocabulary. Every Arabic token in the corpus resolves through here. */
export const TERMS: Record<string, string> = {
  // components
  'باب': 'Door', 'ابواب': 'Doors', 'ضلفه': 'Door Panel', 'ضلف': 'Door Panels',
  'الضلف': 'Door Panels', 'الحلق': 'Door Frame', 'حلق': 'Door Frame',
  'كالون': 'Door Lock', 'كوالين': 'Door Locks', 'كامة': 'Door Cam',
  'شوز': 'Door Shoe', 'ركبه': 'Knee Bracket', 'لاتش': 'Latch',
  'طلمبه': 'Door Closer Pump', 'مقبض': 'Handle', 'شوكه': 'Fork',
  'تجليد': 'Cladding', 'فولدنج': 'Folding', 'بريدج': 'Bridging Device',
  'دليل': 'Guide Rail', 'دلائل': 'Guide Rails', 'سبورتينه': 'Rail Bracket',
  'سبورتينا': 'Rail Bracket', 'السبورتينه': 'Rail Bracket', 'السبورتينا': 'Rail Bracket',
  'فلنشه': 'Fishplate', 'فلانشه': 'Fishplate', 'الفلنشه': 'Fishplate',
  'كرسي': 'Guide Shoe', 'كرس': 'Guide Shoe', 'كراسي': 'Guide Shoes',
  'حشو': 'Guide Shoe Liner', 'الحشوات': 'Liners',
  'كابولي': 'Cantilever Bracket', 'بالته': 'Bracket Plate',
  'كمر': 'Beam', 'زاويه': 'Angle Iron', 'مسمار': 'Bolt', 'المسامير': 'Bolts',
  'مسامير': 'Bolts', 'سوسته': 'Spring', 'صواميل': 'Nuts',
  'ماكينه': 'Traction Machine', 'ماكينات': 'Traction Machines', 'موتور': 'Motor',
  'مواتير': 'Motors', 'جير': 'Geared', 'جيرلس': 'Gearless', 'جيرليس': 'Gearless',
  'الجيرلس': 'Gearless', 'انكودر': 'Encoder', 'طاره': 'Sheave', 'طارات': 'Sheaves',
  'مناول': 'Diverter', 'مناوله': 'Diverter', 'جر': 'Traction', 'بكره': 'Pulley',
  'بكر': 'Pulleys', 'ببكر': 'with Pulleys', 'تروس': 'Gears', 'كاوتش': 'Rubber',
  'حبل': 'Rope', 'حبال': 'Ropes', 'تيش': 'Rope Hitch', 'شداد': 'Tensioner',
  'وشداد': 'and Tensioner', 'كلبس': 'Rope Clamp', 'قلب': 'Core', 'كتان': 'Fibre',
  'براشوت': 'Safety Gear', 'البراشوت': 'Safety Gear', 'منظم': 'Governor',
  'فرامل': 'Brake', 'فرمله': 'Brake', 'ذراع': 'Lever', 'مزيته': 'Lubricator',
  'شاسيه': 'Sling', 'تقل': 'Counterweight', 'زهر': 'Cast Iron', 'بفر': 'Buffer',
  'بستم': 'Ram', 'خرطوم': 'Hose', 'مضخه': 'Pump', 'طلمبات': 'Pumps',
  'كابينه': 'Cabin', 'كبائن': 'Cabins', 'ارضيه': 'Flooring', 'عتبه': 'Sill',
  'عتب': 'Sill', 'مروحه': 'Fan', 'ريشه': 'Blade', 'انارة': 'Lighting',
  'بئر': 'Pit', 'بير': 'Pit', 'سقاله': 'Scaffold', 'خيط': 'Plumb Line',
  // electrical
  'لوحه': 'Panel', 'لوحات': 'Panels', 'كنترول': 'Controller', 'تحكم': 'Control',
  'التحكم': 'Control', 'كارت': 'Card', 'كارته': 'Card', 'كروت': 'Cards',
  'انفرتر': 'Inverter', 'كونتاكتور': 'Contactor', 'كونتاكتورات': 'Contactors',
  'كونتاكت': 'Contact', 'ريلاي': 'Relay', 'ريلاى': 'Relay', 'ريليه': 'Relay',
  'ريليه_': 'Relay', 'ريليه2': 'Relay', 'ريلية': 'Relay', 'ريلاى_': 'Relay',
  'اوفرلود': 'Overload Relay', 'قاطع': 'Breaker', 'سكينه': 'Isolator',
  'مفتاح': 'Switch', 'سويتش': 'Switch', 'حساس': 'Sensor', 'حساسات': 'Sensors',
  'مغناطيس': 'Magnetic Switch', 'خليه': 'Cell', 'عدسه': 'Lens', 'ستاره': 'Curtain',
  'فوتوسيل': 'Photocell', 'نهايات': 'Limits', 'نهايه': 'Limit', 'مشوار': 'Travel',
  'بطاريه': 'Battery', 'شاحن': 'Charger', 'ترانس': 'Transformer', 'محول': 'Transformer',
  'مولد': 'Generator', 'كابل': 'Cable', 'كابلات': 'Cables', 'سلك': 'Wire',
  'اسلاك': 'Wires', 'لفه': 'Roll', 'طرف': 'Core', 'بول': 'Core', 'خط': 'Core',
  'حط': 'Core', 'روزته': 'Terminal Block', 'باره': 'DIN Rail', 'ترنك': 'Trunking',
  'عود': 'Length', 'شريط': 'Tape', 'عازل': 'Insulating', 'كهرباء': 'Electrical',
  'فاز': 'Phase', 'فازات': 'Phases', 'اوجه': 'Phases', 'مرحله': 'Stage',
  'دايره': 'Loop', 'قاعده': 'Base', 'بالقاعده': 'with Base', 'رجل': 'Pin',
  'ملفات': 'Windings', 'نقط': 'Contacts', 'مساعد': 'Auxiliary', 'مساعده': 'Auxiliary',
  'سقوط': 'Failure', 'انتظام': 'Sequence', 'عدم': 'Non-', 'مصحح': 'Corrector',
  'تصحيح': 'Correction', 'حراري': 'Thermal', 'ميكروبروسيسور': 'Microprocessor',
  'سيريال': 'Serial', 'الدوبلكس': 'Duplex', 'التربلكس': 'Triplex', 'ميني': 'Mini',
  'بشاشه': 'with Display', 'شاشه': 'Display', 'مبين': 'Indicator', 'ديجيتال': 'Digital',
  'الكتروني': 'Electronic', 'وحده': 'Unit', 'جهاز': 'Unit', 'اجهزة': 'Units',
  'تبريد': 'Cooling', 'حزام': 'Belt', 'كيس': 'Pouch', 'علبه': 'Box',
  // fixtures
  'بوتونيره': 'Car Operating Panel', 'طلبات': 'Calls', 'طلب': 'Call Station',
  'لطش': 'Flush', 'زرار': 'Push Button', 'زر': 'Push Button', 'ازرار': 'Push Buttons',
  'اسهم': 'Arrows', 'وقفه': 'Stop', 'وقفات': 'Stops', 'دور': 'Floor', 'ادوار': 'Floors',
  'اكسس': 'Access', 'ريموت': 'Remote', 'وايرليس': 'Wireless', 'لاسلكي': 'Wireless',
  'باسوورد': 'Password', 'تاتش': 'Touch', 'ميداليه': 'Key Fob', 'شفره': 'Key Card',
  'بوله': 'Slug', 'شريحه': 'Strip', 'جونج': 'Gong', 'دعاء': 'Prayer Chime',
  'سارينه': 'Alarm Siren', 'جرس': 'Bell', 'انتركم': 'Intercom', 'ستوب': 'Stop',
  'ضاغط': 'Push Button', 'مبينات': 'Indicators', 'ليد': 'LED', 'نقطه': 'Contact',
  // elevator nouns and services
  'مصعد': 'Elevator', 'المصعد': 'Elevator', 'مصاعد': 'Elevators', 'المصاعد': 'Elevators',
  'للمصعد': 'for Elevators', 'للمصاعد': 'for Elevators', 'الاسانسير': 'Elevator',
  'اسانسير': 'Elevator', 'ليفت': 'Lift', 'ركاب': 'Passenger', 'بضاعه': 'Freight',
  'بانوراما': 'Panoramic', 'المنزلي': 'Home', 'منزليه': 'Home', 'درج': 'Stair',
  'سلم': 'Stair', 'طعام': 'Dumbwaiter', 'هيدروليك': 'Hydraulic', 'حموله': 'Capacity',
  'سرعه': 'Speed', 'السرعه': 'Speed', 'السرعات': 'Speeds', 'سرعتان': 'Two Speed',
  'سرعتين': 'Two Speed', 'تيار': 'Current', 'اتجاه': 'Direction', 'اتجاهين': 'Bidirectional',
  'خدمه': 'Service', 'صيانه': 'Maintenance', 'الصيانه': 'Maintenance', 'تركيب': 'Installation',
  'تركيبها': 'Installation', 'اصلاح': 'Repair', 'معاينه': 'Site Survey', 'كشف': 'Inspection',
  'فحص': 'Inspection', 'استلام': 'Handover', 'رسومات': 'Drawings', 'هندسيه': 'Engineering',
  // With the article it is the trade name "El Handasia"; bare "هندسية" stays the
  // adjective, as in "رسومات هندسية" (engineering drawings).
  'الهندسيه': 'El Handasia', 'الاشتراك': 'Subscription', 'الشهريه': 'Monthly',
  'الاعطال': 'Breakdowns', 'ايجار': 'Rental', 'تصنيع': 'Manufacture', 'لحام': 'Welding',
  'حجر': 'Disc', 'صاروخ': 'Machined', 'بنطه': 'Drill Bit', 'سكراب': 'Reclaimed',
  'تخزين': 'Telescopic', 'تجميع': 'Junction', 'ميكانيكا': 'Mechanical', 'فني': 'Technical',
  'الفنيه': 'Technical', 'ودعم': 'and Support', 'دعم': 'Support', 'تغيير': 'Replacement',
  'فك': 'Removal', 'والكشف': 'and Inspection', 'حالتها': 'its Condition', 'حاله': 'Condition',
  'عروض': 'Quotations', 'الماكينه': 'the Machine', 'لاعمال': 'for Works', 'اعمال': 'Works',
  'ساعات': 'Hours', 'خلال': 'within', 'باكدج': 'Package', 'بالوقفه': 'per Stop',
  'مهمات': 'Supplies', 'اجزاء': 'Volumes', 'الكود': 'Code', 'لف': 'Rewinding',
  'الحركه': 'Guides', 'ولوازمها': 'and Accessories', 'لوازم': 'Accessories',
  'اكسسوارات': 'Accessories', 'متفرقات': 'Miscellaneous', 'قطع': 'Spare', 'غيار': 'Parts',

  // materials, colours, finishes
  'ستانليس': 'Stainless', 'استانلس': 'Stainless Steel', 'استانليس': 'Stainless Steel',
  'ستيل': 'Steel', 'صلب': 'Steel', 'صاج': 'Sheet Steel', 'زجاجي': 'Glass',
  'خشب': 'Wood', 'بلاستيك': 'Plastic', 'اكريلك': 'Acrylic', 'المونيوم': 'Aluminium',
  'الومنيوم': 'Aluminium', 'نحاس': 'Brass', 'نحاسي': 'Brass', 'مجلفن': 'Galvanized',
  'ايبوكسي': 'Epoxy', 'فورجيه': 'Wrought Iron', 'دوكو': 'Duco', 'دهان': 'Paint',
  'تيفلون': 'PTFE', 'ديكوري': 'Decorative', 'ديكوريه': 'Decorative', 'الديكوري': 'Decorative',
  'نمطي': 'Standard', 'بيج': 'Beige', 'نبيتي': 'Burgundy', 'كافيه': 'Coffee',
  'سكري': 'Champagne', 'ذهبي': 'Gold', 'دهبي': 'Gold', 'فضي': 'Silver',
  'ابيض': 'White', 'احمر': 'Red', 'ازرق': 'Blue', 'الازرق': 'Blue', 'اسود': 'Black',
  'لون': 'Colour', 'الوان': 'Assorted Colours', 'مستطيلات': 'Rectangles',
  'مربعات': 'Squares', 'مربع': 'Square', 'مربعه': 'Square', 'مدور': 'Round',
  'زخرفه': 'Ornament', 'شكل': 'Pattern', 'حرف': 'Letter',

  // qualifiers
  'كهربائي': 'Electric', 'كهربائيه': 'Electric', 'اتوماتيك': 'Automatic',
  'اوتوماتيك': 'Automatic', 'يدوي': 'Manual', 'يدويه': 'Manual', 'مزدوج': 'Double',
  'زوجي': 'Double', 'مفرد': 'Single', 'واحد': 'Single', 'واحده': 'Single',
  'احادي': 'Single-Pole', 'ثنائي': 'Two-Pole', 'ثلاثي': 'Three-Pole', 'رباعي': 'Four-Pole',
  'ثانيه': 'Second', 'ثالثه': 'Third', 'اولي': 'First', 'الاساسيه': 'Standard',
  'الثانيه': 'Second', 'الفئه': 'Class', 'درجه': 'Grade', 'موديل': 'Model',
  'علوي': 'Upper', 'علويه': 'Upper', 'سفلي': 'Lower', 'سفليه': 'Lower',
  'وسفلي': 'and Lower', 'خارجي': 'External', 'داخلي': 'Internal', 'يمين': 'Right Opening',
  'شمال': 'Left Opening', 'سنتر': 'Centre Opening', 'ثقيل': 'Heavy Duty',
  'تقيله': 'Heavy Duty', 'محمله': 'Reinforced', 'رفيعه': 'Narrow', 'عريضه': 'Wide',
  'عريض': 'Wide', 'طويل': 'Long', 'طويله': 'Long', 'صغير': 'Small', 'صغيره': 'Small',
  'كبير': 'Large', 'كبيره': 'Large', 'سمك': 'Thickness', 'مخرم': 'Perforated',
  'مقفول': 'Normally Closed', 'مغلقه': 'Normally Closed', 'مفتوح': 'Normally Open',
  'مفتوحه': 'Normally Open', 'ثابت': 'Fixed', 'متحرك': 'Sliding', 'معدل': 'Modified',
  'مخصوص': 'Custom', 'كامل': 'Complete', 'كامله': 'Complete', 'بالكامل': 'Complete',
  'شامل': 'including', 'طقم': 'Set', 'مجموعه': 'Kit', 'المجموعه': 'Kit',
  'قطعه': 'Piece', 'عبوه': 'Pack', 'عدد': 'Qty', 'عداد': 'Counter',
  'اقتصادي': 'Economy', 'ممتازه': 'Premium', 'مميز': 'Premium', 'سوبر': 'Super',
  'بلس': 'Plus', 'المطور': 'Upgraded', 'المطوره': 'Upgraded', 'الموفره': 'Energy-Saving',
  'الذكي': 'Smart', 'سمارت': 'Smart', 'جديد': 'New', 'اصلي': 'Original',
  'عادي': 'Standard', 'محلي': 'Locally Made', 'بلدي': 'Local-Made', 'مستورد': 'Imported',
  'صناعه': 'Made in', 'مصنع': 'Factory', 'محمي': 'Shielded', 'متكرر': 'Intermediate',
  'ارضي': 'Ground Floor', 'مقاس': 'Size', 'مقاسات': 'Sizes', 'مختلفه': 'Assorted',
  'ضمان': 'Warranty', 'سنوات': 'Years', 'الجوده': 'Quality', 'عالي': 'High',
  'المنشا': 'Origin', 'فخر': 'Pride of', 'الصناعه': 'Industry', 'المصريه': 'Egyptian',
  'المصري': 'Egyptian', 'فقط': 'only', 'بدون': 'without', 'مع': 'with', 'و': 'and',
  'او': 'or', 'من': 'from', 'علي': 'on', 'في': 'in', 'ب': 'with', 'الي': 'to',
  'طياره': 'Tayara Type', 'بندليوني': 'Bendolini Type', 'بردليوني': 'Bendolini Type',
  'عجل': 'Roller', 'زور': 'Spring', 'فاصل': 'Divider', 'اتش': 'H', 'يو': 'U',

  // remainder harvested by the coverage check over the full corpus
  'طوارئ': 'Emergency', 'الطوارئ': 'Emergency', 'للطوارئ': 'Emergency',
  'نصف': 'Half', 'اكس': 'X', 'بلاس': 'Plus', 'لوكس': 'Deluxe',
  'والفلنشه': 'and Fishplate', 'وفلنشه': 'and Fishplate', 'بالفلنشه': 'with Fishplate',
  'والسبورتينه': 'and Rail Bracket', 'بالسبورتينه': 'with Rail Bracket',
  'للماكينات': 'for Machines', 'للكابينه': 'for the Cabin', 'الكابينه': 'Cabin',
  'وكابينه': 'and Cabin', 'وحبال': 'and Ropes', 'القاعده': 'Base',
  'بالكونتاكت': 'with Contact', 'ادابتور': 'Adapter', 'الضاغط': 'Compressor',
  'للهواء': 'Air', 'ديو': 'Duo', 'تريو': 'Trio', 'للحصول': 'to obtain', 'بعد': 'after',
  'ك.ف.ا': 'kVA', 'طلمبهجان': 'Door Closer Pump Can',
  // plural category-name forms
  'سبورتينات': 'Rail Brackets', 'فلانشات': 'Fishplates', 'منظمات': 'Governors',
  'وصواميل': 'and Nuts', 'بضائع': 'Freight', 'الماكينات': 'Traction Machines',
  'ومناوله': 'and Diverter', 'مضخات': 'Pumps', 'مغيرات': 'Drives',
  'وانظمه': 'and Systems', 'امان': 'Safety', 'واسلاك': 'and Wires', 'ريليهات': 'Relays',

  // origins
  'صيني': 'Chinese', 'ايطالي': 'Italian', 'تركي': 'Turkish', 'مصري': 'Egyptian',
  'الماني': 'German', 'اسباني': 'Spanish', 'كوري': 'Korean', 'ياباني': 'Japanese',
  'هندي': 'Indian', 'هولندي': 'Dutch', 'ماليزي': 'Malaysian', 'فييتنامي': 'Vietnamese',
  'التركيه': 'Turkish', 'الامريكي': 'American', 'الانجليزي': 'English',
  'الاسباني': 'Spanish', 'اسكندريه': 'Alexandria',

  // units
  'مم': 'mm', 'ملم': 'mm', 'سم': 'cm', 'متر': 'm', 'م': 'm', 'كجم': 'kg', 'ك': 'kg',
  'كيلو': 'kg', 'كيلووات': 'kW', 'وات': 'W', 'حصان': 'HP', 'امبير': 'A',
  'فولت': 'V', 'بوصه': 'in', 'لتر': 'L', 'جرام': 'g', 'ساعه': 'h', 'ه': '',
}

/**
 * Proper nouns, matched as tokens or phrases. Kept separate from TERMS so a brand is
 * never accidentally treated as vocabulary, and so the uncertain ones can be listed
 * for review in one place.
 */
export const BRAND_NAMES: Record<string, string> = {
  // manufacturers — confirmed
  'شنايدر': 'Schneider', 'سيكور': 'Sicor', 'ميتسوبيشي': 'Mitsubishi',
  'مونتناري': 'Montanari', 'مونتنارى': 'Montanari', 'ساسي': 'Sassi',
  'البرتو': 'Alberto', 'البرتو ساسي': 'Alberto Sassi', 'سيلكم': 'Selcom',
  'سيليكم': 'Selcom', 'سيلكوم': 'Selcom', 'فيرميتور': 'Fermator', 'فيرماتور': 'Fermator',
  'شندلر': 'Schindler', 'تيسن': 'Thyssen', 'فوجي': 'Fuji', 'شنت': 'Chint',
  'ياسكاوا': 'Yaskawa', 'سيمنز': 'Siemens', 'توجامي': 'Togami', 'توجاما': 'Togami',
  'داكو': 'Dako', 'فندر': 'Finder', 'فريكون': 'Frecon', 'سانش': 'Sanch',
  'هيلتي': 'Hilti', 'هلتي': 'Hilti', 'فيشر': 'Fischer', 'كامنز': 'Cummins',
  'ستامفورد': 'Stamford', 'سافيرا': 'Savera', 'مرازي': 'Marazzi',
  'مونتفرو': 'Monteferro', 'شاليكراي': 'Celikray', 'ستيلتز': 'Stiltz',
  'تيري': 'Terry', 'ايكر': 'Eker', 'اكيس': 'AKIS', 'اكيش': 'Akis',
  'مودينا': 'Modena', 'بريمو': 'Primo', 'تيمسان': 'Temsan', 'ايماس': 'EMAS',
  'جينيميك': 'Genemek', 'ريماس': 'Remas', 'اوزلر': 'Ozler', 'اونر سان': 'Onur San',
  'اونرسان': 'Onur San', 'اونسا': 'Onsa', 'جان ليفت': 'Can Lift',
  'دلتا تك': 'Delta Tek', 'دلتاتك': 'Delta Tek', 'دلتا': 'Delta',
  'ماكوتا': 'Makuta', 'بيزاتو': 'Load Weighing Device', 'شينتا': 'Shinta',
  'كيداس': 'Keydas', 'برونتو': 'Pronto', 'الترسيل': 'Ultracell', 'التراسيل': 'Ultracell',
  // Egyptian trade names
  'الجمل لمهمات المصاعد': 'El Gamal Elevator Supplies', 'المصريه الاوروبيه': 'Egyptian European',
  'الغانم للمصاعد': 'El Ghanem Elevators', 'سيجما لانظمة المصاعد': 'Sigma Elevator Systems',
  'الهندسيه لتصنيع قطع غيار المصاعد': 'El Handasia Elevator Spare Parts',
  'مصاعد مصر - egylifts': 'Egylifts', 'توب للمصاعد': 'Top Elevators',
  'هورس باور': 'Horse Power', 'سيجما': 'Sigma', 'للانظمه': 'Systems',
  'المتحده': 'Al Motaheda', 'الدار': 'Al Dar', 'اوتاك': 'OTAK', 'كاس': 'KAS',
  'ستارتك': 'Star Tech', 'ستار تك': 'Star Tech', 'ستار': 'Star', 'تك': 'Tech',
  'حسين': 'Hussein', 'الحداد': 'El Haddad', 'السبيل': 'El Sabil', 'اكسون': 'Akson',
  'التوني': 'El Toony', 'الـتـونــي': 'El Toony', 'محمد': 'Mohamed', 'محمود': 'Mahmoud',
  'طه': 'Taha', 'مطه': 'M. Taha', 'تيمكو': 'Temeco', 'لايف': 'Life', 'هاس': 'HAS',
  'المي': 'ELMI', 'الممي': 'ELMI', 'المى': 'ELMI', 'المي_': 'ELMI', 'الملي': 'ELMI',
  // One word, as the maker writes it (DOORLIFE). Kept unspaced so it does not collide
  // with the noun "Door" when the source writes "باب دور لايف DOOR LIFE".
  'دور ليفت': 'Doorlife', 'دور لايف': 'Doorlife',
  'ماجيك': 'Magic', 'فالكون': 'Falcon', 'التيماترو': 'Ultimatro', 'ارترونيك': 'Artronic',
  'جلاكسي': 'Galaxy', 'لارا': 'Lara', 'توبي': 'Toby', 'شيتا': 'Sheeta',
  'كريتال': 'Crystal', 'ليزر': 'Laser', 'فاير': 'Fair', 'جيم': 'GEM',
  'بابا جوليو': 'Papa Giulio', 'بوكا': 'Boka', 'اليون': 'Lion', 'شيكرتون': 'Chikerton',
  'ديفاتوري': 'Deviator', 'مارش': 'Marsh', 'بنز': 'Bush', 'الحداد_': 'El Haddad',
  'جوليو': 'Giulio', 'بابا': 'Papa', 'سان': 'San', 'اونر': 'Onur', 'جان': 'Can',
  'بي ام': 'BM', 'بي': 'B', 'ام': 'M', 'اي': 'I', 'تي': 'T',
  'اي تي': 'IT', 'تي تي اي': 'TTI', 'ال': 'Al',
  'استيس': 'Astes', 'بريزما': 'Prisma', 'لاب ستار': 'Lab Star', 'لاب': 'Lab',
  'مايسترو': 'Maestro', 'نورمال': 'Normal',
}

/**
 * Brands whose Latin spelling is inferred rather than confirmed from a manufacturer
 * source. Surfaced by the curate stage so they can be corrected in one place.
 */
export const UNCERTAIN_BRANDS = [
  'فاير', 'بردليوني', 'بندليوني', 'بوكا', 'بابا جوليو', 'شيتا', 'اكيش',
  'شيكرتون', 'التيماترو', 'مطه', 'صاروخ', 'زور',
] as const

const LATIN_OR_NUMERIC = /^[A-Za-z0-9*×+][A-Za-z0-9._/\\*×+:&'’-]*$/

/** Lookup tables keyed by the normalised form, built once. */
const buildIndex = (source: Record<string, string>): Map<string, string> =>
  new Map(Object.entries(source).map(([k, v]) => [normalizeArabic(normalizeDigits(k)), v]))

const PHRASE_INDEX = buildIndex(PHRASES)
const TERM_INDEX = buildIndex(TERMS)
const BRAND_INDEX = buildIndex(BRAND_NAMES)
const MAX_PHRASE_TOKENS = Math.max(
  ...[...PHRASE_INDEX.keys(), ...BRAND_INDEX.keys()].map((k) => k.split(' ').length),
)

const hasArabic = (token: string): boolean => /[؀-ۿ]/.test(token)

/**
 * Splits a name into tokens. Digits glued to Arabic words ("10حصان", "100سم") are a
 * source habit, so they are separated first; model codes stay intact because the split
 * only fires at an Arabic/ASCII boundary.
 */
export const tokenize = (input: string): string[] =>
  normalizeDigits(input)
    .replace(/([0-9])([؀-ۿ])/g, '$1 $2')
    .replace(/([؀-ۿ])([0-9])/g, '$1 $2')
    .replace(/([؀-ۿ])([A-Za-z])/g, '$1 $2')
    .replace(/([A-Za-z])([؀-ۿ])/g, '$1 $2')
    // A hyphen glued to an Arabic word is a separator, not part of a model code:
    // "فولت-12480" is "V" + the code, while "ATV320U11N4C" must stay whole.
    .replace(/([؀-ۿ])[-–—]+/g, '$1 ')
    .replace(/[-–—]+([؀-ۿ])/g, ' $1')
    .split(/[\s،؛]+/)
    .map((t) => t.replace(/^[.…]+|[.…]+$/g, '').trim())
    .filter((t) => t.length > 0)

/**
 * Splits a product name into the display segments the source separates with dashes.
 * A dash between two numbers is a range ("أوفرلود 7 - 11") and must survive, so it is
 * protected before the split and restored after.
 */
const RANGE_SENTINEL = '\u0001'
export const splitSegments = (input: string): string[] =>
  normalizeDigits(input)
    .replace(/(\d)\s*[-–—]\s*(\d)/g, `$1${RANGE_SENTINEL}$2`)
    .split(/\s+[-–—_]+\s*|\s*[-–—_]+\s+|[()]/)
    .map((s) => s.replace(new RegExp(RANGE_SENTINEL, 'g'), '-').trim())
    .filter((s) => s.length > 0)

export interface TranslationResult {
  english: string
  /** Arabic tokens with no lexicon entry. Empty means the name translated cleanly. */
  unresolved: string[]
}

/**
 * One translated unit of output.
 * `brand` — resolved through BRAND_NAMES; `latin` — a Latin token copied from the
 * source, which is usually the same brand restated in Latin script; `term` —
 * vocabulary. Only the first two take part in brand de-duplication.
 */
interface Chunk {
  text: string
  kind: 'brand' | 'latin' | 'term'
}

interface SegmentResult {
  chunks: Chunk[]
  unresolved: string[]
}

const translateSegment = (segment: string): SegmentResult => {
  const tokens = tokenize(segment)
  const out: Chunk[] = []
  const unresolved: string[] = []
  let i = 0
  while (i < tokens.length) {
    let matched = false
    // Longest phrase first, so "طارة مناول" wins over "طارة".
    for (let span = Math.min(MAX_PHRASE_TOKENS, tokens.length - i); span >= 2; span--) {
      const key = normalizeArabic(tokens.slice(i, i + span).join(' '))
      const phrase = PHRASE_INDEX.get(key)
      const brand = BRAND_INDEX.get(key)
      const hit = phrase ?? brand
      if (hit !== undefined) {
        if (hit) out.push({ text: hit, kind: phrase === undefined ? 'brand' : 'term' })
        i += span
        matched = true
        break
      }
    }
    if (matched) continue

    const token = tokens[i]
    i += 1
    if (!hasArabic(token)) {
      if (LATIN_OR_NUMERIC.test(token) || /^[×*+/&.]$/.test(token)) {
        // A Latin word is usually the source repeating a brand it also wrote in Arabic
        // ("باب دور لايف DOOR LIFE"); tagged so the repeat can be dropped. Model codes
        // start with a digit or mix digits in, and are left as plain terms.
        out.push({ text: token, kind: /^[A-Za-z]+$/.test(token) ? 'latin' : 'term' })
      }
      continue
    }
    const key = normalizeArabic(token)
    // PHRASE_INDEX is consulted for single tokens too: some compounds ("بكرسي") are
    // one Arabic word that still needs a multi-word English rendering.
    const phrase = PHRASE_INDEX.get(key)
    const term = TERM_INDEX.get(key)
    const brand = BRAND_INDEX.get(key)
    const hit = term ?? phrase ?? brand
    if (hit === undefined) {
      unresolved.push(token)
      continue
    }
    if (hit) out.push({ text: hit, kind: term === undefined && phrase === undefined ? 'brand' : 'term' })
  }
  return { chunks: out, unresolved }
}

/** Comparison key that ignores case and spacing, so "DOOR LIFE" matches "Doorlife". */
const brandKey = (text: string): string => text.toLowerCase().replace(/[^a-z0-9]/g, '')

/**
 * Merges consecutive brand chunks into one. The source writes a Latin brand as separate
 * tokens ("DOOR LIFE"), which must be compared as a unit against the Arabic spelling of
 * the same brand ("دور لايف" -> "Doorlife") for the repeat to be recognised.
 */
const mergeAdjacentBrands = (chunks: Chunk[]): Chunk[] =>
  chunks.reduce<Chunk[]>((acc, c) => {
    const prev = acc[acc.length - 1]
    // Only `latin` runs merge. A lexicon-resolved brand must stay its own chunk, or it
    // would absorb the Latin restatement it is meant to be compared against.
    if (prev?.kind === 'latin' && c.kind === 'latin') prev.text = `${prev.text} ${c.text}`
    else acc.push({ ...c })
    return acc
  }, [])

/** Tidies spacing and punctuation left behind by token-wise assembly. */
const tidy = (input: string): string =>
  input
    .replace(/\s+/g, ' ')
    .replace(/\s+([,.;:])/g, '$1')
    .replace(/([([])\s+/g, '$1')
    .replace(/\s+([)\]])/g, '$1')
    .replace(/\s*([×*/])\s*/g, ' $1 ')
    .replace(/,\s*,/g, ',')
    .replace(/(^|[\s—])[,-]+\s*/g, '$1')
    .replace(/\s*—\s*$/, '')
    .replace(/[,\s]+$/, '')
    .trim()

/** Collapses a word repeated back-to-back ("Door Door 70 cm"), a token-wise artefact. */
const dedupeAdjacent = (input: string): string =>
  input.replace(/\b(\w[\w-]*)(\s+\1\b)+/gi, '$1')

/**
 * Translates a full Arabic product or category name into English.
 * The first dash-separated segment becomes the head noun phrase; the remainder becomes
 * a comma-separated qualifier list after an em dash, which is how B2B parts catalogues
 * conventionally read ("Landing Door Fermator 70 cm — Stainless Steel, Right Opening").
 */
export const toEnglish = (nameAr: string): TranslationResult => {
  const segments = splitSegments(nameAr)
  if (segments.length === 0) return { english: '', unresolved: [] }
  const translated = segments.map(translateSegment)
  const unresolved = translated.flatMap((t) => t.unresolved)

  // Brand dedupe spans the whole name, not one segment, because the source often
  // repeats the maker in a later segment.
  const seenBrands = new Set<string>()
  const parts = translated
    .map((t) => {
      const kept = mergeAdjacentBrands(t.chunks).filter((c) => {
        if (c.kind === 'term') return true
        const key = brandKey(c.text)
        if (!key || !seenBrands.has(key)) { if (key) seenBrands.add(key); return true }
        return false
      })
      return tidy(kept.map((c) => c.text).join(' '))
    })
    .filter((s) => s.length > 0)

  if (parts.length === 0) return { english: '', unresolved }
  const [head, ...rest] = parts
  const english = dedupeAdjacent(tidy(rest.length > 0 ? `${head} — ${rest.join(', ')}` : head))
  return { english, unresolved }
}
