/**
 * Part-type encyclopedia for the chatbot (get_part_knowledge).
 *
 * Static, reviewed content: what each kind of elevator part does, which specs
 * matter, what to ask before recommending one, and how it usually fails.
 * Grounded in the catalog taxonomy (scripts/catalog-import/taxonomy.ts) and the
 * maintenance guides (maintenance-guides.generated.ts).
 *
 * Rules (enforced by part-knowledge.spec.ts):
 *  - no digits anywhere: no prices, no model codes, no setting values;
 *  - `category` is one of the nine taxonomy roots;
 *  - every guide slug exists in MAINTENANCE_GUIDES;
 *  - keys, names and aliases are unique across the whole list.
 *
 * OWNER REVIEWS CONTENT BEFORE MERGE.
 */

export const PART_CATEGORY_ROOTS = [
  'doors',
  'rails-and-frame',
  'machines-and-traction',
  'control-systems',
  'electrical-components',
  'safety-components',
  'cables-and-wiring',
  'cabins-and-fixtures',
  'home-lifts',
] as const;

export type PartCategoryRoot = (typeof PART_CATEGORY_ROOTS)[number];

/** Arabic root names, in taxonomy order (same as CATALOG_CATEGORIES). */
export const PART_CATEGORY_NAMES_AR: Record<PartCategoryRoot, string> = {
  doors: 'الأبواب',
  'rails-and-frame': 'الدلائل والهيكل',
  'machines-and-traction': 'الماكينات والجر',
  'control-systems': 'أنظمة التحكم',
  'electrical-components': 'المكونات الكهربائية',
  'safety-components': 'مكونات الأمان',
  'cables-and-wiring': 'الكابلات والأسلاك',
  'cabins-and-fixtures': 'الكبائن والتجهيزات',
  'home-lifts': 'المصاعد المنزلية',
};

export interface PartKnowledgeEntry {
  /** Stable ASCII kebab-case id the model passes to get_part_knowledge. */
  key: string;
  /** The name a customer sees. */
  nameAr: string;
  /** Egyptian workshop names and English names, 1–4 entries. */
  aliases: string[];
  category: PartCategoryRoot;
  whatItDoes: string;
  keySpecs: string[];
  askBeforeRecommending: string[];
  commonFailures: string[];
  /** Slugs from MAINTENANCE_GUIDES; may be empty. */
  guideSlugs: string[];
}

