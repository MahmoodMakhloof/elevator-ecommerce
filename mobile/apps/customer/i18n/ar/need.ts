/** «ماذا تحتاج؟» (centre tab «اطلب»): one entry point that routes to a quote request, «اطلب فني» or a tender. */
import type { Messages } from '@montra/core';

export const need = {
  title: 'ماذا تحتاج؟',
  subtitle: 'سؤالان فقط، ثم نوجّهك إلى الخدمة المناسبة.',
  stepOf: 'السؤال {n} من {total}',
  kindQuestion: 'هل تحتاج قطع غيار أم خدمة؟',
  kindParts: 'قطع غيار',
  kindPartsHint: 'صوّر القطعة، وتصلك أسعار التجار.',
  kindPartsHintManaged: 'صوّر القطعة، وتصلك أفضل الأسعار من مونترا.',
  kindWork: 'خدمة أو عمل',
  kindWorkHint: 'صيانة أو إصلاح أو تركيب أو مشروع كامل.',
  scopeQuestion: 'هل هو عمل واحد أم مشروع كامل؟',
  scopeSingle: 'عمل واحد',
  scopeSingleHint: 'إصلاح أو صيانة أو تركيب، يقوم به فني أو شركة.',
  scopeProject: 'مشروع كامل',
  scopeProjectHint: 'عدة خدمات، وعروض مغلقة من الشركات (مناقصة).',
  back: 'رجوع',
  homeTitle: 'ماذا تحتاج؟ ابدأ من هنا',
  homeHint: 'قطعة غيار، أو فني، أو مشروع كامل: سؤالان ونوجّهك إلى الخدمة المناسبة.',
} satisfies Messages;
