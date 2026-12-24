/**
 * What an answer must pass before a customer reads it (web, apps and WhatsApp).
 *
 * Seen on the live assistant (2026-12-24): a Chinese word inside an Egyptian
 * sentence, and three products with prices and stock that are in no catalogue.
 * The prompt forbids both, but a model can ignore its prompt, so the server
 * checks the text itself:
 *
 *  - foreign  letters of a script other than Arabic or Latin that nobody used in
 *             this conversation (Greek passes: Ω, µ, φ are units and symbols)
 *  - prices   money that is in no tool result, not in the company card and was
 *             not said in the conversation
 *  - claims   «لقيت…», «متوفر فورًا» when nothing was looked up yet
 *  - dialect  Gulf words the customer did not use (worth one rewrite, never removed)
 *
 *  - denied   «مافيش واير 8 مم في الكتالوج» right after the search found some: the model is shown their names
 *             and says which it is, or what differs. If the customer's own words are in the name of one of
 *             them (part-request.ts) and it still denies it, he gets the matches themselves.
 *
 * chat.service.ts asks the model once to correct itself, then takes out what is
 * still wrong. Pure: no model, no database (spec: reply-guard.spec.ts).
 */
/** Everything the answer may rely on. */
export interface KnownFacts {
  /** The conversation, the company card and the tool results, as one text. */
  text: string;
  /** Every number in them. */
  numbers: ReadonlySet<number>;
  /** The numbers that are money there. */
  prices: readonly number[];
  /** The percentages there (deposit, discount, tax). */
  percents: readonly number[];
  /** The customer wrote an amount in words («عشرين ألف»): amounts cannot be compared. */
  amountsInWords: boolean;
  /** A tool answered this turn, or there is an earlier answer to go back to. */
  lookedUp: boolean;
}

export interface ReplyProblems {
  foreign: string[];
  prices: number[];
  claims: string[];
  dialect: string[];
  /** Names of what was found, when the answer says there is none and names none of them. */
  denied: string[];
}

const FOREIGN = /(?:(?=\p{L})[^\p{Script=Arabic}\p{Script=Latin}\p{Script=Greek}\p{Script=Common}\p{Script=Inherited}]\p{M}*)+/gu;
const GULF =
  /(?<!\p{L})(?:شنو|شنهو|وش|ويش|إيش|ايش|إش|أبغى|ابغى|ابغي|تبغى|تبغي|يبغى|الحين|دحين|حياك|حياكم|وغلا|شلون|شلونك|تشتي|هسه|هسة)(?!\p{L})/gu;

/** «لو لقيت الباب…» is about the customer, not a find. */
const CLAIM = /(?<!\p{L}|(?:لو|إذا|اذا|لما)\s+)(?:لقيت|لقينا|متوفرة? (?:فور|حالي|في \d)\p{L}*|in stock)(?!\p{L})/giu;

const NUM = String.raw`(\d[\d,]*(?:\.\d+)?)(?![\d,.]*\d)`;
/** An amount of money is a number of its own: not the 3 of «AK3», nor of «3ard» in Arabic written in Latin letters. */
const AMOUNT = String.raw`(?<![A-Za-z])${NUM}(?!(?!(?:EGP|LE|SAR|USD|gen|gin|gn|pound)|mm|kg|k\b)[A-Za-z])`;
const SCALE = String.raw`(?:\s*(ألف|الف|آلاف|الاف|مليون|ملايين)(?!\p{L}))?`;
const CURRENCY = String.raw`(?:ج\s?\.\s?م|جني[هةا]|ج(?!\p{L})|EGP|L\.?E(?![A-Za-z])|g(?:e|i)?ne?e?i?h|pounds?|ريال|دولار|USD|SAR|\$)`;
/** After «السعر: 12 …» these make the number a quantity, not money. */
const UNIT = String.raw`(?:%|٪|يوم|أيام|ايام|أسبوع|شهر|سنة|ساعة|ساعات|حصان|كيلو|كجم|راكب|ركاب|فرد|أفراد|دور|أدوار|متر|مم|سم|قطع|عرض|عروض|تاجر|تجار|HP|kW|kg|mm)`;
const NUMBERS = new RegExp(`${NUM}${SCALE}`, 'gu');
const MONEY = new RegExp(`${AMOUNT}${SCALE}\\s*${CURRENCY}`, 'giu');
const MONEY_BEFORE = new RegExp(`(?:EGP|\\$)\\s*${NUM}${SCALE}`, 'giu');
const PRICED = new RegExp(`(?:السعر|سعر|سعره|سعرها|بسعر|التكلفة|price)[^\\d\\n]{0,12}${AMOUNT}${SCALE}(?!\\s*${UNIT})`, 'giu');
const AMOUNT_WORDS = /(?<!\p{L}|\d\s*)(?:ألف|الف|ألفين|الفين|آلاف|الاف|مليون|(?:تلت|ربع|خمس|ست|سبع|تمن|تسع)ميت?[ةه]?)(?!\p{L})/u;
const PERCENT = /(\d+(?:\.\d+)?)\s*[%٪]/g;
const PRICE_KEY = /price|total|amount|cost|fee|deposit|balance|budget/i;
const PERCENT_KEY = /percent|pct|rate/i;

