/**
 * A first message that is only a greeting («هلا», «السلام عليكم», «hi») gets a
 * fixed answer: it says what Montra does and asks one question, at once and
 * without a model call. Anything else in the message goes to the model.
 * Pure (spec: reply-guard.spec.ts).
 */
import type { AgentLocale } from './agent-copy';

const GREETINGS = [
  'السلام عليكم ورحمه الله وبركاته', 'السلام عليكم ورحمه الله', 'السلام عليكم', 'سلام عليكم', 'سلامو عليكو', 'سلام',
  'صباح الخير', 'صباح النور', 'صباح الفل', 'مساء الخير', 'مساء النور', 'مساء الفل',
  'هلا والله', 'هلا', 'اهلا وسهلا', 'اهلا بيك', 'اهلا', 'اهلين', 'مرحبا', 'هاي', 'هلو', 'الو',
  'ازيك', 'ازيكم', 'ازيكو', 'عامل ايه', 'عاملين ايه', 'اخبارك ايه', 'اخبارك', 'ايه الاخبار',
  'يا مونترا', 'مونترا', 'يا باشا', 'يا هندسه', 'يا صديقي',
  'good morning', 'good evening', 'hi there', 'hello', 'hi', 'hey', 'montra',
];
const SALAM = /^(?:ال)?سلامو? عليكو?م?/;

/** Letters only, with the usual spelling variants folded («أهلًا» = «اهلا»). */
const fold = (text: string): string =>
  text
    .toLowerCase()
    .replace(/[\u064B-\u0652\u0640]/g, '')
    .replace(/[أإآ]/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/ى(?![\p{L}])/gu, 'ي')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();

export function greetingReply(text: string, opts: { locale: AgentLocale; business: boolean }): string | null {
  const said = fold(text ?? '');
  if (!said || said.length > 80) return null;
  let rest = ` ${said} `;
  for (const g of [...GREETINGS].sort((a, b) => b.length - a.length)) rest = rest.split(` ${g} `).join('  ');
  if (rest.trim()) return null;
  if (opts.locale === 'en') {
    return opts.business
      ? 'Hi, welcome to Montra. Shall I show you the new requests, your store orders, or help you send an offer?'
      : 'Hi, welcome to Montra. What do you need: a spare part, a price offer, or a technician or company for installation and maintenance?';
  }
  const hello = SALAM.test(said) ? 'وعليكم السلام، أهلًا بيك في مونترا.' : 'أهلًا بيك في مونترا.';
  return opts.business
    ? `${hello} تحب أعرضلك الطلبات الجديدة، ولا طلبات متجرك، ولا تبعت عرض سعر؟`
    : `${hello} محتاج إيه؟ قطعة غيار، ولا عرض سعر، ولا فني أو شركة للتركيب والصيانة؟`;
}
