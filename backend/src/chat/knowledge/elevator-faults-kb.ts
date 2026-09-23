/** Real catalog category names (Arabic) the bot may search within. */
export const CATALOG_CATEGORIES = [
  'محركات',
  'أبواب',
  'لوحات تحكم',
  'كابلات',
  'قضبان',
  'معدات سلامة',
  'إكسسوارات',
] as const;

/** General scope only. Diagnostic knowledge comes from the generated guide registry. */
export const ELEVATOR_FAULTS_KB = `الأعطال قد تتداخل بين الكهرباء والميكانيكا والتحكم؛ لا تستنتج قطعة تالفة من وصف واحد.
استخدم أدلة الصيانة المولدة كمصدر لمحاور الفحص وإرشادات العميل والمراجع.
الاحتجاز ورائحة الاحتراق والحركة غير المقصودة أولويتها سلامة الأشخاص وطلب الجهة المختصة، وليست ترشيح منتج.
لا تعتبر غياب الإضاءة دليلاً على تلف UPS، أو تجاوز الدور دليلاً على عطل منظم السرعة؛ يلزم تشخيص الطراز في الموقع.`;
