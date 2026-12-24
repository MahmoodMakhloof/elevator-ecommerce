/**
 * The fault code a message asks about: «كارت كاس ظاهر عليه كود 16», «error E35», «E04».
 *
 * A code's meaning comes from the reviewed library or not at all (docs/FAULT_CODES.md): the same number
 * means something else on another card. So the server looks it up before the model answers, and tells
 * the model when it is not there (chat.service.ts). Pure (spec: fault-request.spec.ts).
 */
const NUMBER = String.raw`([a-z]{0,3}[ .-]?\d{1,4})(?![\d%])`;
const NAMED = new RegExp(String.raw`(?:كود|الكود|بكود|خطأ|خطا|الخطأ|ايرور|إيرور|error|fault|code)\s*(?:العطل|عطل|الخطأ|رقم|no\.?|:|#|=|هو)*\s*${NUMBER}`, 'iu');
/** The code alone: a letter first, so «16» or «2024» by itself is not one. */
const ALONE = new RegExp(String.raw`^\s*([a-z]{1,3}[ .-]?\d{1,3})\s*[؟?]?\s*$`, 'iu');
/** Codes that are not faults. */
const OTHER_CODES = /خصم|كوبون|تفعيل|تحقق|تأكيد|دخول|دعو|دولة|الدوله|بريد|منتج|صنف|كيو ?ار|\bqr\b|otp|coupon|discount|verif|promo|zip|postal|country/i;

const latin = (s: string): string => s.replace(/[\u0660-\u0669]/g, (d) => String(d.charCodeAt(0) - 0x0660)).replace(/[\u06F0-\u06F9]/g, (d) => String(d.charCodeAt(0) - 0x06f0));

export function askedFaultCode(text: string | null | undefined): { code: string; text: string } | null {
  const said = latin((text ?? '').trim());
  if (!said || said.length > 300 || OTHER_CODES.test(said)) return null;
  const code = (NAMED.exec(said) ?? ALONE.exec(said))?.[1]?.trim();
  return code ? { code: code.replace(/^[ .-]+/, ''), text: said } : null;
}
