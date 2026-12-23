/** «ماذا تحتاج؟» (centre tab «اطلب»): one screen, each choice opens its own form. */
import type { Messages } from '@montra/core';

export const need = {
  title: 'ماذا تحتاج؟',
  groups: { parts: 'قطع غيار', work: 'فني أو شركة', project: 'مشروع أو كابينة' },
  parts: 'اطلب سعر قطعة',
  partsHint: 'صوّرها أو اكتبها، وتصلك الأسعار',
  partsHintManaged: 'صوّرها أو اكتبها، وتصلك أفضل الأسعار',
  repair: 'إصلاح عطل',
  repairHint: 'المصعد متوقف أو به مشكلة',
  maintenance: 'صيانة',
  maintenanceHint: 'فحص المصعد وصيانته',
  installation: 'تركيب مصعد',
  installationHint: 'مصعد جديد لبيت أو عمارة',
  modernization: 'تحديث مصعد قديم',
  modernizationHint: 'كنترول أو ماكينة أو أبواب جديدة',
  project: 'اطرح مناقصة',
  projectHint: 'عروض مغلقة من عدة شركات',
  cabin: 'صمّم كابينة جديدة',
  cabinHint: 'اختر الخامات، ويصنعها مصنع موثّق',
  unsure: 'لست متأكدًا؟ اسأل المساعد',
} satisfies Messages;