export const PART_KNOWLEDGE: PartKnowledgeEntry[] = [
  // ───────────────────────────── doors
  {
    key: 'semi-automatic-door',
    nameAr: 'باب نصف أوتوماتيك',
    aliases: ['باب نص أوتوماتيك', 'باب سلايد يدوي', 'semi automatic door'],
    category: 'doors',
    whatItDoes:
      'باب دور بيتفتح يدوياً وبيتقفل ويتأمّن بالكالون، ومعاه غالباً باب كابينة أوتوماتيك. منتشر في العمارات السكنية القديمة والمتوسطة.',
    keySpecs: ['عرض وارتفاع فتحة الباب', 'اتجاه الفتح (يمين أو شمال)', 'نوع التشطيب (دهان أو ستانلس)', 'نوع الكالون المتوافق'],
    askBeforeRecommending: ['مقاس فتحة الباب بالظبط', 'محتاج باب كامل ولا قطعة منه بس', 'صورة للباب الحالي والكالون'],
    commonFailures: ['الباب مش بيتقفل كويس أو بيخبط', 'الكالون مش بيأكد القفل فالمصعد مش بيتحرك', 'تآكل المفصلات أو العجل'],
    guideSlugs: ['أبواب-المصعد', 'أقفال-الأبواب', 'أبواب-المصعد-لا-تغلق'],
  },
  {
    key: 'automatic-door',
    nameAr: 'باب أوتوماتيك',
    aliases: ['باب سنتر', 'باب تلسكوبي', 'automatic door'],
    category: 'doors',
    whatItDoes:
      'باب الكابينة وباب الدور بيتفتحوا ويتقفلوا مع بعض بموتور الباب. فيه نوع بيفتح من النص (سنتر) ونوع بيفتح من جنب (تلسكوبي).',
    keySpecs: ['نوع الفتح: سنتر أو جانبي', 'عرض الفتحة الصافية وارتفاعها', 'عدد الضلف', 'التشطيب والخامة'],
    askBeforeRecommending: ['باب كابينة ولا باب دور ولا الاتنين', 'مقاس الفتحة ونوع الفتح', 'ماركة موتور الباب الموجود'],
    commonFailures: ['الباب بيرجع يفتح قبل ما يقفل', 'غلق عنيف أو متعثر', 'احتكاك في العتبة أو الجلايد'],
    guideSlugs: ['أبواب-المصعد', 'أبواب-المصعد-لا-تغلق'],
  },
  {
    key: 'folding-door',
    nameAr: 'باب فولدنج',
    aliases: ['باب أكورديون', 'باب مطبّق', 'folding door'],
    category: 'doors',
    whatItDoes:
      'باب بيتطبق على نفسه وهو بيتفتح، وبيوفّر مساحة في الفتحات الضيقة. بيتركب غالباً ككابينة أو في المصاعد المنزلية والقديمة.',
    keySpecs: ['عرض الفتحة وارتفاعها', 'عدد الضلف', 'الخامة (ستانلس أو ألومنيوم)', 'يدوي ولا بموتور'],
    askBeforeRecommending: ['مكان الباب: كابينة ولا دور', 'المقاسات بالظبط', 'صورة للمجرى العلوي والسفلي'],
    commonFailures: ['تزنيق الضلف في المجرى', 'تآكل المفصلات أو البكر', 'كونتاكت الباب مش بيأكد الغلق'],
    guideSlugs: ['أبواب-المصعد'],
  },
  {
    key: 'door-operator',
    nameAr: 'موتور الباب',
    aliases: ['أوبريتور الباب', 'مشغّل الباب', 'door operator'],
    category: 'doors',
    whatItDoes:
      'الموتور والتحكم اللي فوق باب الكابينة، وهو اللي بيفتح ويقفل الباب الأوتوماتيك وبيتحكم في سرعته وقوة غلقه.',
    keySpecs: ['نوع الباب اللي بيشغّله (سنتر أو جانبي)', 'عرض الفتحة المناسب ليه', 'نوع التحكم (بانفرتر ولا تقليدي)', 'جهد التغذية حسب اللوحة التعريفية'],
    askBeforeRecommending: ['ماركة المصعد والموتور الحالي', 'صورة اللوحة التعريفية للموتور', 'العطل بيحصل في الفتح ولا الغلق'],
    commonFailures: ['الباب بيتحرك ببطء أو بيقف في النص', 'صوت عالي أو خبط أثناء الحركة', 'سير أو كارتة الموتور'],
    guideSlugs: ['أبواب-المصعد', 'أبواب-المصعد-لا-تغلق'],
  },
  {
    key: 'landing-door-lock',
    nameAr: 'كالون باب الدور',
    aliases: ['كالون', 'قفل الباب', 'door lock', 'interlock'],
    category: 'doors',
    whatItDoes:
      'بيقفل باب الدور ميكانيكياً وبيأكد للوحة كهربائياً إن الباب مقفول، فالمصعد مايتحركش والباب مفتوح. من أهم قطع الأمان في المصعد.',
    keySpecs: ['نوع الباب (نصف أوتوماتيك أو أوتوماتيك)', 'اتجاه التركيب', 'طريقة التوصيل الكهربائي', 'التوافق مع الكامة الموجودة'],
    askBeforeRecommending: ['ماركة الباب أو الكالون الحالي', 'صورة للكالون من الأمام والجنب', 'العطل في دور معيّن ولا كل الأدوار'],
    commonFailures: ['المصعد مش بيتحرك لأن القفل مش متأكد', 'باب الدور بيتفتح والكابينة مش موجودة (خطر — وقف الاستخدام فوراً)', 'تآكل اللسان أو الكونتاكت'],
    guideSlugs: ['أقفال-الأبواب', 'الكامة', 'أبواب-المصعد-لا-تغلق'],
  },
  {
    key: 'door-cam',
    nameAr: 'الكامة',
    aliases: ['كامة الباب', 'retiring cam', 'door cam'],
    category: 'doors',
    whatItDoes:
      'قطعة على الكابينة بتحرّر كالون باب الدور لما الكابينة توصل منطقة الفتح، وبتسيبه يقفل لما تمشي.',
    keySpecs: ['طول الكامة ونوعها (ثابتة أو متحركة بملف)', 'جهد الملف لو متحركة', 'طريقة التثبيت', 'التوافق مع الكالون'],
    askBeforeRecommending: ['ماركة المصعد ونوع الباب', 'صورة للكامة الحالية', 'الباب بيتحرر في كل الأدوار ولا لأ'],
    commonFailures: ['باب الدور مش بيتحرر عند الوصول', 'طرق أو احتكاك عند الأدوار', 'ملف الكامة ضعيف أو محروق'],
    guideSlugs: ['الكامة', 'أقفال-الأبواب'],
  },
  {
    key: 'door-hardware',
    nameAr: 'قطع غيار الأبواب',
    aliases: ['عجل الباب', 'هانجر الباب', 'جلايد الباب', 'عتبة الباب'],
    category: 'doors',
    whatItDoes:
      'القطع الصغيرة اللي بتخلّي الباب يمشي صح: العجل والهانجر فوق، والجلايد في العتبة تحت، وياي أو ثقل الغلق الذاتي.',
    keySpecs: ['اسم القطعة بالظبط (عجل، هانجر، جلايد، عتبة، ياي)', 'المقاس أو القطر', 'نوع الباب اللي هتتركب عليه', 'الخامة'],
    askBeforeRecommending: ['صورة للقطعة القديمة جنب مسطرة', 'ماركة الباب', 'العدد المطلوب'],
    commonFailures: ['صوت أو احتكاك أثناء حركة الباب', 'الباب بيتهز أو بيخرج من المجرى', 'الباب مش بيقفل لوحده'],
    guideSlugs: ['أبواب-المصعد', 'المصعد-يصدر-صوت-عالي'],
  },

  // ───────────────────────────── rails and frame
  {
    key: 'guide-rail',
    nameAr: 'الدلائل',
    aliases: ['سكة المصعد', 'قضبان التوجيه', 'guide rail'],
    category: 'rails-and-frame',
    whatItDoes:
      'قضبان حديد على طول البئر بتوجّه الكابينة والتقل وبتمنع تأرجحهم، وجهاز الباراشوت بيمسك فيها وقت الطوارئ.',
    keySpecs: ['مقاس المقطع (نوع T)', 'تشطيب السطح (مشغول أو مسحوب على البارد)', 'طول القطعة', 'للكابينة ولا للتقل'],
    askBeforeRecommending: ['مقاس الدلائل الموجودة', 'للكابينة ولا التقل', 'تركيب جديد ولا تغيير جزء'],
    commonFailures: ['اهتزاز أثناء الحركة من عدم استقامة أو وصلات', 'تآكل أو صدأ السطح', 'فك في مسامير الوصلات'],
    guideSlugs: ['المصعد-يهتز'],
  },
  {
    key: 'rail-bracket',
    nameAr: 'سبورتينات وفلانشات الدلائل',
    aliases: ['سبورتين', 'كانة الدليل', 'فيشبليت', 'rail bracket'],
    category: 'rails-and-frame',
    whatItDoes:
      'السبورتينات بتثبّت الدلائل في حيطة البئر، والفلانشات (الفيشبليت) بتوصل قطعتين دليل ببعض على نفس الاستقامة.',
    keySpecs: ['مقاس الدليل اللي هتتركب عليه', 'طول الذراع والمسافة من الحيطة', 'نوع التثبيت (خوابير أو لحام)', 'الخامة والتشطيب'],
    askBeforeRecommending: ['مقاس الدلائل', 'المسافة بين الدليل والحيطة', 'عدد الأدوار أو العدد المطلوب'],
    commonFailures: ['اهتزاز بسبب سبورتين مفكوك', 'عدم استقامة عند الوصلات'],
    guideSlugs: ['المصعد-يهتز'],
  },
  {
    key: 'guide-shoe',
    nameAr: 'كراسي الحركة',
    aliases: ['جايد شوز', 'كرسي الحركة', 'guide shoe', 'roller guide'],
    category: 'rails-and-frame',
    whatItDoes:
      'بتمسك الكابينة أو التقل على الدلائل وبتخلّي الحركة ناعمة. فيه نوع انزلاقي بحشوة ونوع بعجل.',
    keySpecs: ['انزلاقي بحشوة ولا بعجل', 'مقاس الدليل', 'للكابينة ولا التقل', 'نوع الحشوة أو قطر العجل'],
    askBeforeRecommending: ['مقاس الدلائل', 'صورة للكرسي الحالي', 'محتاج الكرسي كامل ولا الحشوة بس'],
    commonFailures: ['اهتزاز أو خبط في الكابينة', 'حشوة متآكلة', 'صوت احتكاك أثناء الحركة'],
    guideSlugs: ['المصعد-يهتز', 'المصعد-يصدر-صوت-عالي'],
  },
  {
    key: 'counterweight',
    nameAr: 'التقل',
    aliases: ['الثقل الموازن', 'حديد التقل', 'counterweight'],
    category: 'rails-and-frame',
    whatItDoes:
      'إطار فيه أوزان حديد أو خرسانة بيوازن وزن الكابينة وجزء من الحمولة، فيقلل المجهود على الماكينة والفرامل.',
    keySpecs: ['مقاس الإطار', 'نوع الأوزان وأبعادها', 'مقاس الدليل', 'الوزن المطلوب حسب حساب الفني'],
    askBeforeRecommending: ['إطار كامل ولا أوزان بس', 'أبعاد الأوزان الحالية', 'الموازنة اتحسبت من فني مختص ولا لأ'],
    commonFailures: ['موازنة غلط بتسبب فصل أو سخونة في الماكينة', 'أوزان مفكوكة بتعمل صوت'],
    guideSlugs: ['الجير-بوكس'],
  },

  // ───────────────────────────── machines and traction
  {
    key: 'geared-machine',
    nameAr: 'ماكينة جير',
    aliases: ['ماكينة بجير بوكس', 'ماكينة تروس', 'geared machine'],
    category: 'machines-and-traction',
    whatItDoes:
      'ماكينة الجر التقليدية: موتور بيلف علبة تروس (جير بوكس) بتحرّك طارة الجر اللي عليها الحبال. محتاجة زيت وصيانة دورية.',
    keySpecs: ['الحمولة والسرعة المصممة', 'نسبة التخفيض', 'قطر الطارة وعدد المجاري', 'قدرة الموتور ونوع الفرامل'],
    askBeforeRecommending: ['صورة اللوحة التعريفية للماكينة', 'حمولة المصعد وعدد الأدوار', 'تغيير كامل ولا صيانة'],
    commonFailures: ['صوت طحن أو اهتزاز', 'تسريب زيت', 'تآكل التروس أو الطارة'],
    guideSlugs: ['الجير-بوكس', 'المصعد-يصدر-صوت-عالي', 'المصعد-يهتز'],
  },
  {
    key: 'gearless-machine',
    nameAr: 'ماكينة جيرلس',
    aliases: ['ماكينة مغناطيس دائم', 'ماكينة بدون جير', 'gearless machine'],
    category: 'machines-and-traction',
    whatItDoes:
      'ماكينة جر من غير تروس، الطارة على عمود الموتور مباشرة. أهدى وأوفر في الكهرباء ومش محتاجة زيت جير، وبتشتغل لازم بانفرتر وانكودر.',
    keySpecs: ['الحمولة والسرعة', 'قطر الطارة وعدد المجاري', 'نوع الانكودر المطلوب', 'تتركب في غرفة ماكينة ولا من غير غرفة'],
    askBeforeRecommending: ['صورة اللوحة التعريفية', 'نوع الانفرتر الموجود', 'حمولة المصعد وعدد الأدوار'],
    commonFailures: ['أخطاء انكودر على الانفرتر', 'صوت من الرولمان', 'مشاكل في الفرامل'],
    guideSlugs: ['محرك-المصعد', 'الانفرتر', 'فرامل-المصعد'],
  },
  {
    key: 'elevator-motor',
    nameAr: 'محرك المصعد',
    aliases: ['موتور المصعد', 'موتور الماكينة', 'traction motor'],
    category: 'machines-and-traction',
    whatItDoes:
      'الموتور الكهربائي اللي بيدوّر الماكينة. ممكن يكون سرعتين أو بيشتغل بانفرتر، وجواه حماية حرارية.',
    keySpecs: ['القدرة والتيار من اللوحة التعريفية', 'عدد السرعات أو التشغيل بانفرتر', 'طريقة التوصيل', 'مقاس العمود والفلانشة'],
    askBeforeRecommending: ['صورة اللوحة التعريفية للموتور', 'ماركة الماكينة', 'العطل: سخونة ولا صوت ولا مش بيدور'],
    commonFailures: ['الحماية الحرارية بتفصل', 'سخونة أو صوت غير طبيعي', 'مش بيتحرك رغم أمر التشغيل'],
    guideSlugs: ['محرك-المصعد', 'الأوفرلود'],
  },
  {
    key: 'machine-brake',
    nameAr: 'فرامل الماكينة',
    aliases: ['فرامل المصعد', 'ملف الفرامل', 'brake'],
    category: 'machines-and-traction',
    whatItDoes:
      'بتمسك الماكينة والكابينة واقفة، وبتتفتح بملف كهربائي وقت الحركة بس. أي خلل فيها خطر على الركاب.',
    keySpecs: ['نوع الفرامل (فكين أو قرص)', 'جهد الملف', 'مقاس التيل', 'متوافقة مع أي ماكينة'],
    askBeforeRecommending: ['ماركة الماكينة وصورة الفرامل', 'محتاج الفرامل كاملة ولا ملف أو تيل', 'فيه حركة بعد الوقوف؟ (لو أيوه وقف المصعد فوراً)'],
    commonFailures: ['الكابينة بتتحرك بعد الوقوف (خطر)', 'خطأ مراقبة الفرامل', 'سخونة أو احتكاك التيل'],
    guideSlugs: ['فرامل-المصعد'],
  },
  {
    key: 'traction-sheave',
    nameAr: 'طارات وبكر',
    aliases: ['طارة الجر', 'بكرة الانحراف', 'sheave', 'pulley'],
    category: 'machines-and-traction',
    whatItDoes:
      'طارة الجر بتنقل حركة الماكينة للحبال بالاحتكاك، وبكر الانحراف بيوجّه الحبال للكابينة أو التقل.',
    keySpecs: ['القطر', 'عدد المجاري وشكلها', 'مقاس الحبل المناسب', 'مقاس العمود'],
    askBeforeRecommending: ['قطر الطارة وعدد المجاري', 'مقاس الحبال', 'ماركة الماكينة'],
    commonFailures: ['تآكل المجاري فالحبل بيزحلق', 'صوت من الرولمان'],
    guideSlugs: ['الجير-بوكس'],
  },
  {
    key: 'steel-wire-rope',
    nameAr: 'حبال الصلب',
    aliases: ['حبال الجر', 'واير المصعد', 'wire rope', 'شداد الحبل'],
    category: 'machines-and-traction',
    whatItDoes:
      'الحبال اللي شايلة الكابينة والتقل على طارة الجر، ومعاها رؤوس الحبال والشدادات والكلبسات اللي بتثبتها وتظبط شدها.',
    keySpecs: ['قطر الحبل', 'تركيب الحبل ونوع القلب', 'الطول المطلوب', 'عدد الحبال'],
    askBeforeRecommending: ['قطر الحبال الحالية وعددها', 'ارتفاع البئر أو الطول المطلوب', 'محتاج حبال بس ولا شدادات كمان'],
    commonFailures: ['تآكل أو تقطع في الأسلاك', 'اختلاف الشد بين الحبال', 'صدأ'],
    guideSlugs: ['الجير-بوكس'],
  },
  {
    key: 'hydraulic-unit',
    nameAr: 'وحدة هيدروليك',
    aliases: ['باور يونت', 'مكبس المصعد', 'hydraulic power unit'],
    category: 'machines-and-traction',
    whatItDoes:
      'في المصعد الهيدروليك: موتور وطلمبة وتنك زيت وبلوك صمامات بيدفعوا الزيت للمكبس عشان يرفع الكابينة. منتشر في المصاعد المنزلية والمسافات القصيرة.',
    keySpecs: ['الحمولة والمشوار', 'قدرة الموتور', 'حجم التنك', 'نوع بلوك الصمامات'],
    askBeforeRecommending: ['صورة اللوحة التعريفية', 'الحمولة وعدد الأدوار', 'العطل: تسريب ولا نزول ولا مش بيطلع'],
    commonFailures: ['تسريب زيت', 'الكابينة بتنزل لوحدها ببطء', 'سخونة الزيت'],
    guideSlugs: ['المصعد-لا-يتحرك'],
  },
  {
    key: 'lubricants',
    nameAr: 'زيوت وشحوم',
    aliases: ['زيت الجير', 'زيت الدلائل', 'شحم', 'lubricant'],
    category: 'machines-and-traction',
    whatItDoes:
      'زيت علبة التروس في ماكينات الجير، وزيت الدلائل، والشحوم للرولمان والأجزاء المتحركة. النوع لازم يطابق تعليمات الصانع.',
    keySpecs: ['الاستخدام (جير، دلائل، رولمان)', 'درجة اللزوجة حسب الصانع', 'الكمية أو حجم العبوة'],
    askBeforeRecommending: ['هتستخدمه في إيه بالظبط', 'ماركة الماكينة وتوصية الصانع', 'الكمية المطلوبة'],
    commonFailures: ['زيت قديم أو ناقص بيزوّد الصوت والسخونة', 'زيت غلط بيأثر على التروس'],
    guideSlugs: ['الجير-بوكس', 'اشتراطات-الصيانة'],
  },

  // ───────────────────────────── control systems
  {
    key: 'control-panel',
    nameAr: 'لوحة الكنترول',
    aliases: ['دولاب التحكم', 'لوحة التحكم', 'control panel'],
    category: 'control-systems',
    whatItDoes:
      'عقل المصعد: فيها كارتة التشغيل والكونتاكتورات والحمايات ودوائر الأمان، وبتنفّذ الطلبات وبتتحكم في الماكينة والأبواب.',
    keySpecs: ['عدد الأدوار (المحطات)', 'نوع الماكينة (جير أو جيرلس أو هيدروليك)', 'نوع التشغيل (سرعتين أو انفرتر)', 'قدرة الموتور'],
    askBeforeRecommending: ['عدد الأدوار ونوع الماكينة وقدرتها', 'لوحة كاملة ولا قطعة جواها', 'نوع الأبواب'],
    commonFailures: ['المصعد مش بيستجيب للطلبات', 'فصل حمايات متكرر', 'أعطال متقطعة في التحكم'],
    guideSlugs: ['كارتة-التشغيل', 'دوائر-الجهد', 'المصعد-لا-يتحرك'],
  },
  {
    key: 'control-card',
    nameAr: 'كارتة التشغيل',
    aliases: ['البوردة', 'الكارتة الرئيسية', 'main board'],
    category: 'control-systems',
    whatItDoes:
      'الكارتة الإلكترونية الرئيسية في اللوحة، بتقرا الطلبات والحساسات وبتدي الأوامر. قبل تغييرها لازم تتقري حالتها وأكوادها.',
    keySpecs: ['الماركة والإصدار', 'عدد المحطات المدعومة', 'نوع الاتصال مع الكابينة', 'التوافق مع الانفرتر'],
    askBeforeRecommending: ['صورة للكارتة الحالية وملصقها', 'كود العطل الظاهر', 'الأعراض بالتفصيل'],
    commonFailures: ['طلبات مش بتتنفذ', 'رسالة خطأ في التحكم أو الاتصال', 'توقف متقطع'],
    guideSlugs: ['كارتة-التشغيل', 'المصعد-لا-يتحرك'],
  },
  {
    key: 'inverter',
    nameAr: 'الانفرتر',
    aliases: ['الدرايف', 'مغيّر السرعة', 'inverter', 'انكودر'],
    category: 'control-systems',
    whatItDoes:
      'بيتحكم في سرعة الموتور وتسارعه وتباطؤه فالحركة تبقى ناعمة والوقوف مظبوط. في الجيرلس بيشتغل مع الانكودر اللي بيقيس سرعة الموتور وموضعه.',
    keySpecs: ['القدرة المناسبة للموتور', 'نوع الموتور (عادي أو مغناطيس دائم)', 'نوع الانكودر المدعوم', 'جهد التغذية'],
    askBeforeRecommending: ['قدرة الموتور ونوعه', 'كود العطل الظاهر على الانفرتر', 'ماركة اللوحة'],
    commonFailures: ['كود عطل على الانفرتر', 'توقف أثناء التسارع أو التباطؤ', 'خطأ انكودر أو سرعة'],
    guideSlugs: ['الانفرتر', 'المصعد-يهتز'],
  },
  {
    key: 'rescue-device',
    nameAr: 'جهاز الإنقاذ الآلي',
    aliases: ['رسكيو', 'ARD', 'UPS المصعد'],
    category: 'control-systems',
    whatItDoes:
      'لما الكهرباء تقطع، بيحرّك الكابينة ببطء لأقرب دور ويفتح الباب عشان الركاب يخرجوا. بيشمل كمان إضاءة وجرس الطوارئ.',
    keySpecs: ['القدرة المناسبة للموتور', 'نوع اللوحة والانفرتر', 'نوع البطاريات', 'مدة التشغيل حسب الصانع'],
    askBeforeRecommending: ['قدرة الموتور ونوع اللوحة', 'تركيب جديد ولا بديل', 'فيه إنذار أو عطل ظاهر'],
    commonFailures: ['بطاريات ضعيفة', 'مش بيشتغل وقت انقطاع الكهرباء'],
    guideSlugs: ['المصعد-يقف-بين-الأدوار'],
  },

  // ───────────────────────────── electrical components
  {
    key: 'contactor',
    nameAr: 'الكونتاكتور',
    aliases: ['كونتاكتور', 'contactor'],
    category: 'electrical-components',
    whatItDoes:
      'مفتاح كهربائي كبير بيوصل ويفصل تيار الموتور بأمر من اللوحة. في المصعد بيبقى فيه أكتر من واحد للاتجاه والسرعة.',
    keySpecs: ['جهد الملف', 'تيار التشغيل', 'عدد التلامسات المساعدة', 'مقاس التثبيت'],
    askBeforeRecommending: ['صورة الكونتاكتور وملصقه', 'جهد الملف', 'مكانه في اللوحة'],
    commonFailures: ['مش بيستجيب للأمر', 'طنين أو ثرثرة', 'تلامسات محروقة'],
    guideSlugs: ['الكونتاكتور'],
  },
  {
    key: 'circuit-breaker',
    nameAr: 'قاطع التيار',
    aliases: ['بريكر', 'سكينة', 'MCB', 'circuit breaker'],
    category: 'electrical-components',
    whatItDoes: 'بيحمي الدائرة من زيادة التيار والقصر بفصلها. اختيار البديل بيعتمد على الدائرة مش على الرقم القديم بس.',
    keySpecs: ['التيار المقنن', 'عدد الأقطاب', 'منحنى الفصل', 'سعة القطع'],
    askBeforeRecommending: ['صورة القاطع وبياناته', 'الدائرة اللي بيحميها', 'بيفصل امتى بالظبط'],
    commonFailures: ['فصل عند البدء أو بعد مدة', 'سخونة أو تغير لون الأطراف'],
    guideSlugs: ['قاطع-التيار'],
  },
  {
    key: 'relay',
    nameAr: 'الريلاي',
    aliases: ['ريليه', 'relay'],
    category: 'electrical-components',
    whatItDoes: 'مفتاح صغير بملف بيستخدم في دوائر التحكم والإشارات جوه اللوحة.',
    keySpecs: ['جهد الملف', 'عدد التلامسات ونوعها', 'نوع القاعدة'],
    askBeforeRecommending: ['صورة الريلاي والقاعدة', 'جهد الملف', 'مكانه في اللوحة'],
    commonFailures: ['الخرج مش بيستجيب للأمر', 'استجابة متقطعة', 'سخونة أو تلف القاعدة'],
    guideSlugs: ['الريلاي'],
  },
  {
    key: 'overload-relay',
    nameAr: 'الأوفرلود',
    aliases: ['أوفرلود حراري', 'overload relay'],
    category: 'electrical-components',
    whatItDoes:
      'بيحمي الموتور من زيادة التيار والسخونة بفصل التشغيل. مش هو حساس وزن الركاب — ده جهاز تاني خالص.',
    keySpecs: ['مدى ضبط التيار', 'فئة الفصل', 'التوافق مع الكونتاكتور', 'مكانه في الدائرة'],
    askBeforeRecommending: ['صورة الأوفرلود وبياناته', 'بيانات الموتور', 'بيفصل امتى'],
    commonFailures: ['فصل متكرر بعد التشغيل', 'إنذار حراري'],
    guideSlugs: ['الأوفرلود'],
  },
  {
    key: 'transformer',
    nameAr: 'المحول',
    aliases: ['ترانس', 'محول التحكم', 'transformer'],
    category: 'electrical-components',
    whatItDoes: 'بيحوّل جهد التغذية لجهود التحكم اللي محتاجاها اللوحة والفرامل والأبواب.',
    keySpecs: ['جهد الدخل', 'جهود الخرج', 'القدرة'],
    askBeforeRecommending: ['صورة ملصق المحول', 'الجهود المطلوبة', 'الأحمال اللي عليه'],
    commonFailures: ['خرج غايب أو ضعيف', 'سخونة أو ريحة'],
    guideSlugs: ['المحول', 'دوائر-الجهد'],
  },
  {
    key: 'rectifier-bridge',
    nameAr: 'البريدج',
    aliases: ['المقوّم', 'بريدج دايود', 'bridge rectifier'],
    category: 'electrical-components',
    whatItDoes: 'بيحوّل التيار المتردد لتيار مستمر لدوائر زي ملف الفرامل والكامة.',
    keySpecs: ['التيار المقنن', 'جهد التحمل', 'طريقة التثبيت'],
    askBeforeRecommending: ['صورة البريدج', 'الدائرة اللي بيغذيها', 'الفيوز بيتحرق؟'],
    commonFailures: ['فقد خرج التيار المستمر', 'احتراق فيوز الدائرة', 'سخونة'],
    guideSlugs: ['البريدج'],
  },
  {
    key: 'phase-monitor',
    nameAr: 'مراقب الفازات',
    aliases: ['فاز سيكونس', 'phase monitor'],
    category: 'electrical-components',
    whatItDoes:
      'بيراقب ترتيب الفازات وفقدها وعدم اتزانها، ويمنع التشغيل لو فيه مشكلة عشان يحمي الموتور ويمنع الحركة في الاتجاه الغلط.',
    keySpecs: ['جهد التشغيل', 'الوظائف (ترتيب، فقد، اتزان)', 'طريقة التثبيت'],
    askBeforeRecommending: ['صورة الجهاز', 'حصلت أعمال كهرباء قريب؟', 'الإنذار الظاهر'],
    commonFailures: ['إنذار فقد أو ترتيب فازات', 'منع التشغيل بعد تغيير في الكهرباء'],
    guideSlugs: ['الفاز-سيكونز'],
  },
  {
    key: 'battery',
    nameAr: 'بطاريات وشواحن',
    aliases: ['بطارية الطوارئ', 'شاحن البطارية', 'battery'],
    category: 'electrical-components',
    whatItDoes: 'بطاريات جهاز الإنقاذ وإضاءة وجرس الطوارئ، والشاحن اللي بيحافظ عليها مشحونة.',
    keySpecs: ['الجهد والسعة', 'المقاس', 'نوع البطارية'],
    askBeforeRecommending: ['صورة ملصق البطارية القديمة', 'الجهاز اللي بتغذيه', 'العدد المطلوب'],
    commonFailures: ['البطارية مش شايلة شحن', 'الشاحن مش بيشحن'],
    guideSlugs: ['المصعد-يقف-بين-الأدوار'],
  },

  // ───────────────────────────── safety components
  {
    key: 'overspeed-governor',
    nameAr: 'منظم السرعة',
    aliases: ['الجفرنير', 'جفرنور', 'governor'],
    category: 'safety-components',
    whatItDoes:
      'بيراقب سرعة الكابينة بحبل خاص، ولو زادت عن الحد بيفصل الدائرة ويشغّل الباراشوت. ضبطه ومعايرته للمختص بس.',
    keySpecs: ['السرعة المقننة للمصعد', 'قطر البكرة والحبل', 'اتجاه العمل', 'نوع جهاز الشد'],
    askBeforeRecommending: ['سرعة المصعد', 'صورة المنظم وبياناته', 'حصل تفعيل للباراشوت؟'],
    commonFailures: ['تفعيل الباراشوت', 'فصل مفتاح المنظم أو جهاز الشد', 'ارتخاء أو تلف الحبل'],
    guideSlugs: ['منظم-السرعة'],
  },
  {
    key: 'safety-gear',
    nameAr: 'الباراشوت',
    aliases: ['جهاز الإمساك', 'براشوت', 'safety gear'],
    category: 'safety-components',
    whatItDoes: 'جهاز تحت الكابينة بيمسك في الدلائل ويوقفها لو منظم السرعة شغّله. تفعيله معناه إن فيه مشكلة لازم تتشخص.',
    keySpecs: ['تدريجي ولا لحظي حسب السرعة', 'مقاس الدليل', 'الحمولة المسموحة'],
    askBeforeRecommending: ['سرعة المصعد وحمولته', 'مقاس الدلائل', 'صورة الجهاز'],
    commonFailures: ['تفعيل غير متوقع', 'تآكل الفكوك'],
    guideSlugs: ['منظم-السرعة'],
  },
  {
    key: 'photocell-light-curtain',
    nameAr: 'الفوتوسيل والستارة الضوئية',
    aliases: ['فوتوسيل', 'ستارة ضوئية', 'light curtain'],
    category: 'safety-components',
    whatItDoes: 'بتحس بأي حد أو حاجة في فتحة الباب وتمنع الباب يقفل عليه.',
    keySpecs: ['الطول المناسب لارتفاع الباب', 'جهد التشغيل', 'نوع الخرج', 'فوتوسيل نقطة ولا ستارة كاملة'],
    askBeforeRecommending: ['ارتفاع الباب', 'نوع موتور الباب', 'صورة الموجود'],
    commonFailures: ['الباب بيرجع يفتح من غير سبب', 'الباب مش بيحس بالعائق'],
    guideSlugs: ['أبواب-المصعد-لا-تغلق'],
  },
  {
    key: 'limit-switch',
    nameAr: 'نهاية المشوار',
    aliases: ['ليمت سويتش', 'مفتاح نهاية', 'limit switch'],
    category: 'safety-components',
    whatItDoes: 'مفاتيح فوق وتحت في البئر بتوقف المصعد لو عدّى آخر دور، وبعضها بيبطّأ الحركة قبل النهاية.',
    keySpecs: ['نوع الذراع أو البكرة', 'عدد التلامسات', 'درجة الحماية'],
    askBeforeRecommending: ['صورة المفتاح', 'مكانه في البئر', 'العطل الظاهر'],
    commonFailures: ['خطأ حد حركة', 'المصعد بيعدّي الدور الأخير'],
    guideSlugs: ['حساسات-المصعد'],
  },
  {
    key: 'magnetic-switch',
    nameAr: 'المفاتيح المغناطيسية',
    aliases: ['سويتش مغناطيسي', 'حساس التسوية', 'magnetic switch'],
    category: 'safety-components',
    whatItDoes: 'حساسات على الكابينة بتقرا مغناطيس في البئر عشان تعرف الموضع وتظبط الوقوف على مستوى الدور.',
    keySpecs: ['نوع الحساس (عادي مفتوح أو مقفول، ثنائي الاستقرار)', 'جهد التشغيل', 'طريقة التثبيت'],
    askBeforeRecommending: ['صورة الحساس', 'ماركة اللوحة', 'المشكلة في الوقوف ولا في العد'],
    commonFailures: ['وقوف أعلى أو أوطى من الدور', 'خطأ موضع أو منطقة باب'],
    guideSlugs: ['حساسات-المصعد'],
  },
  {
    key: 'buffer',
    nameAr: 'مخمّد الحفرة',
    aliases: ['بافر', 'سوستة الحفرة', 'buffer'],
    category: 'safety-components',
    whatItDoes: 'في قاع البئر تحت الكابينة والتقل، بيمتص الصدمة لو عدّوا آخر نقطة. فيه نوع بسوستة ونوع زيت.',
    keySpecs: ['نوع المخمد (سوستة أو زيت أو بولي يوريثان)', 'السرعة والحمولة المناسبة', 'الارتفاع'],
    askBeforeRecommending: ['سرعة المصعد وحمولته', 'للكابينة ولا التقل', 'صورة الموجود'],
    commonFailures: ['تسريب زيت المخمد', 'تلف السوستة أو الكاوتش'],
    guideSlugs: ['اشتراطات-الصيانة'],
  },
  {
    key: 'load-weighing-device',
    nameAr: 'حساس الحمولة',
    aliases: ['لود سيل', 'حساس الوزن', 'load weighing'],
    category: 'safety-components',
    whatItDoes: 'بيقيس وزن الركاب في الكابينة ويمنع الحركة ويشغّل إنذار لو الحمولة زادت عن المسموح.',
    keySpecs: ['نوع الحساس ومكان تركيبه', 'الحمولة المقننة للمصعد', 'نوع الخرج للوحة'],
    askBeforeRecommending: ['حمولة المصعد', 'مكان الحساس الحالي', 'الإنذار بيطلع امتى'],
    commonFailures: ['إنذار زيادة حمولة والكابينة فاضية', 'مش بيدي إنذار خالص'],
    guideSlugs: ['إرشادات-استخدام-المصعد'],
  },

  // ───────────────────────────── cables and wiring
  {
    key: 'travelling-cable',
    nameAr: 'الكابل المرن',
    aliases: ['كابل الكابينة', 'فلات كابل', 'travelling cable'],
    category: 'cables-and-wiring',
    whatItDoes: 'الكابل اللي بيوصل الكابينة باللوحة وبيتحرك معاها طول المشوار، شايل الإشارات والتغذية.',
    keySpecs: ['عدد الأسلاك', 'مقطع السلك', 'مفلطح ولا مدور', 'الطول'],
    askBeforeRecommending: ['عدد الأسلاك المطلوب', 'ارتفاع البئر', 'نوع اللوحة'],
    commonFailures: ['أعطال بتتغير حسب مكان الكابينة', 'قطع في سلك من الحركة'],
    guideSlugs: ['دوائر-الجهد'],
  },
  {
    key: 'wires',
    nameAr: 'أسلاك ولفات',
    aliases: ['سلك', 'لفة سلك', 'wire'],
    category: 'cables-and-wiring',
    whatItDoes: 'أسلاك التوصيل للبئر واللوحة والأدوار.',
    keySpecs: ['مقطع السلك', 'عدد الأطراف', 'الطول أو حجم اللفة', 'نوع العزل'],
    askBeforeRecommending: ['الاستخدام', 'المقطع المطلوب', 'الطول'],
    commonFailures: ['عزل تالف', 'توصيلات سايبة'],
    guideSlugs: ['دوائر-الجهد'],
  },
  {
    key: 'terminals-trunking',
    nameAr: 'روزتات وترنكات',
    aliases: ['روزتة', 'ترنك', 'terminal block'],
    category: 'cables-and-wiring',
    whatItDoes: 'الروزتات بتنظّم توصيل الأسلاك في اللوحة والبئر، والترنكات مجاري بتحمي الأسلاك.',
    keySpecs: ['مقطع السلك المناسب', 'نوع التثبيت', 'المقاس'],
    askBeforeRecommending: ['الاستخدام', 'المقاس', 'العدد'],
    commonFailures: ['توصيل سايب بيعمل أعطال متقطعة', 'سخونة في روزتة'],
    guideSlugs: ['دوائر-الجهد'],
  },

  // ───────────────────────────── cabins and fixtures
  {
    key: 'cabin',
    nameAr: 'كابينة ركاب',
    aliases: ['كابينة ديكورية', 'كابينة بانوراما', 'passenger cabin'],
    category: 'cabins-and-fixtures',
    whatItDoes:
      'جسم الكابينة اللي الركاب بيركبوا فيه: الحيطان والسقف والأرضية والتشطيبات. ممكن تكون عادية أو ديكورية أو بانوراما بزجاج. تقدر تصمم كابينتك في مصمم الكبائن على الموقع.',
    keySpecs: ['المقاسات الداخلية', 'الحمولة وعدد الركاب', 'الخامات والتشطيب', 'نوع الباب ومكانه'],
    askBeforeRecommending: ['مقاسات البئر أو الكابينة الحالية', 'الحمولة المطلوبة', 'الذوق والخامات المفضلة'],
    commonFailures: ['تلف التشطيب', 'اهتزاز أو صوت من التثبيت'],
    guideSlugs: ['إرشادات-استخدام-المصعد'],
  },
  {
    key: 'freight-cabin',
    nameAr: 'كابينة بضائع',
    aliases: ['كابينة حمولة', 'مصعد بضائع', 'freight cabin'],
    category: 'cabins-and-fixtures',
    whatItDoes: 'كابينة متينة للبضائع أو الحمولات التقيلة، بأرضية وحيطان مقاومة للخبط.',
    keySpecs: ['الحمولة المطلوبة', 'المقاسات', 'سُمك وخامة الأرضية', 'نوع الباب'],
    askBeforeRecommending: ['نوع البضاعة ووزنها', 'مقاسات البئر', 'طريقة التحميل'],
    commonFailures: ['تلف الأرضية من الأحمال', 'خبط في الحيطان'],
    guideSlugs: [],
  },
  {
    key: 'cabin-flooring',
    nameAr: 'أرضية الكابينة',
    aliases: ['أرضية المصعد', 'cabin floor'],
    category: 'cabins-and-fixtures',
    whatItDoes: 'تشطيب أرضية الكابينة (رخام أو جرانيت أو فينيل أو صاج مضلع).',
    keySpecs: ['المقاس', 'الخامة', 'السُمك والوزن'],
    askBeforeRecommending: ['مقاس الكابينة', 'الخامة المطلوبة', 'مصعد ركاب ولا بضائع'],
    commonFailures: ['تكسير أو تآكل', 'زيادة وزن بتأثر على الموازنة'],
    guideSlugs: [],
  },
  {
    key: 'cop-and-lop',
    nameAr: 'لوحة الطلبات',
    aliases: ['بوتونيرة', 'زراير المصعد', 'مبيّن الأدوار', 'COP'],
    category: 'cabins-and-fixtures',
    whatItDoes:
      'لوحة الأزرار جوه الكابينة وأزرار الاستدعاء على الأدوار، ومعاها المبيّنات اللي بتعرض الدور والاتجاه.',
    keySpecs: ['عدد الأدوار', 'نوع المبيّن (نقط أو شاشة)', 'نوع الاتصال مع اللوحة', 'الخامة والتشطيب'],
    askBeforeRecommending: ['عدد الأدوار', 'ماركة اللوحة ونوع الاتصال', 'لوحة كاملة ولا زرار واحد'],
    commonFailures: ['زرار مش بيسجل الطلب', 'المبيّن مش بيتغير', 'أزرار كتير واقفة مرة واحدة'],
    guideSlugs: ['لوحة-الطلبات'],
  },
  {
    key: 'access-control',
    nameAr: 'أنظمة التحكم بالدخول',
    aliases: ['كارت المصعد', 'قارئ الكروت', 'access control'],
    category: 'cabins-and-fixtures',
    whatItDoes: 'بتقصر استخدام المصعد أو أدوار معينة على اللي معاهم كارت أو كود.',
    keySpecs: ['نوع الكروت', 'عدد الأدوار المتحكم فيها', 'طريقة الربط مع اللوحة'],
    askBeforeRecommending: ['عدد الأدوار', 'ماركة اللوحة', 'نوع الاستخدام (سكني أو إداري)'],
    commonFailures: ['الكارت مش بيتقري', 'مشكلة ربط مع اللوحة'],
    guideSlugs: ['لوحة-الطلبات'],
  },
  {
    key: 'cabin-accessories',
    nameAr: 'ملحقات الكابينة',
    aliases: ['مراية المصعد', 'هاند ريل', 'مروحة الكابينة', 'إضاءة الكابينة'],
    category: 'cabins-and-fixtures',
    whatItDoes: 'المراية والدرابزين والمروحة والإضاءة والإنتركم وباقي تجهيزات الكابينة.',
    keySpecs: ['اسم القطعة', 'المقاس', 'الخامة', 'جهد التشغيل للكهربائي منها'],
    askBeforeRecommending: ['القطعة المطلوبة بالظبط', 'مقاس الكابينة', 'صورة للمكان'],
    commonFailures: ['إضاءة أو مروحة واقفة', 'تلف التشطيب'],
    guideSlugs: ['إرشادات-استخدام-المصعد'],
  },

  // ───────────────────────────── home lifts
  {
    key: 'home-lift',
    nameAr: 'مصعد منزلي',
    aliases: ['هوم ليفت', 'أسانسير فيلا', 'home lift'],
    category: 'home-lifts',
    whatItDoes:
      'مصعد صغير للفلل والبيوت، غالباً هيدروليك أو بماكينة صغيرة، وبيحتاج مساحة وحفرة أقل من المصعد العادي.',
    keySpecs: ['عدد الأدوار', 'المساحة المتاحة للبئر', 'الحمولة', 'فيه حفرة ولا لأ'],
    askBeforeRecommending: ['عدد الأدوار والمساحة المتاحة', 'فيه بئر جاهز ولا لأ', 'هتحتاج تركيب؟ (احجز معاينة)'],
    commonFailures: ['تسريب في الوحدة الهيدروليك', 'أبواب مش بتقفل'],
    guideSlugs: ['اشتراطات-الصيانة'],
  },
];

