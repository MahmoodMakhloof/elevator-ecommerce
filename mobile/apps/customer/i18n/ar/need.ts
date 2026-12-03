/** «محتاج إيه؟»: one entry point that routes to a quote request, «اطلب فني» or a tender. */
import type { Messages } from '@montra/core';

export const need = {
  title: 'محتاج إيه؟',
  subtitle: 'جاوب على سؤالين ونوصّلك للخدمة المناسبة.',
  stepOf: 'السؤال {n} من {total}',
  kindQuestion: 'محتاج قطع غيار ولا خدمة أو شغل؟',
  kindParts: 'قطع غيار',
  kindPartsHint: 'اطلب سعر قطعة وتصلك عروض من التجار.',
  kindWork: 'خدمة أو شغل',
  kindWorkHint: 'صيانة أو إصلاح أو تركيب أو مشروع كامل.',
  scopeQuestion: 'الشغل المطلوب عمل واحد ولا مشروع كامل؟',
  scopeSingle: 'عمل واحد',
  scopeSingleHint: 'إصلاح أو صيانة أو تركيب، يقوم به فني أو شركة.',
  scopeProject: 'مشروع كامل',
  scopeProjectHint: 'عدة خدمات أو شركات، وعروض مغلقة (مناقصة).',
  back: 'رجوع',
  homeTitle: 'محتاج إيه؟ ابدأ من هنا',
  homeHint: 'قطعة غيار، فني، أو مشروع كامل: سؤالان ونوصّلك للخدمة المناسبة.',
} satisfies Messages;
