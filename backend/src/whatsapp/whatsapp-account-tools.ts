/**
 * «العميل يتعامل من الواتساب ويعمل أي حاجة»: the site assistant's account tools
 * (chat/agent/account-tools.ts) in a WhatsApp chat. Pure helpers here (spec:
 * whatsapp-account-tools.spec.ts); whatsapp-bot-tools.ts binds them to one chat.
 *
 * Differences from the site: no «تأكيد» button (the customer writes «تمام», then
 * `confirm_action` runs the stored action), and no cards (links and contacts go
 * back to the model as plain data).
 */
import type { ChatCard, CardLink } from '../chat/agent/chat-cards';
import type { ToolDeclaration } from '../chat/tools/tool-declarations';

/** A prepared action waits this long for the customer's «تمام» in the chat. */
export const WA_PENDING_TTL_MS = 60 * 60_000;

/** WhatsApp has its own version of these (cart links, chat photos). */
const HAS_OWN_VERSION = new Set(['get_my_orders', 'get_my_requests', 'get_my_cart', 'create_part_request', 'request_technician']);

/** Reads never open an account; anything else the customer asks for does. */
export const accountToolsForWhatsApp = <T extends { name: string }>(declarations: T[]): T[] => declarations.filter((d) => !HAS_OWN_VERSION.has(d.name));

/** Screens a sign-in link may open. */
export const SIGN_IN_PAGES: Record<string, string> = {
  account: '/profile',
  orders: '/orders',
  requests: '/market/requests',
  new_quote_request: '/market',
  technician: '/technicians/request',
  used_listing: '/used/new',
  my_used_listings: '/used/mine',
  tenders: '/tenders',
  new_tender: '/tenders/new',
  cabin: '/design-cabin',
  support: '/support',
};

export const WHATSAPP_ACCOUNT_DECLARATIONS: ToolDeclaration[] = [
  {
    name: 'confirm_action',
    description:
      'ينفّذ (أو يلغي) آخر إجراء اتجهّز للعميل في الشات ده واتعرض عليه ملخصه. استخدمها بس بعد ما العميل يكتب موافقة صريحة في رسالة جديدة. decision = CANCEL لو قال لأ.',
    parameters: { type: 'object', properties: { decision: { type: 'string', enum: ['CONFIRM', 'CANCEL'] } }, required: ['decision'] },
  },
  {
    name: 'send_sign_in_link',
    description:
      'يبعت للعميل رابط يدخّله على حسابه في الموقع من غير كود (صالح 15 دقيقة ولمرة واحدة). استخدمها لو طلب يفتح حسابه، أو عايز حاجة ماتتعملش من الشات (تصميم كابينة، رفع ملفات أو إيصال، تعديلات كتير). الرابط بيتبعت لوحده تحت ردك: ماتكتبش رابط من عندك.',
    parameters: { type: 'object', properties: { page: { type: 'string', enum: Object.keys(SIGN_IN_PAGES), description: 'الصفحة اللي تفتح بعد الدخول' } } },
  },
];

const absolute = (link: CardLink | undefined, clientUrl: string, traderUrl: string): string | undefined =>
  link?.web ? `${clientUrl}${link.web}` : link?.portal ? `${traderUrl}${link.portal}` : undefined;

/** What the site shows as cards, as short data the model can write in a message. Confirm cards are already in the tool's own result. */
export function cardsAsData(cards: ChatCard[], clientUrl: string, traderUrl: string) {
  return cards
    .filter((c) => c.kind !== 'confirm')
    .map((c) => {
      const link = absolute((c as { link?: CardLink }).link, clientUrl, traderUrl);
      if (c.kind === 'contact') return { title: c.title, phone: c.phone, whatsapp: c.whatsappUrl, ...(link ? { link } : {}) };
      if (c.kind === 'offers' || c.kind === 'list') {
        const rows = c.rows
          .map((r) => ({ title: r.title, link: absolute(r.link, clientUrl, traderUrl) }))
          .filter((r) => r.link && r.link !== link);
        return { title: c.title, ...(link ? { link } : {}), ...(rows.length ? { rows } : {}) };
      }
      return { title: (c as { title: string }).title, ...(link ? { link } : {}) };
    });
}

/** The sign-in link goes under the reply as is; the model never sees it. */
export function withSignInLink(body: string, url: string | null | undefined): string {
  if (!url) return body;
  const tail = `🔑 افتح حسابك (صالح 15 دقيقة): ${url}`;
  const head = body.trim().slice(0, 3500);
  return head ? `${head}\n\n${tail}` : tail;
}

/** A sent sign-in link never goes back to the model with the chat history. */
export const hideSignInLinks = (text: string): string => text.replace(/(\/enter#)[A-Za-z0-9_-]+/g, '$1…');
