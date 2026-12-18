/** OWNER: agent "customer-market". Home tab (camera-first "اطلب قطعة"). */
import type { Messages } from '@montra/core';

export const home = {
  title: 'مونترا',
  requestPart: 'اطلب قطعة',
  heroTitle: 'اطلب أي قطعة مصاعد',
  heroSubtitle: 'صوّر القطعة، ويرسل لك التجار في بلدك أسعارهم خلال دقائق.',
  camera: 'صوّر واطلب قطعة',
  cameraHint: 'صوّر القطعة أو لوحة بياناتها',
  gallery: 'اختر من الصور',
  voice: 'سجّل رسالة صوتية',
  write: 'أو اكتب طلبك',
  continueDraft: 'أكمل طلبك غير المرسل',
  continueDraftHint: 'حفظنا ما أدخلته في المرة السابقة.',
  stepsTitle: 'كيف تعمل مونترا؟',
  steps: {
    one: { title: 'صوّر أو سجّل', body: 'صورة القطعة أو لوحة بياناتها، أو رسالة صوتية.' },
    two: { title: 'تصلك الأسعار', body: 'نرسل طلبك إلى التجار في بلدك فوراً، فيرسلون عروضهم.' },
    three: { title: 'قارن وتواصل', body: 'العروض مرتبة من الأرخص. تواصل مع التاجر مباشرة على واتساب.' },
  },
  latestTitle: 'طلباتك المفتوحة',
  latestFailed: 'تعذّر تحميل طلباتك.',
  verifyTitle: 'فني أو شركة؟',
  verifyBody: 'وثّق حسابك ليرى التجار شارة «موثّق» ويعطوك أسعار المحترفين.',
  verifyBodyManaged: 'وثّق حسابك لتحصل على أسعار المحترفين من مونترا.',
  verifyAction: 'وثّق حسابك',
} satisfies Messages;
