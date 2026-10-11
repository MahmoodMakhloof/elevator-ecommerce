/** Everything the WhatsApp channel says on its own behalf (Egyptian Arabic). */
export const WA_TEXT = {
  linkConfirmed: (company: string) =>
    `✅ تمام، رقمك اتربط بحساب «${company}» على مونترا.\nهيوصلك هنا إشعارات الطلبات أول بأول.\nلو عايز توقفها ابعت كلمة "إيقاف" في أي وقت.`,
  linkInvalid: 'الكود ده مش صحيح أو صلاحيته خلصت. اطلب كود جديد من بوابة الموردين وابعته تاني.',
  linkLocked: 'حاولت بأكواد غلط أكتر من مرة. استنى ربع ساعة وبعدين اطلب كود جديد من بوابة الموردين وابعته.',
  optOutAck: 'تمام، وقفنا إشعارات واتساب. تقدر ترجّعها في أي وقت من الإعدادات في بوابة الموردين.',
  handoffAck: 'تمام، هوصّلك بحد من فريق خدمة العملاء وهيرد عليك هنا في أقرب وقت.',
  mediaTextOnly:
    'معلش، أنا بفهم الرسائل المكتوبة والصور بس. ممكن تكتبلي طلبك أو وصف العطل، أو تبعت صورة القطعة؟ ولو تحب تكلّم حد من الفريق ابعت كلمة "موظف".',
  imageUnreadable:
    'معلش، مقدرتش أفتح الصورة. ممكن تبعتها تاني، أو تكتبلي اسم القطعة أو الرقم المكتوب عليها؟',
  rateLimitHandoff: 'شكراً لصبرك! هحوّل المحادثة لحد من فريق خدمة العملاء وهيرد عليك هنا قريب.',
  linkPrefill: (code: string) => `تفعيل إشعارات مونترا ${code}`,
  customerLinkConfirmed: (name: string) =>
    `✅ أهلاً ${name}، رقمك اتربط بحسابك على مونترا.\nتقدر تسألني هنا عن حالة طلباتك، وهيوصلك تحديث لما حالة الطلب تتغيّر.\nلو عايز توقف التحديثات ابعت "إيقاف".`,
  customerOptOutAck: 'تمام، وقفنا تحديثات الطلبات على واتساب. تقدر ترجّعها من صفحة حسابك على مونترا.',
  customerLinkPrefill: (code: string) => `ربط حسابي على مونترا ${code}`,
  /** Stored as the body of an inbound media message with no caption. */
  mediaPlaceholder: '[وسائط]',
  /** Stored as the body of an inbound photo with no caption. */
  imagePlaceholder: '[صورة]',
} as const;

export const ADMIN_TEXT = {
  needsReplyTitle: 'رسالة واتساب محتاجة رد',
  needsReply: (who: string, preview: string) => `${who}: ${preview}`,
  handoffTitle: 'عميل طلب يكلّم موظف على واتساب',
  rateLimitTitle: 'محادثة واتساب اتحوّلت لموظف (تخطّت حد الردود الآلية)',
} as const;
