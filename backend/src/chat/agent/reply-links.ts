/**
 * Montra's own links in an answer, as cards the customer can tap. The chats of the site and the apps show an
 * answer as plain text (nothing in it can inject a link), so «[التفاصيل](https://montralift.com/…)» reached
 * people as brackets and an address. Pure (spec: reply-links.spec.ts).
 */
import type { AgentLocale } from './agent-copy';
import { boundCards, type InfoCard } from './chat-cards';

type Title = Record<AgentLocale, string>;
/** Site path → the app's screen for it (none: the app opens the page), and a name when the answer gives none. */
const PAGES: Array<[RegExp, ((m: RegExpExecArray) => string) | null, Title]> = [
  [/^\/fault-codes(?:\/[^/]+){0,3}$/, (m) => (m[0].split('/').length === 5 ? m[0] : '/fault-codes'), { ar: 'أكواد الأعطال', en: 'Fault codes' }],
  [/^\/guides(?:\/[^/]+)?$/, (m) => m[0], { ar: 'دليل الصيانة', en: 'Maintenance guide' }],
  [/^\/items\/([^/]+)$/, (m) => `/shop/item/${m[1]}`, { ar: 'صفحة القطعة', en: 'The part' }],
  [/^\/(?:services\/book|technicians\/request)$/, () => '/technicians/request', { ar: 'اطلب فنيًا', en: 'Request a technician' }],
  [/^\/technicians$/, () => '/technicians', { ar: 'الفنيون والشركات', en: 'Technicians and companies' }],
  [/^\/technicians\/(jobs|contracts)$/, (m) => m[0], { ar: 'طلباتك من الفنيين والشركات', en: 'Your technician requests' }],
  [/^\/(?:studio|design-cabin)$/, () => '/project/studio', { ar: 'صمّم كابينتك', en: 'Design your cabin' }],
  [/^\/projects\/new$/, () => '/project/new', { ar: 'مشروع جديد', en: 'New project' }],
  [/^\/elevator-price-calculator$/, () => '/project/calculator', { ar: 'حاسبة سعر المصعد', en: 'Elevator price calculator' }],
  [/^\/market$/, () => '/request/new', { ar: 'اطلب عرض سعر', en: 'Ask for quotes' }],
  [/^\/(?:market\/requests|requests)$/, () => '/requests', { ar: 'طلباتي', en: 'My requests' }],
  [/^\/orders$/, () => '/shop/orders', { ar: 'طلبات المتجر', en: 'My orders' }],
  [/^\/cart$/, () => '/shop/cart', { ar: 'السلة', en: 'Cart' }],
  [/^\/cart\/quote$/, () => '/shop/quote', { ar: 'ابعت طلب عروض الأسعار', en: 'Send the quote request' }],
  [/^\/tenders\/new$/, () => '/tender/new', { ar: 'مناقصة جديدة', en: 'New tender' }],
  [/^\/used$/, (m) => m[0], { ar: 'سوق المستعمل', en: 'Used market' }],
  [/^\/used\/new$/, (m) => m[0], { ar: 'أضف إعلان مستعمل', en: 'Sell a used part' }],
  [/^\/support$/, () => '/support', { ar: 'الدعم', en: 'Support' }],
  [/^\/[a-z0-9][^?#]*$/i, null, { ar: 'افتح الصفحة', en: 'Open the page' }],
];
/** Link words that say nothing about where they lead. */
const VAGUE = /^(?:ال)?(?:رابط|رابط مباشر|صفحة|هنا|من هنا|اضغط هنا|افتح|لينك|link|here|click here|page)$/iu;
/** A label that only says «link»: nothing of it is worth keeping once the card is there. */
const JUST_LINK = /^(?:ال)?(?:رابط(?: مباشر)?|لينك|link)$/iu;
/** What is left of a line once its link is taken out: «رابط الدليل:», «للمزيد من التفاصيل:», «- ». */
const LEAD_IN = /^[\s\-•*>\d.]*(?:[\p{L}\p{N}\s«»"'،,()]{0,60}[:：])?[\s.،,()*_\-–—\p{Extended_Pictographic}\uFE0F]*$/u;
/** A line that only points at the link on the next one: «من هنا:», «الرابط:». */
const POINTER = /^[\s\-•*>]*(?:(?:من|على|في)\s+)?(?:هنا|(?:ال)?(?:رابط|لينك|صفحة)(?:\s+(?:ده|دي|التالي|التالية))?|here|link)\s*[:：]\s*$/iu;

/** «[label](address)» as «label: address», where an answer is plain text only (WhatsApp, a business account). */
export const plainLinks = (text: string): string => text.replace(/\[([^\]\n]{1,120})\]\((https?:\/\/[^\s)]+)\)/g, '$1: $2');

export function linksToCards(text: string, siteUrl: string, locale: AgentLocale): { text: string; cards: InfoCard[] } {
  const host = /^https?:\/\/(?:www\.)?([^/]+)/i.exec(siteUrl)?.[1]?.toLowerCase();
  if (!host) return { text: plainLinks(text), cards: [] };
  const cards: InfoCard[] = [];
  const take = (url: string, label?: string): boolean => {
    const m = /^https?:\/\/(?:www\.)?([^/?#]+)([^?#]*)(\?[^#]*)?/i.exec(url);
    if (!m || m[1].toLowerCase() !== host) return false;
    const path = (m[2].replace(/\/+$/, '') || '/') as string;
    if (path === '/') return false;
    const page = PAGES.find(([re]) => re.test(path));
    if (!page) return false;
    const [re, app, name] = page;
    const said = (label ?? '').replace(/[*_`]/g, '').trim();
    const title = said && !VAGUE.test(said) && !/^https?:/i.test(said) ? said.slice(0, 80) : name[locale];
    if (!cards.some((c) => c.link?.web === `${path}${m[3] ?? ''}`)) {
      cards.push({ kind: 'link', title, link: { web: `${path}${m[3] ?? ''}`, ...(app ? { app: app(re.exec(path)!) } : {}) } });
    }
    return true;
  };
  const lines = text.split('\n').map((line) => {
    let taken = false;
    const label = line.replace(/\[([^\]\n]{1,120})\]\((https?:\/\/[^\s)]+)\)/g, (all, said: string, url: string) => {
      if (!take(url, said)) return `${said}: ${url}`;
      taken = true;
      return JUST_LINK.test(said.trim()) ? '\u0000\u0000' : `\u0000${said}\u0000`;
    });
    const bare = label.replace(/https?:\/\/[^\s)\]،,«»"<>]+/g, (url) => {
      const clean = url.replace(/[.:;!؟?]+$/, '');
      if (!take(clean)) return url;
      taken = true;
      return '\u0000\u0000';
    });
    if (!taken) return bare;
    // Only the link, or words that lead to it: the card says it all. Inside a sentence its words stay.
    if (LEAD_IN.test(bare.replace(/\u0000[^\u0000]*\u0000/g, '').trim())) return null;
    return bare
      .replace(/\u0000/g, '')
      .replace(/\(\s*\)/g, '')
      .replace(/\s*[:：]\s*$/, '')
      // «من هنا: [رابط] — هتحتاج تسجّل» keeps its words without the colon that led to the link.
      .replace(/\s*[:：]\s*(?=[—–\-.،,؛;])/g, ' ')
      .replace(/ +(?=[.،,؛;])/g, '')
      .replace(/ {2,}/g, ' ')
      .trimEnd();
  });
  const kept = lines.filter((l, i) => l !== null && !(POINTER.test(l) && lines.slice(i + 1).find((next) => next === null || next.trim()) === null));
  const out = kept.join('\n').replace(/\n{3,}/g, '\n\n').trim();
  return { text: out || text, cards: boundCards(cards) as InfoCard[] };
}
