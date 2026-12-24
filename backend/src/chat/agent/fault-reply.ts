/**
 * What the assistant says about a fault code: the library's own words, or that the code is not there
 * (docs/FAULT_CODES.md). The same number means another fault on another card, and the model filled the gap
 * with a meaning or a cause of its own, so a message that is only about a code is answered from here, and
 * the model's answer to a longer one is checked against the library. Pure (spec: fault-reply.spec.ts).
 */
import { normalizeSearchText } from '../../common/arabic-search.util';
import type { AgentLocale } from './agent-copy';
import type { FaultAsked } from './fault-request';

export interface FaultFound {
  /** NAMED: a card of the library · OTHER: a card it does not have · UNKNOWN: no card was named. */
  board: string;
  boards: string[];
  codes: Array<{ code: string; board: string; meaningAr: string; meaningEn: string | null; page: string }>;
  /** The codes page of the site. */
  library: string;
}

export interface FaultLink {
  title: string;
  url: string;
}

const BUYING = /(^| )(عايز|عاوز|محتاج|اشتري|شراء|بكام|سعر|اسعار|ثمن|تمن|اطلب|طلب|غيرت|غيرنا|ركبت|بدلت|جربت|buy|price|cost|order|need|replaced|changed|tried)( |$)/;
const ASKING = /(^| )(عايز|عاوز|محتاج|نفسي|need to|want to|i need|i want) (اعرف|افهم|معني|معرفه|تفسير|know|understand)(?= |$)/g;

/** Nothing else in the message: no part to buy, nothing already tried. */
export function onlyAboutCode(text: string): boolean {
  const said = normalizeSearchText(text).replace(ASKING, ' ');
  return said.length <= 140 && !BUYING.test(said);
}

/** The answer, and the page to open with it. Null while the library is empty. */
export function faultReply(asked: FaultAsked, found: FaultFound, locale: AgentLocale): { text: string; links: FaultLink[] } | null {
  if (!found.boards.length) return null;
  const en = locale === 'en';
  const have = found.boards.join(en ? ', ' : '، ');
  const library: FaultLink = { title: en ? 'Fault codes' : 'أكواد الأعطال', url: found.library };

  if (asked.display === 'SHAPE') {
    return {
      text: en
        ? `Open the fault codes page and press the lit bars as you see them on the card's display: the meaning appears at once.\nAvailable now: ${have}.`
        : `افتح صفحة أكواد الأعطال واضغط الخطوط المنوّرة زي ما هي على شاشة الكارت، وهيظهرلك المعنى على طول.\nالمتاح دلوقتي: ${have}.`,
      links: [library],
    };
  }

  // As the library writes it: «04» for «4» or «KAS 4».
  const code = found.codes[0]?.code ?? asked.code;
  const what = asked.display === 'MOVING' ? (en ? 'A floor number that comes and goes' : 'رقم الدور اللي بيظهر ويختفي') : en ? `Code ${code}` : `كود ${code}`;
  if (found.codes.length) {
    const say = (c: FaultFound['codes'][number]) => (en && c.meaningEn ? c.meaningEn : c.meaningAr);
    const links = found.codes.slice(0, 3).map((c) => ({ title: en ? `Code ${c.code} on ${c.board}` : `كود ${c.code} على ${c.board}`, url: c.page }));
    const lines = found.codes.length === 1 ? [`${what} ${en ? 'on' : 'على'} ${found.codes[0].board} ${en ? 'means' : 'معناه'}: ${say(found.codes[0])}.`] : [`${what}:`, ...found.codes.slice(0, 5).map((c) => `- ${c.board}: ${say(c)}`)];
    lines.push(
      found.board === 'NAMED'
        ? en
          ? 'Inside the panel is work for a qualified technician. Shall I help you request the part, or a technician?'
          : 'الفحص جوّه لوحة الكنترول شغل فني مؤهل. تحب أساعدك تطلب القطعة، ولا فني؟'
        : en
          ? 'On another card the same number means something else. Which card do you have?'
          : 'لو كارتك نوع تاني، نفس الرقم له معنى مختلف. كارتك نوعه إيه؟',
    );
    return { text: lines.join('\n'), links };
  }

  if (found.board === 'OTHER') {
    return {
      text: en
        ? `We do not have the codes of this card yet, and the same number means something else on every card, so I will not guess.\nAvailable now: ${have}. You can send us the code from the codes page and we add it after checking.\nIf the lift is stopped, shall I help you request a technician?`
        : `أكواد الكارت ده لسه مش في مكتبتنا، ونفس الرقم معناه بيختلف من كارت لكارت، فمش هخمّن معناه.\nالمتاح دلوقتي: ${have}. تقدر تبعتلنا الكود من صفحة الأكواد ونضيفه بعد مراجعته.\nلو المصعد واقف، أساعدك تطلب فني؟`,
      links: [library],
    };
  }
  return {
    text: en
      ? `${what} is not among the codes we have (${have}). Check the number, or press the lit bars on the codes page if the display shows a shape.${found.board === 'NAMED' ? '' : '\nWhich card do you have?'}`
      : `${what} مش موجود في الأكواد اللي عندنا (${have}). راجع الرقم، ولو الشاشة عليها شكل مش رقم اضغط الخطوط المنوّرة في صفحة الأكواد.${found.board === 'NAMED' ? '' : '\nكارتك نوعه إيه؟'}`,
    links: [library],
  };
}

const NOT_THERE = /مش في|مش موجود|مش عندنا|مش متاح|مش متوفر|غير موجود|غير متاح|ليس في|لا يوجد|لسه ما|ماعندناش|not in|not have|do not|don t|isn t|not available|not found/;

/** The model's own answer about a code may go out: it has the library's meaning, or says there is none. */
export function saysWhatWasFound(reply: string, found: FaultFound): boolean {
  const said = normalizeSearchText(reply);
  if (!found.codes.length) return NOT_THERE.test(said);
  return found.codes.some((c) => said.includes(normalizeSearchText(c.meaningAr)) || (!!c.meaningEn && said.includes(normalizeSearchText(c.meaningEn))));
}

/** Lines that give a cause or a fix: the library has none, so they are the model's own. */
const OWN_CAUSE = /^[\s\-•*>#\d.]*\**\s*(?:ال)?(?:سبب|أسباب|اسباب|حل|علاج|cause|causes|probable cause|possible cause|solution|fix)(?:\s+[\p{L}]+){0,2}\s*\**\s*[:：]/iu;
export const withoutOwnCauses = (reply: string): string =>
  reply
    .split('\n')
    .filter((l) => !OWN_CAUSE.test(l))
    .join('\n')
    .trim();