/** Eastern digits and separators as Latin ones, so «٢٨٠» and «280», «1،200» and «1,200» are the same number. */
const latinDigits = (s: string): string =>
  s
    .replace(/[\u0660-\u0669]/g, (d) => String(d.charCodeAt(0) - 0x0660))
    .replace(/[\u06F0-\u06F9]/g, (d) => String(d.charCodeAt(0) - 0x06f0))
    .replace(/\u066C|(?<=\d)،(?=\d{3}(?!\d))/g, ',')
    .replace(/\u066B/g, '.');

const scaled = (raw: string, scale?: string): number => {
  const n = Number(raw.replace(/,/g, ''));
  return scale ? n * (/^مل/.test(scale) ? 1_000_000 : 1_000) : n;
};

const read = (text: string, pattern: RegExp): number[] => [...text.matchAll(pattern)].map((m) => scaled(m[1], m[2])).filter(Number.isFinite);

/** The money amounts written in a text. */
export function moneyIn(text: string): number[] {
  const t = latinDigits(text);
  return [...new Set([...read(t, MONEY), ...read(t, MONEY_BEFORE), ...read(t, PRICED)])];
}

function readData(value: unknown, key: string, prices: number[], percents: number[], depth = 0): void {
  if (depth > 8 || value === null || value === undefined) return;
  if (typeof value === 'number' || (typeof value === 'string' && /^\d+(\.\d+)?$/.test(value))) {
    if (PERCENT_KEY.test(key)) percents.push(Number(value));
    else if (PRICE_KEY.test(key)) prices.push(Number(value));
  } else if (typeof value === 'string') prices.push(...moneyIn(value));
  else if (Array.isArray(value)) value.forEach((v) => readData(v, key, prices, percents, depth + 1));
  else if (typeof value === 'object') for (const [k, v] of Object.entries(value)) readData(v, k, prices, percents, depth + 1);
}

const asText = (value: unknown): string => {
  try {
    return typeof value === 'string' ? value : (JSON.stringify(value) ?? '');
  } catch {
    return '';
  }
};

/**
 * @param said  what the customer wrote
 * @param given texts the model was handed (company card, memory, earlier answers)
 * @param data  tool arguments and results of this turn
 */
export function knownFacts(said: string[], given: string[], data: unknown[]): KnownFacts {
  const text = latinDigits([...said, ...given, ...data.map(asText)].join('\n'));
  const numbers = new Set<number>();
  for (const m of text.matchAll(NUMBERS)) {
    numbers.add(scaled(m[1]));
    if (m[2]) numbers.add(scaled(m[1], m[2]));
  }
  const prices = moneyIn([...said, ...given].join('\n'));
  const percents = [...text.matchAll(PERCENT)].map((m) => Number(m[1]));
  data.forEach((d) => readData(d, '', prices, percents));
  const unique = (list: number[]) => [...new Set(list)].filter((n) => n > 0);
  return {
    text,
    numbers,
    prices: unique(prices),
    percents: unique(percents),
    amountsInWords: said.some((s) => AMOUNT_WORDS.test(s)),
    lookedUp: data.length > 0 || said.length > 1,
  };
}

/**
 * A price the model was given, or plain arithmetic on what it was given: rounded, a percentage of it
 * (deposit, discount, tax), several of it with or without another price added (a cart and its
 * shipping), the difference of two offers.
 */
function isKnownAmount(amount: number, facts: KnownFacts): boolean {
  if (amount === 0 || facts.numbers.has(amount)) return true;
  const near = (b: number) => Math.abs(amount - b) <= Math.max(1, b * 0.01);
  const whole = (n: number) => Math.abs(n - Math.round(n)) < 0.0001;
  return facts.prices.some(
    (p) =>
      near(p) ||
      facts.percents.some((n) => near((p * n) / 100) || near(p * (1 - n / 100)) || near(p * (1 + n / 100))) ||
      [0, ...facts.prices].some((q) => {
        const rest = amount - q;
        return (p >= 20 && rest >= p && rest <= 100 * p && whole(rest / p)) || Math.abs(Math.abs(p - q) - amount) < 0.01;
      }),
  );
}