/** What the system prompt carries: one short line per entry, never the full entry. */
export const PART_KNOWLEDGE_INDEX =
  '## موسوعة أنواع القطع (التفاصيل بأداة get_part_knowledge والـ key)\n' +
  PART_KNOWLEDGE.map((e) => `- ${e.key}: ${e.nameAr} (${e.aliases.join('، ')})`).join('\n');

/** Folds the spelling variants customers and the model actually type. */
export function normalizePartName(s: string): string {
  return s
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[\u064B-\u0652\u0640]/g, '') // tashkeel + tatweel
    .replace(/[أإآ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/ة/g, 'ه')
    .replace(/[-_]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

const withoutArticle = (s: string) =>
  s
    .split(' ')
    .map((w) => (w.startsWith('ال') && w.length > 3 ? w.slice(2) : w))
    .join(' ');

const LOOKUP = new Map<string, PartKnowledgeEntry>();
for (const entry of PART_KNOWLEDGE) {
  for (const name of [entry.key, entry.nameAr, ...entry.aliases]) {
    const n = normalizePartName(name);
    for (const k of [n, withoutArticle(n)]) if (!LOOKUP.has(k)) LOOKUP.set(k, entry);
  }
}

/** By key, Arabic name or alias; null when unknown (the tool then says so instead of guessing). */
export function findPartKnowledge(type: unknown): PartKnowledgeEntry | null {
  if (typeof type !== 'string' || !type.trim()) return null;
  const n = normalizePartName(type.slice(0, 100));
  return LOOKUP.get(n) ?? LOOKUP.get(withoutArticle(n)) ?? null;
}
