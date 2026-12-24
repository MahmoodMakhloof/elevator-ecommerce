/**
 * The words to look up when a message asks for a part: «عايز كالون باب», «بكام انفرتر 11 كيلو؟», «واير 8 مم».
 *
 * The assistant's first rule is to search before it answers. The live model skipped it on three of four
 * such questions (2026-12-24): it asked for the brand and showed nothing, with 40 inverters in the
 * catalogue. So the server looks first and hands the model what it found (chat.service.ts).
 *
 * Only a plain request counts. Work, faults, orders, selling and «ازاي / ليه / الفرق» are left to the
 * model and its own tools. Pure (spec: part-request.spec.ts).
 */
import { searchTokens } from '../../common/arabic-search.util';

const words = (list: string): ReadonlySet<string> => new Set(list.split(/\s+/).flatMap((w) => searchTokens(w)));

/** Asking to have it. */
const ASKING = words(`
  عايز عاوز عايزه عاوزه عايزين عاوزين محتاج محتاجه محتاجين اريد أبغى ابغى ابي بدي مطلوب نفسي حابب
  عندكم عندكو عندك عندكوا بكام سعر السعر اسعار بتبيعوا اشتري أشتري شراء اطلب أطلب هات هاتلي وريني ورينى
  need want buy price have sell looking
`);

/** Said around the part's name, never part of it. */
const AROUND = words(`
  لو سمحت سمحتم سمحتوا من فضلك فضلكم ممكن انا إحنا احنا كنت حضرتك حضرتكم يا باشا هندسه بشمهندس معلم اخي استاذ ريس
  السلام عليكم ورحمه الله وبركاته صباح مساء الخير النور اهلا هلا مرحبا ازيك ازيكم هاي هلو
  للمصعد للاسانسير للأسانسير للاصانصير المصعد مصعد المصاعد مصاعد اسانسير الاسانسير أسانسير الأسانسير اسانسيرات الاسانسيرات كامل وش شو بتاع بتاعت بتاعي بتاعتي
  هل فيه في موجود موجوده متوفر متوفره متاح متاحه جديد جديده كويس كويسه واحد واحده اي أي نوع حاجه كام ثمن تمن عن على
  دلوقتي النهارده ضروري بسرعه شكرا
  hi hello please a an the for of elevator elevators lift lifts do does you your i we am are how much is me some any there
`);

/** Another kind of question: the words above do not make it a request for a part. */
const OTHER =
  /تركيب|تركب|اركب|صيان|تصليح|يصلح|اصلح|فني|مهندس |شرك|مشروع|كابين|عقد|معاين|مقاس[هي]|تصميم|عطل|مشكل|بيقف|واقف|وقف|مش |مبي|بيعمل|صوت|بيهز|بيسخن|بيفصل|محبوس|محتجز|عالق|خربان|بايظ|كسر|ابيع|بيع|مستعمل|طلبي|طلبات|اوردر|حساب|رصيد|محفظ|تتبع|شحن|توصيل|ضمان|استرجاع|مرتجع|مساعد|اكلم|اتواصل|تواصل|رقم|تليفون|واتس|كتالوج|فاتور|مندوب|فرع|فروع|خصم|عرض سعر|عروض|اشتغل|وظيف|تاجر|تسجيل|اسجل|كود|ازاي|كيف|ليه|لماذا|ايه|ما هو|ما هي|يعني|فرق|اعرف|معلوم|شرح|احسن|افضل|انسب|install|maint|repair|technician|company|cabin|project|fault|error|stuck|noise|order|ship|deliver|warrant|return|difference|what is|why|used/i;

/** Alone these say how big, not what. */
const MEASURES = words('كيلو كجم كج طن وات فولت امبير فاز حصان راكب ركاب فرد افراد دور ادوار متر سم مم بوصه لفه قطعه kg kw hp mm cm m v a person floor');

export interface PartRequest {
  /** What to search for, as the customer wrote it. */
  phrase: string;
}

/**
 * @param first the customer's first message here: a part's name alone is a request then; later it can
 *              be the answer to a question («شنايدر», «11 كيلو»), which only the model can place
 */
export function askedPart(text: string | null | undefined, opts: { first: boolean }): PartRequest | null {
  const said = (text ?? '').trim();
  if (!said || said.length > 120) return null;
  const tokens = searchTokens(said);
  if (OTHER.test(` ${tokens.join(' ')} `)) return null;
  const name = tokens.filter((t) => !ASKING.has(t) && !AROUND.has(t));
  const asks = tokens.some((t) => ASKING.has(t));
  if (!asks && !opts.first) return null;
  if (!name.length || name.length > 7) return null;
  if (!name.some((t) => t.length >= 3 && !/^\d/.test(t) && !MEASURES.has(t))) return null;
  return { phrase: name.join(' ') };
}
