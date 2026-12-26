// From a complaint to its cause, one question at a time: what to look at, why it matters, and where the answer leads.
// Every question can be answered by looking or measuring; none asks to bridge or bypass anything. Pure data.
import type { WantKey } from './buy'
import type { PlaceKey } from './places'

export type TreeStep = {
  id: string
  askAr: string
  /** How to find the answer. */
  howAr: string
  /** What the answer tells you. */
  whyAr: string
  place?: PlaceKey
  /** Pieces of the elevator model to light up. */
  nodes?: string[]
  yes: string
  no: string
}
export type TreeEnd = { id: string; titleAr: string; textAr: string; slug?: string; to?: 'fault-codes'; stop?: boolean; place?: PlaceKey; nodes?: string[]; /** The parts to buy once it is proven (buy.ts). */ buy?: WantKey[] }
export type SymptomTree = { start: string; steps: TreeStep[]; ends: TreeEnd[] }

export const SYMPTOM_TREES: Record<string, SymptomTree> = {
  'المصعد-لا-يتحرك': {
    start: 'people',
    steps: [
      { id: 'people', askAr: 'هل يوجد أحد داخل الكابينة؟', howAr: 'نادِ من عند الباب، أو استخدم سماعة الكابينة.', whyAr: 'الركاب قبل التشخيص دائمًا.', place: 'car', nodes: ['cabin'], yes: 'rescue', no: 'screen' },
      { id: 'screen', askAr: 'هل شاشة الكارت مضيئة؟', howAr: 'انظر إلى الكارت داخل لوحة التحكم.', whyAr: 'كارت بدون كهرباء لا يعرض كودًا ولا ينفذ أمرًا.', place: 'panel', nodes: ['card'], yes: 'code', no: 'phases' },
      { id: 'phases', askAr: 'هل الفازات الثلاثة موجودة على المفتاح الرئيسي؟', howAr: 'قِس بين كل فازتين على خرج المفتاح.', whyAr: 'يفصل بين مشكلة المبنى ومشكلة اللوحة.', place: 'machine-room', nodes: ['mains'], yes: 'supply', no: 'building' },
      { id: 'code', askAr: 'هل يوجد كود عطل على الشاشة؟', howAr: 'صوّره قبل أن تفصل الكهرباء.', whyAr: 'الكود يختصر الطريق: يقول أي مدخل غائب.', place: 'panel', nodes: ['card'], yes: 'lookup', no: 'chain' },
      { id: 'chain', askAr: 'هل لمبات الأمان مضيئة كلها: استوب، وباب، وكالون؟', howAr: 'راقب لمبات المداخل بالترتيب.', whyAr: 'أول لمبة مطفأة هي منطقة العطل.', place: 'panel', nodes: ['card'], yes: 'call', no: 'open' },
      { id: 'call', askAr: 'اطلب دورًا: هل أضاء الزر؟', howAr: 'اضغط زر دور آخر وراقب إضاءته.', whyAr: 'الإضاءة رد من الكارت بأن الطلب وصل.', place: 'car', nodes: ['cop'], yes: 'pull', no: 'buttons' },
      { id: 'pull', askAr: 'هل سحب كونتاكتور الاتجاه أو عمل الانفرتر؟', howAr: 'استمع للتكة، وانظر إلى شاشة الانفرتر.', whyAr: 'يفصل بين قرار الكارت وتنفيذه.', place: 'panel', nodes: ['contactor', 'inverter'], yes: 'brake', no: 'output' },
      { id: 'brake', askAr: 'هل فتحت الفرامل؟', howAr: 'راقب الذراعين لحظة الأمر من مكان آمن.', whyAr: 'المحرك لا يدور ضد فرامل مغلقة.', place: 'machine-room', nodes: ['brake'], yes: 'hum', no: 'brakeOff' },
      { id: 'hum', askAr: 'هل المحرك يزن ولا يدور؟', howAr: 'ثوانٍ قليلة فقط ثم افصل.', whyAr: 'الزنّة تعني كهرباء تصل ناقصة، والصمت يعني لا كهرباء.', place: 'machine-room', nodes: ['motor'], yes: 'phaseLost', no: 'noPower' },
    ],
    ends: [
      { id: 'rescue', titleAr: 'الركاب أولًا', textAr: 'طمئنهم، واطلب منهم الابتعاد عن الباب، ونفذ إجراء الإنقاذ المعتمد. ثم عد إلى التشخيص.', slug: 'المصعد-يقف-بين-الأدوار', stop: true, place: 'car' },
      { id: 'building', titleAr: 'المشكلة في كهرباء المبنى', textAr: 'فاز ناقص أو مقطوع قبل المفتاح. أبلغ المسؤول عن كهرباء المبنى، ولا تشغّل المصعد على فازين.', slug: 'الفاز-سيكونز', place: 'machine-room', nodes: ['mains'], buy: ['phaseRelay'] },
      { id: 'supply', titleAr: 'تغذية اللوحة', textAr: 'الكهرباء تصل ولا تدخل الكارت: قاطع، ثم المحول، ثم الفيوزات. ابدأ بالمحول: هل له دخل وخرج؟', slug: 'المحول', place: 'panel', nodes: ['transformer', 'breaker'], buy: ['transformer', 'breaker', 'fuse'] },
      { id: 'lookup', titleAr: 'ابدأ من الكود', textAr: 'ابحث عنه في مكتبة الأكواد لنفس نوع الكارت. المعنى يختلف من كارت لآخر.', to: 'fault-codes', place: 'panel', nodes: ['card'] },
      { id: 'open', titleAr: 'دائرة الأمان مفتوحة', textAr: 'عرفت المنطقة من اللمبة. تتبّع نقاطها بالقياس من المنتصف، وليس نقطة نقطة.', slug: 'دائرة-الأمان', place: 'panel', nodes: ['card'], buy: ['lock', 'doorContact', 'limit'] },
      { id: 'buttons', titleAr: 'الطلب لا يصل', textAr: 'وضع صيانة، أو السلك المشترك للأزرار، أو كارت اللوحة.', slug: 'لوحة-الطلبات', place: 'car', nodes: ['cop'], buy: ['button', 'card'] },
      { id: 'output', titleAr: 'الكارت لا يعطي الأمر، أو الأمر لا يصل', textAr: 'راقب لمبة خرج الاتجاه. تعمل: قِس على ملف الكونتاكتور. لا تعمل: راجع الحمل الزائد والنهايات ووضع التشغيل.', slug: 'الكونتاكتور', place: 'panel', nodes: ['contactor'], buy: ['contactor', 'card'] },
      { id: 'brakeOff', titleAr: 'الفرامل لا تفتح', textAr: 'قِس جهد ملف الفرامل عند الأمر. غائب: البريدج والكونتاكتور. موجود: الملف أو الميكانيكا.', slug: 'فرامل-المصعد', place: 'machine-room', nodes: ['brake'], buy: ['bridge', 'brakeCoil', 'contactor'] },
      { id: 'phaseLost', titleAr: 'فاز ناقص عند المحرك', textAr: 'قِس الفازات عند روزتة المحرك. ناقص هناك وموجود عند المفتاح: ابحث في التلامسات والأطراف بينهما.', slug: 'محرك-المصعد', place: 'machine-room', nodes: ['motor'], buy: ['contactor', 'breaker'] },
      { id: 'noPower', titleAr: 'لا خرج من الانفرتر', textAr: 'اقرأ سجل أعطاله، ثم راجع إشارة الاتجاه والسرعة والتمكين على أطراف التحكم.', slug: 'الانفرتر', place: 'panel', nodes: ['inverter'], buy: ['inverter'] },
    ],
  },

  'أبواب-المصعد-لا-تغلق': {
    start: 'closes',
    steps: [
      { id: 'closes', askAr: 'هل يغلق الباب بالكامل، ثم لا يتحرك المصعد؟', howAr: 'راقب الباب حتى نهاية مشواره.', whyAr: 'الباب سليم إذن، والعيب في إثبات الغلق.', place: 'landing', nodes: ['door_2', 'lock_2'], yes: 'proof', no: 'one' },
      { id: 'one', askAr: 'هل يحدث في دور واحد فقط؟', howAr: 'جرّب الفتح والغلق في دورين آخرين.', whyAr: 'دور واحد = جزء ثابت في هذا الدور. كل الأدوار = باب الكابينة أو المشغّل.', place: 'landing', nodes: ['door_2'], yes: 'hand', no: 'reopen' },
      { id: 'hand', askAr: 'والكهرباء مفصولة، هل يتحرك باب هذا الدور بسهولة باليد؟', howAr: 'حركه ببطء واشعر بمكان المقاومة.', whyAr: 'يفصل بين الميكانيكا والتعشيق مع باب الكابينة.', place: 'landing', nodes: ['door_2'], yes: 'coupler', no: 'track' },
      { id: 'reopen', askAr: 'هل يبدأ الغلق ثم يرجع يفتح؟', howAr: 'راقب اللحظة التي يعود فيها.', whyAr: 'الرجوع أمر، وليس عيبًا في المحرك: شيء ما يطلب الفتح.', place: 'car', nodes: ['operator', 'cardoor'], yes: 'clean', no: 'turns' },
      { id: 'clean', askAr: 'امسح ستارة الأشعة. هل انتهت المشكلة؟', howAr: 'قطعة قماش جافة على العدسات من الجانبين.', whyAr: 'التراب يقطع الأشعة مثل شخص واقف.', place: 'car', nodes: ['cardoor'], yes: 'dust', no: 'lamp' },
      { id: 'lamp', askAr: 'هل تتغير لمبة الستارة عندما تقطعها يدك فقط؟', howAr: 'مرر يدك من أعلى لأسفل وراقب.', whyAr: 'لمبة ثابتة تعني أن الستارة نفسها تبلغ عن عائق دائم.', place: 'car', nodes: ['operator'], yes: 'force', no: 'curtain' },
      { id: 'turns', askAr: 'هل يدور محرك الباب عند أمر الغلق؟', howAr: 'راقب المحرك من سطح الكابينة في وضع الصيانة.', whyAr: 'يفصل بين الأمر والحركة.', place: 'car', nodes: ['operator'], yes: 'belt', no: 'order' },
      { id: 'order', askAr: 'هل يعمل ريلاي الغلق على الكارت؟', howAr: 'راقب لمبة الخرج مع أمر الغلق.', whyAr: 'يفصل بين الكارت ودرايف الباب.', place: 'panel', nodes: ['card', 'relay'], yes: 'drive', no: 'hold' },
    ],
    ends: [
      { id: 'proof', titleAr: 'الباب مغلق ولم يثبت الغلق', textAr: 'كونتاكت الباب أو الكالون لا يوصل. راقب أي لمبة بقيت مطفأة: الباب أم الكالون.', slug: 'أقفال-الأبواب', place: 'landing', nodes: ['lock_2'], buy: ['doorContact', 'lock'] },
      { id: 'coupler', titleAr: 'تعشيق باب الدور', textAr: 'الباب حر، لكن السكينة أو بكرات هذا الدور لا تمسك جيدًا.', slug: 'أبواب-المصعد', place: 'landing', nodes: ['door_2'], buy: ['doorRoller'] },
      { id: 'track', titleAr: 'مجرى أو بكرات هذا الدور', textAr: 'نظّف العتبة، ثم افحص البكرات والكراسي السفلية عند نقطة المقاومة.', slug: 'أبواب-المصعد', place: 'landing', nodes: ['door_2'], buy: ['doorRoller', 'doorShoes'] },
      { id: 'dust', titleAr: 'كان ترابًا على الستارة', textAr: 'أضف تنظيف العدسات إلى قائمة الزيارة.', slug: 'فحوص-زيارة-الصيانة', place: 'car' },
      { id: 'force', titleAr: 'الباب يشعر بمقاومة', textAr: 'عائق في المجرى أو قوة غلق مضبوطة أقل من اللازم. نظّف قبل أن تضبط.', slug: 'أبواب-المصعد', place: 'car', nodes: ['operator'], buy: ['doorShoes'] },
      { id: 'curtain', titleAr: 'الستارة أو كابلها', textAr: 'راجع الكابل عند نقطة انثنائه مع حركة الباب، ثم التغذية، ثم الستارة. لا تلغها.', slug: 'أبواب-المصعد', place: 'car', nodes: ['cardoor'], buy: ['curtain'] },
      { id: 'belt', titleAr: 'السير أو الطارة', textAr: 'المحرك يدور والباب ثابت: السير انزلق أو انقطع.', slug: 'أبواب-المصعد', place: 'car', nodes: ['operator'], buy: ['doorBelt'] },
      { id: 'drive', titleAr: 'درايف الباب أو محركه', textAr: 'الأمر يصل ولا يُنفذ. راجع تغذية الدرايف وفيوزه، ثم حساسات نهاية الفتح والغلق.', slug: 'أبواب-المصعد', place: 'car', nodes: ['operator'], buy: ['doorCard', 'doorMotor'] },
      { id: 'hold', titleAr: 'الكارت لا يأمر بالغلق', textAr: 'زر فتح عالق، أو حمل زائد، أو وضع صيانة. راجع لمبات هذه المداخل.', slug: 'لوحة-الطلبات', place: 'car', nodes: ['cop'], buy: ['button', 'loadDevice'] },
    ],
  },

  'المصعد-يقف-بين-الأدوار': {
    start: 'people',
    steps: [
      { id: 'people', askAr: 'هل يوجد ركاب داخل الكابينة؟', howAr: 'نادِ من عند الباب، أو استخدم السماعة.', whyAr: 'لا تشخيص قبل إخراجهم.', place: 'car', nodes: ['cabin'], yes: 'rescue', no: 'power' },
      { id: 'power', askAr: 'هل انقطعت الكهرباء لحظة التوقف؟', howAr: 'اسأل أهل المبنى، وراجع القاطع الرئيسي.', whyAr: 'الوقوف عند انقطاع الكهرباء طبيعي: الفرامل أغلقت وحدها.', place: 'machine-room', nodes: ['mains'], yes: 'outage', no: 'safety' },
      { id: 'safety', askAr: 'هل الكود يخص الأمان: استوب، أو باب، أو كالون؟', howAr: 'اقرأ آخر كود في سجل الأعطال.', whyAr: 'فتح دائرة الأمان أثناء السير يوقف المصعد في مكانه.', place: 'panel', nodes: ['card'], yes: 'same', no: 'gear' },
      { id: 'same', askAr: 'هل يقف في المكان نفسه كل مرة؟', howAr: 'قارن مكان الوقوف في السجل أو اسأل السكان.', whyAr: 'مكان ثابت = شيء ثابت في البئر تمر به الكابينة.', place: 'landing', nodes: ['lock_2'], yes: 'camTouch', no: 'loose' },
      { id: 'gear', askAr: 'هل سويتش الباراشوت أو منظم السرعة مفتوح؟', howAr: 'انظر إلى المنظم في غرفة الماكينة.', whyAr: 'يعني سرعة زائدة، أو حبل منظم علق.', place: 'machine-room', nodes: ['governor', 'govswitch'], yes: 'tripped', no: 'drive' },
      { id: 'drive', askAr: 'هل شاشة الانفرتر تعرض كودًا؟', howAr: 'اقرأ الكود وسجّل الطراز.', whyAr: 'الانفرتر يوقف الحركة ليحمي نفسه والمحرك.', place: 'panel', nodes: ['inverter'], yes: 'inverter', no: 'time' },
      { id: 'time', askAr: 'هل الكود يخص زمن المشوار أو حساس الدور؟', howAr: 'راجع معنى الكود لنفس الكارت.', whyAr: 'الكارت انتظر قراءة دور ولم تصل في الوقت المتوقع.', place: 'shaft', nodes: ['sensor', 'magnet_2'], yes: 'sensor', no: 'watch' },
    ],
    ends: [
      { id: 'rescue', titleAr: 'إنقاذ الركاب أولًا', textAr: 'طمئنهم، واطلب الابتعاد عن الباب وعدم محاولة الخروج. افصل المفتاح الرئيسي، ثم نفذ إجراء الإنقاذ المكتوب لهذا المصعد. باب الدور لا يُفتح إلا والكابينة عنده.', stop: true, place: 'car', nodes: ['cabin'] },
      { id: 'outage', titleAr: 'انقطاع الكهرباء', textAr: 'إذا تكرر، افحص المصدر والقاطع. نظام الإنقاذ الآلي يوصل الكابينة لأقرب دور عند الانقطاع.', slug: 'قاطع-التيار', place: 'machine-room', nodes: ['mains'], buy: ['rescue', 'battery'] },
      { id: 'camTouch', titleAr: 'الكامة تلمس كالون هذا الدور', textAr: 'الكالون يُفتح لحظة مرور الكابينة. راقب المسافة في وضع الصيانة عند هذا الدور.', slug: 'الكامة', place: 'landing', nodes: ['lock_2'], buy: ['lock', 'cam'] },
      { id: 'loose', titleAr: 'توصيل غير ثابت في دائرة الأمان', textAr: 'المكان يتغير: كونتاكت يهتز، أو طرف مرتخٍ، أو قطع في الكابل المتحرك.', slug: 'دائرة-الأمان', place: 'shaft', nodes: ['cable_c', 'cable_u', 'cable_w'], buy: ['lock', 'travellingCable'] },
      { id: 'tripped', titleAr: 'عمل جهاز الأمان الميكانيكي', textAr: 'لا تحرر الباراشوت قبل معرفة السبب وفحص الفرامل والسرعة. المصعد خارج الخدمة حتى الفحص.', slug: 'باراشوت-المصعد', stop: true, place: 'car', nodes: ['safety_r', 'safetybar'], buy: ['governor', 'brakeLining'] },
      { id: 'inverter', titleAr: 'الانفرتر أوقف الحركة', textAr: 'اقرأ الكود من دليل الجهاز: جهد، أو تيار، أو حرارة، أو سرعة.', slug: 'الانفرتر', place: 'panel', nodes: ['inverter'], buy: ['inverter'] },
      { id: 'sensor', titleAr: 'قراءة دور لم تصل', textAr: 'راقب لمبة الحساس والكابينة تمر في وضع الصيانة، ثم راجع زمن المشوار في البرمجة.', slug: 'حساسات-المصعد', place: 'shaft', nodes: ['sensor', 'magnet_2'], buy: ['magneticSwitch', 'magnet'] },
      { id: 'watch', titleAr: 'سجّل وراقب', textAr: 'اكتب الوقت والدور والاتجاه والحمولة في كل مرة. النمط هو الذي يحدد أين تبدأ.', slug: 'دائرة-الأمان', place: 'panel', nodes: ['card'] },
    ],
  },

  'المصعد-يصدر-صوت-عالي': {
    start: 'door',
    steps: [
      { id: 'door', askAr: 'هل يصدر الصوت والباب يتحرك؟', howAr: 'افتح وأغلق الباب والكابينة واقفة.', whyAr: 'يستبعد البئر والماكينة من أول تجربة.', place: 'car', nodes: ['operator', 'cardoor'], yes: 'doors', no: 'ends' },
      { id: 'ends', askAr: 'هل يصدر لحظة البدء أو الوقوف فقط؟', howAr: 'اركب مشوارًا كاملًا واستمع.', whyAr: 'لحظة البدء والوقوف هي لحظة عمل الكونتاكتورات والفرامل.', place: 'machine-room', nodes: ['brake'], yes: 'click', no: 'machine' },
      { id: 'click', askAr: 'هل هو تكة أو زنّة من لوحة التحكم؟', howAr: 'قف بجوار اللوحة وزميلك يطلب دورًا.', whyAr: 'يفصل بين الكهرباء والميكانيكا.', place: 'panel', nodes: ['contactor'], yes: 'contactor', no: 'brake' },
      { id: 'machine', askAr: 'هل يأتي من غرفة الماكينة؟', howAr: 'استمع من غرفة الماكينة ثم من سطح الكابينة.', whyAr: 'الصوت ينتقل في الدلائل والحبال، فلا تثق في مكان واحد.', place: 'machine-room', nodes: ['motor', 'gearbox'], yes: 'speed', no: 'spot' },
      { id: 'speed', askAr: 'هل يرتفع مع السرعة بانتظام؟', howAr: 'قارن سرعة الصيانة بالسرعة العادية.', whyAr: 'صوت مرتبط بالدوران = رولمان بلي أو تروس.', place: 'machine-room', nodes: ['gearbox'], yes: 'bearing', no: 'mount' },
      { id: 'spot', askAr: 'هل يحدث في المكان نفسه من البئر؟', howAr: 'سجّل الدور والاتجاه في ثلاثة مشاوير.', whyAr: 'مكان ثابت = وصلة أو كرسي دليل.', place: 'shaft', nodes: ['rail_r'], yes: 'joint', no: 'shoes' },
    ],
    ends: [
      { id: 'doors', titleAr: 'الباب', textAr: 'المجرى أو البكرات أو السير. نظّف العتبة أولًا.', slug: 'أبواب-المصعد', place: 'car', nodes: ['operator'], buy: ['doorRoller', 'doorShoes'] },
      { id: 'contactor', titleAr: 'الكونتاكتور', textAr: 'زنّة تعني جهدًا منخفضًا أو سطح قلب متسخًا. تكة قوية وحيدة طبيعية.', slug: 'الكونتاكتور', place: 'panel', nodes: ['contactor'], buy: ['contactor'] },
      { id: 'brake', titleAr: 'الفرامل', textAr: 'طرقة عند الوقوف، أو احتكاك عند البدء. راقب الجانبين معًا.', slug: 'فرامل-المصعد', place: 'machine-room', nodes: ['brake'], buy: ['brakeLining'] },
      { id: 'bearing', titleAr: 'رولمان بلي أو تروس', textAr: 'استمع عند المحرك ثم عند الجير. راجع الزيت قبل أي فك.', slug: 'الجير-بوكس', place: 'machine-room', nodes: ['gearbox', 'motor'], buy: ['bearing', 'gearOil'] },
      { id: 'mount', titleAr: 'تثبيت الماكينة أو المروحة', textAr: 'راجع مسامير القاعدة والكاوتش أسفلها وغطاء المروحة.', slug: 'محرك-المصعد', place: 'machine-room', nodes: ['bed', 'motor'], buy: ['machinePad', 'motorFan'] },
      { id: 'joint', titleAr: 'وصلة أو كرسي دليل', textAr: 'افحص الوصلة عند هذا المكان من سطح الكابينة في وضع الصيانة.', slug: 'دلائل-المصعد', place: 'shaft', nodes: ['rail_r'], buy: ['fishplate', 'railClip'] },
      { id: 'shoes', titleAr: 'كراسي الانزلاق أو البكرات', textAr: 'بطانة متآكلة، أو دليل جاف، أو بكرة ملساء.', slug: 'دلائل-المصعد', place: 'car', nodes: ['shoe'], buy: ['liners', 'lubricator'] },
    ],
  },

  'المصعد-يهتز': {
    start: 'spot',
    steps: [
      { id: 'spot', askAr: 'هل الاهتزاز في المكان نفسه كل مرة؟', howAr: 'سجّل الدور والاتجاه في ثلاثة مشاوير.', whyAr: 'مكان ثابت = عيب ثابت في البئر، وليس في الماكينة.', place: 'shaft', nodes: ['rail_r', 'rail_l'], yes: 'joint', no: 'ends' },
      { id: 'ends', askAr: 'هل يحدث عند البدء والتهدئة فقط؟', howAr: 'اركب مشوارًا طويلًا وركّز على منتصفه.', whyAr: 'البدء والتهدئة يصنعهما الانفرتر والفرامل.', place: 'machine-room', nodes: ['brake', 'motor'], yes: 'brakeFirst', no: 'ropes' },
      { id: 'brakeFirst', askAr: 'هل يدور المحرك قبل أن تفتح الفرامل بالكامل؟', howAr: 'راقب الذراعين والعمود لحظة البدء.', whyAr: 'محرك يشد ضد فرامل يعطي رجة ثم انطلاقًا.', place: 'machine-room', nodes: ['brake'], yes: 'brake', no: 'curve' },
      { id: 'ropes', askAr: 'هل الشد متساوٍ بين حبال الجر؟', howAr: 'قارن أطوال سوست التعليق.', whyAr: 'حبل أقل شدًا يهتز وينقل اهتزازه للكابينة.', place: 'shaft', nodes: ['rope_a', 'rope_b'], yes: 'shoes', no: 'tension' },
      { id: 'shoes', askAr: 'هل كراسي الانزلاق أو البكرات متآكلة؟', howAr: 'حرّك الكابينة باليد من سطحها وراقب الخلوص.', whyAr: 'الخلوص الزائد يجعل الكابينة تتأرجح بين الدليلين.', place: 'car', nodes: ['shoe'], yes: 'lining', no: 'speed' },
      { id: 'speed', askAr: 'هل السرعة تتذبذب على شاشة الانفرتر؟', howAr: 'راقب قراءة السرعة أثناء السير الثابت.', whyAr: 'يفصل بين اهتزاز كهربائي واهتزاز ميكانيكي.', place: 'panel', nodes: ['inverter'], yes: 'encoder', no: 'sheave' },
    ],
    ends: [
      { id: 'joint', titleAr: 'وصلة أو كرسي دليل', textAr: 'درجة صغيرة بين قطعتين تكفي. افحص الوصلة واستقامتها عند هذا المكان.', slug: 'دلائل-المصعد', place: 'shaft', nodes: ['rail_r', 'rail_l'], buy: ['fishplate', 'railClip'] },
      { id: 'brake', titleAr: 'توقيت الفرامل', textAr: 'الفرامل تتأخر: راجع جهد الفتح والمشوار، ثم زمن الفتح في البرمجة.', slug: 'فرامل-المصعد', place: 'machine-room', nodes: ['brake'], buy: ['brakeLining', 'bridge'] },
      { id: 'curve', titleAr: 'منحنى البدء والتهدئة', textAr: 'خذ نسخة من القيم، ثم راجع أزمنة التسارع والمنحنى حسب دليل الانفرتر.', slug: 'الانفرتر', place: 'panel', nodes: ['inverter'], buy: ['inverter'] },
      { id: 'tension', titleAr: 'شد الحبال', textAr: 'ساوِ الشد من صواميل السيخ، ثم راقب بعد أسبوع: الحبال الجديدة تستطيل.', slug: 'حبال-المصعد', place: 'shaft', nodes: ['rope_a', 'rope_b'], buy: ['ropeTension', 'ropes'] },
      { id: 'lining', titleAr: 'كراسي الانزلاق أو البكرات', textAr: 'غيّر البطانات الأربع معًا، ثم راجع التزييت.', slug: 'دلائل-المصعد', place: 'car', nodes: ['shoe'], buy: ['liners', 'lubricator'] },
      { id: 'encoder', titleAr: 'الانكودر أو ضبط السرعة', textAr: 'راجع وصلة الانكودر وكابله قبل تغيير أي قيمة.', slug: 'محرك-المصعد', place: 'machine-room', nodes: ['motor'], buy: ['encoder'] },
      { id: 'sheave', titleAr: 'طارة الجر أو الجير', textAr: 'مجاري غير متساوية أو رولمان بلي. قارن نزول الحبال في المجاري.', slug: 'الجير-بوكس', place: 'machine-room', nodes: ['sheave', 'gearbox'], buy: ['tractionSheave', 'bearing'] },
    ],
  },
}

/** Everything a walk through the tree can reach, for the checks. */
export function treeProblems(t: SymptomTree): string[] {
  const ids = new Set([...t.steps, ...t.ends].map((x) => x.id)), out: string[] = []
  if (ids.size !== t.steps.length + t.ends.length) out.push('repeated id')
  for (const s of t.steps) for (const to of [s.yes, s.no]) if (!ids.has(to)) out.push(`${s.id} → ${to}?`)
  const seen = new Set<string>(), walk = (id: string, trail: string[]) => {
    if (trail.includes(id)) { out.push(`loop at ${id}`); return }
    seen.add(id)
    const s = t.steps.find((x) => x.id === id)
    if (s) for (const to of [s.yes, s.no]) walk(to, [...trail, id])
  }
  walk(t.start, [])
  for (const id of ids) if (!seen.has(id)) out.push(`${id} never reached`)
  return out
}
