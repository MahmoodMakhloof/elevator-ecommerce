/**
 * Someone stuck in an elevator («أنا محبوس في الاسانسير») gets the safety steps at once, with no model call:
 * asked that on 2026-12-24, the model asked back whether he could open the door. The steps are those of the
 * site's own article (scripts/seo-blog/articles/emergency.ts). Pure (spec: emergency.spec.ts).
 */
import type { AgentLocale } from './agent-copy';

const STUCK =
  /(?<!\p{L})(?:و|ف)?(?:(?:ال)?محبوس(?:ين|ه|ة)?|(?:ال)?محتجز(?:ين|ه|ة)?|عالق(?:ين|ه|ة)?|[اإ]?(?:ت|ن)حبس\p{L}*|(?:ا|إ)حتبس\p{L}*|حابس\p{L}*|(?:واقف|وقف)\s+(?:بيا|بينا|بيهم|بيها|بيه)|(?:مش|ما)\s*(?:عارف|قادر)(?:ين|ه|ة)?\s+(?:[اأن]خرج|[اأن]طلع)|(?:is|am|are|got|we're|i'm|was)?\s*(?:stuck|trapped))(?!\p{L})/iu;
const ELEVATOR = /[أا]سانسير|مصعد|كابين|elevator|\blift\b/iu;
/** Shopping for a rescue device, or the owner asking about parts: that is for the model. */
const SHOPPING = /(?<!\p{L})(?:بكام|سعر|[أا]سعار|عايز(?:ين)?\s+(?:جهاز|كنترول|بطاري|[أا]شتري|عرض)|محتاج(?:ين)?\s+(?:جهاز|كنترول|بطاري)|جهاز\s+(?:طوارئ|[إا]نقاذ)|ARD|price|buy)(?!\p{L})/iu;

export function trappedReply(text: string | undefined | null, locale: AgentLocale): string | null {
  const said = (text ?? '').slice(0, 600);
  if (!STUCK.test(said) || !ELEVATOR.test(said) || SHOPPING.test(said)) return null;
  return locale === 'en' && !/\p{Script=Arabic}/u.test(said)
    ? [
        'Your safety first. Stay calm: a stopped cabin is a safe place to wait.',
        '1. Press the alarm or intercom button, and call the number written in the cabin or the building guard.',
        '2. No answer, someone unwell, or smoke? In Egypt call 180 (civil defence) or 123 (ambulance).',
        '3. Do not force the door or climb out, even if it opens a little. Wait inside for the rescue team.',
      ].join('\n')
    : [
        'سلامتك الأول. اهدى: الكابينة وهي واقفة مكان آمن تستنى فيه.',
        '1. اضغط زرار الجرس أو الإنتركم، وكلّم الرقم المكتوب جوه الكابينة أو بواب العمارة.',
        '2. محدش رد، أو معاك حد تعبان، أو في دخان؟ في مصر كلّم 180 (الحماية المدنية) أو 123 (الإسعاف).',
        '3. ماتفتحش الباب بالقوة وماتحاولش تخرج بنفسك، حتى لو الباب اتفتح شوية. استنى فريق الإنقاذ جوه.',
      ].join('\n');
}
