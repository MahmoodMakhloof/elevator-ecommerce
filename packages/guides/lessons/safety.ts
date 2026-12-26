// دائرة الأمان, taught on the whole lift: its points are the pieces, and the drill (chain.ts) is its exercise.
import { ask, fault, piece, type GuideLesson } from '../lesson-types'
import { SAFETY_CHAIN } from '../chain'
import { ELEVATOR_MODEL } from './elevator'

const EN: Record<string, string> = {
  roomstop: 'Machine-room stop', govswitch: 'Governor switch', limit_t: 'Upper final limit', roofstop: 'Car-top stop', safetybar: 'Safety gear switch', limit_b: 'Lower final limit',
  tensionarm: 'Governor rope switch', pitstop: 'Pit stop', cardoor_r: 'Car door contact', door_1: 'Landing door contact', door_2: 'Landing door contact', lock_1: 'Landing door lock', lock_2: 'Landing door lock',
}

export const SAFETY_LESSON: GuideLesson = {
  nameAr: 'دائرة الأمان',
  ideaAr: 'سلسلة من السويتشات على سلك واحد. كلها مغلقة: مسموح بالحركة. واحد مفتوح في أي مكان من المصعد: يتوقف فورًا.',
  likeAr: 'مثل حبل زينة قديم: لمبة واحدة تنفك فتنطفئ كلها. والمهارة هي أن تجد هذه اللمبة بدون أن تجربها كلها.',
  model: {
    ...ELEVATOR_MODEL,
    items: SAFETY_CHAIN.map((p) => piece(p.node, p.nameAr, EN[p.node], `${p.whereAr}. يفتح إذا: ${p.opensAr}`)),
  },
  faults: [
    fault('لمبة الاستوب مطفأة', 'نقطة مفتوحة بين الاستوبات والنهايات والمنظم والباراشوت.', 'راجع الاستوبات بالعين أولًا، ثم قِس من منتصف المجموعة.', 'استوب متروك: تأكد أنه لا يوجد أحد في البئر ثم أعده. سويتش منظم أو باراشوت: اعرف السبب قبل الإعادة.', { piece: 'roofstop' }, ['pitStop', 'limit', 'governor']),
    fault('لمبة الاستوب تعمل، ولمبة الباب مطفأة', 'باب كابينة أو باب دور لم يُغلق بالكامل، أو كونتاكته بعيد.', 'راقب اللمبة وزميلك يغلق الأبواب دورًا بدور.', 'نظّف المجرى، ثم اضبط الكونتاكت ليوصل عند الغلق الكامل فقط.', { piece: 'door_2' }, ['doorContact', 'lock']),
    fault('كل الأبواب مغلقة، ولمبة الكالون مطفأة', 'لسان كالون لم يدخل بالكامل، أو كونتاكته محترق.', 'قسّم الأدوار نصفين وقِس عند المنتصف.', 'أصلح محاذاة الباب والكالون في الدور الذي وجدته.', { piece: 'lock_2' }, ['lock']),
    fault('تفصل أثناء السير ثم تعود وحدها', 'كونتاكت يهتز، أو الكامة تلمس كالونًا، أو سلك مقطوع في الكابل المتحرك.', 'سجّل مكان الكابينة. مكان ثابت: كالون هذا الدور. مكان متغير: الكابل المتحرك.', 'أصلح النقطة، ثم مشوار كامل في الاتجاهين.', { piece: 'lock_1' }, ['lock', 'travellingCable']),
  ],
  quiz: [
    ask('ثلاثة استوبات على التوالي، وضغطت واحدًا فقط. ماذا يحدث؟', ['يتوقف المصعد', 'يعمل، لأن اثنين موصلان', 'يعمل ببطء'], 0, 'على التوالي يكفي أن تفتح نقطة واحدة ليقف كل شيء. هذا هو المطلوب من دائرة أمان.', { piece: 'pitstop' }),
    ask('قِست 110 فولت قبل كونتاكت الباب وصفرًا بعده. ماذا تستنتج؟', ['الكونتاكت سليم', 'هذا الكونتاكت هو المفتوح', 'المحول تالف'], 1, 'الجهد وصل إليه ولم يعبر. النقطة المفتوحة هي التي قبلها جهد وبعدها لا.', { piece: 'cardoor_r' }),
    ask('عندك 8 نقاط مشكوك فيها. أين تقيس أولًا؟', ['بعد النقطة الأولى', 'بعد النقطة الرابعة', 'بعد النقطة الأخيرة'], 1, 'القياس من المنتصف يلغي نصف النقاط كل مرة: 3 قياسات تكفي بدل 7.', { piece: 'roofstop' }),
  ],
}
