/** Growth: public-safe request sharing and «ادعُ تاجرًا» (src/features/growth). */
import type { Messages } from '@montra/core';

export const growth = {
  shareRequest: {
    action: 'شارك الطلب',
    message: 'أبحث عن قطعة مصعد على سوق مونترا المفتوح (طلب {ref}). تاجر؟ أرسل عرضك: {url}',
  },
  invite: {
    title: 'ادعُ تاجرًا',
    hint: 'تعرف تاجر قطع مصاعد؟ ادعه إلى مونترا لتصلك عروض أكثر.',
    action: 'أرسل الدعوة',
    message: 'انضم إلى مونترا واستقبل طلبات قطع المصاعد من العملاء مجانًا: {url}',
  },
} satisfies Messages;
