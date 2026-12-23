/** OWNER: stream "ui-flows". Premium pass of the flows: order, tenders, request, provider jobs. */
import type { Messages } from '@montra/core';

export const flows = {
  floors: {
    order: { placed: 'الطلب', confirmed: 'التأكيد', shipped: 'الشحن', delivered: 'التسليم' },
    tender: { draft: 'المسودة', published: 'النشر', bids: 'العروض', award: 'الترسية', rating: 'التقييم' },
    job: { request: 'الطلب', offers: 'العروض', contact: 'التواصل', work: 'التنفيذ', rating: 'التقييم' },
  },
  order: {
    placedOn: 'بتاريخ {date}',
    shipmentsSub: 'عدد الشحنات: {n}',
    shipmentsPreparing: 'نجهّز الشحنة',
    addressTitle: 'عنوان التسليم',
    returnsSub: 'طلبات الإرجاع: {n}',
    invoiceSub: 'عرضها ومشاركتها',
    help: 'المساعدة',
    helpSub: 'تواصل مع دعم مونترا بخصوص هذا الطلب',
    track: 'تتبّع الشحنة',
    totalNote: 'المنتجات فقط، شامل ضريبة القيمة المضافة',
  },
  tender: {
    closesIn: 'يُغلق بعد',
    closed: 'أُغلق باب العروض',
    bids: { zero: 'لا عروض بعد', one: 'عرض واحد', two: 'عرضان', few: '{count} عروض', many: '{count} عرضًا', other: '{count} عرض' },
    lowest: 'أقل سعر',
    award: 'ترسية',
    bidSheet: 'تفاصيل العرض',
    total: 'الإجمالي',
  },
  common: {
    details: 'التفاصيل',
    viewProfile: 'عرض الملف',
  },
} satisfies Messages;