type FoundPart = { name?: string | null; nameAr?: string | null; price?: number | null };

/** @param found the parts this turn's search returned (not the merely near ones) */
export function reviewReply(reply: string, facts: KnownFacts, found: ReadonlyArray<FoundPart> = []): ReplyProblems {
  const unique = (found: IterableIterator<RegExpMatchArray>) => [...new Set([...found].map((m) => m[0]))].filter((w) => !facts.text.includes(w));
  return {
    foreign: unique(reply.matchAll(FOREIGN)),
    prices: facts.amountsInWords ? [] : moneyIn(reply).filter((a) => !isKnownAmount(a, facts)),
    claims: facts.lookedUp ? [] : unique(reply.matchAll(CLAIM)),
    dialect: unique(reply.matchAll(GULF)),
    denied: deniesWhatWasFound(reply, found) ? found.slice(0, 4).map((p) => p.nameAr || p.name || '').filter(Boolean) : [],
  };
}

/** The shop does not have it. «مفيش مشكلة», «مفيش رسوم» or «السعر مش متوفر» (a part sold on request) is not that. */
const NOT_THE_PART = String.raw`(?:أي\s+)?(?:ال)?(?:سعر|أسعار|اسعار|رسوم|مشكل|شحن|توصيل|ضمان|خصم|مانع|داعي|فرق|عرض|عروض)`;
const DENIAL = new RegExp(
  [
    String.raw`(?<!\p{L})(?:ما?فيش|لا يوجد|لا توجد)(?!\p{L}|\s+${NOT_THE_PART})[^.!؟?\n]{0,60}(?:كتالوج|متجر|متاح|متوفر|عندنا|حالي|دلوقتي|مخزون|بالظبط|بالضبط)`,
    String.raw`(?<!\p{L}|${NOT_THE_PART}\p{L}*\s+)(?:مش|غير) (?:موجود|متوفر|متاح)`,
    String.raw`(?<!\p{L})(?:ما?عندناش|مش عندنا|ليس لدينا|مش لاقي|ملقيتش|مالقيتش|لم أجد)(?!\p{L})`,
    String.raw`\b(?:not available|out of catalogue|(?:do not|don't) have|(?:could not|couldn't|did not|didn't) find|no (?:exact )?match)`,
  ].join('|'),
  'iu',
);

/** The answer says the shop does not have it. */
export const deniesIt = (reply: string): boolean => DENIAL.test(reply);

/** …although the search found parts, and it names none of them. */
export function deniesWhatWasFound(reply: string, found: ReadonlyArray<FoundPart>): boolean {
  if (!found.length || !deniesIt(reply)) return false;
  const prices = moneyIn(reply);
  const named = (n?: string | null) => !!n && reply.includes(n);
  return !found.some((p) => named(p.nameAr) || named(p.name) || (!!p.price && prices.includes(Number(p.price))));
}

export const hasProblems = (p: ReplyProblems): boolean => p.foreign.length + p.prices.length + p.claims.length + p.dialect.length + p.denied.length > 0;

/** Products, prices or stock that came from nowhere. */
export const isInvented = (p: ReplyProblems): boolean => p.prices.length + p.claims.length > 0;

/** The one correction the model gets: what is wrong and what to do instead, in the language of its answer. */
export function correctionFor(p: ReplyProblems, reply: string): string {
  if (!/\p{Script=Arabic}/u.test(reply)) {
    const out = ['[System note] Your last answer cannot be sent.'];
    if (p.foreign.length) out.push(`It has words in another language (${p.foreign.join(', ')}): write it again in English only.`);
    if (p.denied.length) out.push(`It says there is none, but the search returned: ${p.denied.join('; ')}. If one of them is what was asked for, say it is there; if not, say in one line what differs and name the nearest one.`);
    if (isInvented(p)) out.push(`It has products or prices that no tool returned (${[...p.prices, ...p.claims].join(', ')}). Never write a product or a price of your own: call search_parts first; with no result, say so in one line and offer to ask the traders for a price.`);
    return [...out, 'Send only the new answer, with no apology and no mention of this note.'].join(' ');
  }
  const out = ['[ملاحظة من النظام] ردك اللي فات مش هينفع يتبعت.'];
  if (p.foreign.length) out.push(`فيه كلام بلغة تانية (${p.foreign.join('، ')}): اكتبه تاني كله بالعامية المصرية.`);
  if (p.dialect.length) out.push(`فيه كلام مش مصري (${p.dialect.join('، ')}): قوله زي ما المصريين بيقولوه.`);
  if (p.denied.length) out.push(`بتقول إن القطعة مش موجودة، والبحث رجّع: ${p.denied.join('؛ ')}. لو واحدة منهم هي المطلوبة قول إنها موجودة، ولو مش هي بالظبط قول الفرق في سطر واذكر أقرب واحدة باسمها.`);
  if (isInvented(p)) out.push(`فيه منتجات أو أسعار مارجعتش من أي أداة (${[...p.prices, ...p.claims].join('، ')}). ماتكتبش منتج ولا سعر من عندك: نادِ search_parts الأول، ولو مفيش نتيجة قول كده في سطر واعرض تطلب عرض سعر من التجار.`);
  return [...out, 'ابعت الرد الجديد بس، من غير اعتذار ومن غير ما تذكر الملاحظة دي.'].join(' ');
}

