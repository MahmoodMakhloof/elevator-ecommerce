/**
 * The fault code a message asks about: «كارت كاس ظاهر عليه كود 16», «error E35», «E04», «fault OC», or what the
 * display does instead («رقم الدور بيظهر ويختفي»).
 *
 * A code's meaning comes from the reviewed library or not at all (docs/FAULT_CODES.md): the same number
 * means something else on another card. So the server looks it up before the model answers (chat.service.ts).
 * Pure (spec: fault-request.spec.ts).
 */
import { normalizeSearchText } from '../../common/arabic-search.util';

export interface FaultAsked {
  /** The code as written; empty when the display shows none (`display`). */
  code: string;
  /** The words that say which card it is. */
  text: string;
  /** MOVING: the floor number comes and goes · SHAPE: something the customer cannot read as a number. */
  display?: 'MOVING' | 'SHAPE';
}

const NAME = String.raw`(?:كود|الكود|بكود|خطأ|خطا|الخطأ|ايرور|إيرور|error|fault|code)\s*(?:العطل|عطل|الخطأ|رقم|no\.?|:|#|=|هو)*\s*`;
const NUMBER = new RegExp(String.raw`${NAME}([a-z]{0,3}[ .-]?\d{1,4})(?![\d%])`, 'iu');
/** An inverter's code in letters only. In capitals: «error on the display» names none. */
const LETTERS = new RegExp(String.raw`${NAME}([a-z]{2,4})(?![a-z\d])`, 'iu');
/** The code alone: a letter first, so «16» or «2024» by itself is not one. */
const ALONE = new RegExp(String.raw`^\s*([a-z]{1,3}[ .-]?\d{1,3})\s*[؟?]?\s*$`, 'iu');
/** Codes that are not faults. */
const OTHER_CODES = /خصم|كوبون|تفعيل|تحقق|تأكيد|دخول|دعو|دولة|الدوله|بريد|منتج|صنف|كيو ?ار|\bqr\b|otp|coupon|discount|verif|promo|zip|postal|country/i;

const FLOOR_NUMBER = /(^| )رقم( |$)|floor number/;
const COMES_AND_GOES = /(يظهر|بيظهر|ينور|بينور|يطلع|بيطلع).*(يختفي|يطفي|يروح)|يرعش|يفلش|يومض|فلاش|flash|blink/;
const DISPLAY = /(^| )(ال)?(شاشه|كارت|كارته|مبين|كنترول)( |$)/;
const SHAPE = /(^| )(ال)?(شكل|رمز|علامه|خطوط|شرط|شرطه)( |$)/;
const SHOWN = /(^| )(ظاهر|ظاهره|طالع|طالعه|طلع|بيظهر|بيطلع|مطلع|جايب|منور|منوره|بينور|عليه|عليها|غريب|غريبه)( |$)/;

const latin = (s: string): string => s.replace(/[\u0660-\u0669]/g, (d) => String(d.charCodeAt(0) - 0x0660)).replace(/[\u06F0-\u06F9]/g, (d) => String(d.charCodeAt(0) - 0x06f0));

export function askedFaultCode(text: string | null | undefined): FaultAsked | null {
  const said = latin((text ?? '').trim());
  if (!said || said.length > 300 || OTHER_CODES.test(said)) return null;
  const letters = LETTERS.exec(said)?.[1];
  const code = (NUMBER.exec(said) ?? ALONE.exec(said))?.[1]?.trim() ?? (letters && letters === letters.toUpperCase() ? letters : null);
  if (code) return { code: code.replace(/^[ .-]+/, ''), text: said };
  const words = normalizeSearchText(said);
  if (FLOOR_NUMBER.test(words) && COMES_AND_GOES.test(words)) return { code: '', text: said, display: 'MOVING' };
  if (DISPLAY.test(words) && SHAPE.test(words) && SHOWN.test(words)) return { code: '', text: said, display: 'SHAPE' };
  return null;
}

/** Answers to «كارتك نوعه إيه؟» that name no card. */
const NO_CARD = /^(لا|مش|ما|معرفش|مااعرفش|شكرا|تمام|اوك|اوكي|ok|okay|نعم|ايوه|اه|طيب|خلاص|عايز|عاوز|محتاج|no|yes|thanks|thank|i)( |$)/;

/** «كارتك نوعه إيه؟» «حسين»: the card's name, for the code asked just before it. */
export function carriedFault(messages: ReadonlyArray<{ role: string; text?: string }>): FaultAsked | null {
  const [before, answer, last] = messages.slice(-3);
  if (last?.role !== 'user' || answer?.role !== 'model' || before?.role !== 'user') return null;
  if (!/كارتك نوعه|اسم الكارت|نوع الكارت|which card/i.test(answer.text ?? '')) return null;
  const card = normalizeSearchText(last.text ?? '');
  if (!card || card.split(' ').length > 5 || NO_CARD.test(card)) return null;
  const asked = askedFaultCode(before.text);
  return asked ? { ...asked, text: `كارت ${last.text}` } : null;
}
