/**
 * Arabic: the default language and the fallback for any missing key.
 * Simple Modern Standard Arabic, understood from Morocco to Oman.
 */
export const ar = {
  'market.newRequest.title': 'طلب قطعة جديد',
  'market.newRequest.body': '{title} — {place}',
  'market.newOffer.title': 'وصلك عرض سعر جديد',
  'market.newOffer.body': '{title} — يبدأ من {price}',
  'market.newOffer.bodyMany': '{title} — {count} أسعار، يبدأ من {price}',
  'market.traderReminder.title': 'العميل ما زال ينتظر سعرك',
  'market.rate.title': 'هل اشتريت من {name}؟',
  'market.rate.body': 'قيّم التاجر وساعد غيرك على الاختيار',
  'market.stale.title': 'طلب قطعة بدون عروض',
  'market.stale.body': '{reference} — {title} (أُرسل إلى {count} تاجر)',
  'verification.submitted.title': 'طلب توثيق جديد',
  'verification.submitted.body': '{name} — {type}',
  'verification.approved.title': 'تم توثيق حسابك',
  'verification.approved.body': 'سيظهر للتجار أنك {type} موثّق.',
  'verification.rejected.title': 'لم يتم قبول طلب التوثيق',
  'verification.rejected.body': '{reason}',
  'pro.TECHNICIAN': 'فني',
  'pro.COMPANY': 'شركة',
} as const;

export type MessageKey = keyof typeof ar;