/** After . ! ؟ … (not the «1.» of a numbered line) or a line break. */
const SENTENCE_END = /(?<=[^\d.!?؟…][.!?؟…]+)(?=\s|<|$)|(?<=\n)/u;
const EMPTY_TAG = /<(b|i|em|strong|p|li|ul|ol)>\s*<\/\1>/g;

/** The reply without the sentences that hold one of `bad`; '' when too little is left to say anything. */
export function dropSentences(reply: string, bad: string[]): string {
  if (!bad.length) return reply;
  let text = reply
    .split(SENTENCE_END)
    .map((s) => (bad.some((b) => s.includes(b)) ? (s.match(/<[^>]+>/g) ?? []).join('') + (s.endsWith('\n') ? '\n' : '') : s))
    .join('');
  for (let before = ''; before !== text; ) {
    before = text;
    text = text.replace(EMPTY_TAG, '');
  }
  text = text.replace(/\n{3,}/g, '\n\n').trim();
  return (text.replace(/<[^>]*>/g, '').match(/\p{L}/gu) ?? []).length >= 8 ? text : '';
}

/** Letters of another script taken out of text the model reads again (earlier answers, the summary). */
export const stripForeign = (text: string): string => text.replace(FOREIGN, '').replace(/ {2,}/g, ' ');

/** Full-width punctuation («，» «？») as the marks an Arabic or English sentence uses. */
export function plainPunctuation(text: string): string {
  const arabic = /\p{Script=Arabic}/u.test(text);
  const marks: Record<string, string> = { '，': arabic ? '،' : ',', '、': arabic ? '،' : ',', '？': arabic ? '؟' : '?', '；': arabic ? '؛' : ';', '。': '.' };
  return text
    .replace(/[，、？；。]/g, (c) => marks[c])
    .replace(/[「『《【]/g, arabic ? '«' : '"')
    .replace(/[」』》】]/g, arabic ? '»' : '"')
    .replace(/[\uFF01-\uFF5E]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xfee0));
}

/**
 * The same words over and over: «كارت كاس بس بس بس بس بس بس…» for a whole screen (the live assistant, 2026-12-24).
 * The model is stuck, so what it wrote is no answer (llm/openai.service.ts asks the spare one).
 */
const LOOP = /(?<!\S)((?=\S*\p{L})\S{1,60}(?:\s+\S{1,60}){0,3}?)(?:\s+\1){5,}(?!\S)/u;
export const repeatsItself = (text: string): boolean => LOOP.test(text);

/** One emoji with its marks. ™ © ® and arrows are text and stay. */
const EMOJI = String.raw`(?:[\p{Emoji_Presentation}\u2600-\u27BF]|\p{Extended_Pictographic}(?=\uFE0F))[\p{Emoji_Modifier}\uFE0F\u200D]*`;
const EMOJI_RUN = new RegExp(`[^\\S\\n]*(?:${EMOJI}[^\\S\\n]*)+`, 'gu');

/** The answer without emoji, like every other screen of Montra (docs/MONTRA_DESIGN_SYSTEM.md). */
export function withoutEmoji(text: string): string {
  return text
    .replace(/([\d#*])\uFE0F?\u20E3\s*/gu, '$1. ')
    .replace(EMOJI_RUN, (run: string, at: number, all: string) => {
      const next = all.slice(at + run.length, at + run.length + 1);
      // Nothing at the edge of a line or before a mark; one space between two words.
      return at === 0 || all[at - 1] === '\n' || !next || /[\n.,:;!?،؛؟<]/.test(next) ? '' : ' ';
    });
}
