/**
 * Structured cards the assistant's replies carry (web ChatWidget, customer
 * app assistant). Labels are already localized; every card may link into the
 * screen that owns the thing it shows:
 *   web    — a frontend-client path (/orders/{id}, /market/requests/{id}…)
 *   portal — a frontend-trader path (business users)
 *   app    — an expo-router path in the app the role uses
 *
 * Cards are built only from tool results of the signed-in user's own data.
 * They never contain another user's personal data except a trader's business
 * contact the user explicitly revealed (`contact`).
 */

export interface CardLink {
  web?: string;
  portal?: string;
  app?: string;
}

export type CardTone = 'neutral' | 'info' | 'success' | 'warning' | 'danger';

export interface InfoCard {
  kind: 'order' | 'request' | 'job' | 'cabin_order' | 'ticket' | 'wallet' | 'rewards' | 'cart' | 'inbox' | 'done' | 'link';
  id?: string;
  title: string;
  subtitle?: string;
  badge?: { label: string; tone: CardTone };
  amount?: { value: number; currency: string };
  meta?: string[];
  link?: CardLink;
}

export interface ListRow {
  id: string;
  title: string;
  subtitle?: string;
  amount?: { value: number; currency: string };
  badges?: { label: string; tone: CardTone }[];
  link?: CardLink;
}

/** Several rows under one heading: offers on a request (compare), inbox requests, orders. */
export interface ListCard {
  kind: 'offers' | 'list';
  id?: string;
  title: string;
  subtitle?: string;
  rows: ListRow[];
  link?: CardLink;
}

/** A trader's numbers after the customer confirmed the reveal. */
export interface ContactCard {
  kind: 'contact';
  title: string;
  subtitle?: string;
  phone: string | null;
  whatsappUrl: string | null;
  link?: CardLink;
}

/** «تأكيد / إلغاء»: only POST /chat/actions/:id/confirm executes it. */
export interface ConfirmCard {
  kind: 'confirm';
  actionId: string;
  action: string;
  title: string;
  lines: string[];
  amount?: { value: number; currency: string };
  note?: string;
  expiresAt: string;
  confirmLabel: string;
  cancelLabel: string;
}

export type ChatCard = InfoCard | ListCard | ContactCard | ConfirmCard;

export const MAX_CARDS_PER_REPLY = 8;
export const MAX_ROWS_PER_CARD = 10;

const enc = encodeURIComponent;

/** Deep links per screen (frontend-client, frontend-trader, customer app, business app). */
export const links = {
  order: (id: string): CardLink => ({ web: `/orders/${enc(id)}`, app: `/shop/orders/${enc(id)}` }),
  orders: (): CardLink => ({ web: '/orders', app: '/shop/orders' }),
  cart: (): CardLink => ({ web: '/cart', app: '/shop/cart' }),
  /** The cart's parts without a price, sent to the traders as one request. */
  quoteCart: (): CardLink => ({ web: '/cart/quote', app: '/shop/quote' }),
  checkout: (): CardLink => ({ web: '/checkout', app: '/shop/checkout' }),
  request: (id: string): CardLink => ({ web: `/market/requests/${enc(id)}`, app: `/request/${enc(id)}` }),
  requests: (): CardLink => ({ web: '/market/requests', app: '/requests' }),
  offer: (requestId: string, offerId: string): CardLink => ({ web: `/market/requests/${enc(requestId)}`, app: `/request/offer/${enc(offerId)}` }),
  job: (id: string): CardLink => ({ web: `/technicians/jobs/${enc(id)}`, app: `/technicians/jobs/${enc(id)}` }),
  jobs: (): CardLink => ({ web: '/technicians/jobs', app: '/technicians/jobs' }),
  usedListing: (id: string): CardLink => ({ web: `/used/${enc(id)}`, app: `/used/${enc(id)}` }),
  usedListings: (): CardLink => ({ web: '/used/mine', app: '/used/mine' }),
  usedNew: (): CardLink => ({ web: '/used/new', app: '/used/new' }),
  tender: (id: string): CardLink => ({ web: `/tenders/${enc(id)}`, app: `/tender/${enc(id)}` }),
  tenders: (): CardLink => ({ web: '/tenders', app: '/tender' }),
  cabinOrder: (id: string): CardLink => ({ web: `/cabin-orders/${enc(id)}`, app: `/project/cabin-orders/${enc(id)}` }),
  ticket: (id: string): CardLink => ({ web: `/support/${enc(id)}`, app: `/support/${enc(id)}` }),
  support: (): CardLink => ({ web: '/support', app: '/support' }),
  wallet: (): CardLink => ({ web: '/wallet', app: '/shop/wallet' }),
  rewards: (): CardLink => ({ web: '/rewards', app: '/shop/loyalty' }),
  traderRequest: (id: string): CardLink => ({ portal: `/dashboard/market/${enc(id)}`, app: `/trader/request/${enc(id)}` }),
  traderInbox: (): CardLink => ({ portal: '/dashboard/market', app: '/trader/market' }),
  traderOrder: (id: string): CardLink => ({ portal: `/dashboard/orders/${enc(id)}`, app: `/trader/orders/${enc(id)}` }),
  traderOrders: (): CardLink => ({ portal: '/dashboard/orders', app: '/trader/orders' }),
  factoryCabinOrder: (id: string): CardLink => ({ portal: `/dashboard/cabin-orders/${enc(id)}`, app: `/factory/cabin-orders/${enc(id)}` }),
  factoryCabinOrders: (): CardLink => ({ portal: '/dashboard/cabin-orders', app: '/factory/cabin-orders' }),
};

/** Keeps a reply's cards bounded and drops malformed ones. */
export function boundCards(cards: ChatCard[]): ChatCard[] {
  return cards
    .filter((c) => c && typeof c === 'object' && typeof (c as { title?: unknown }).title === 'string')
    .map((c) => (c.kind === 'offers' || c.kind === 'list' ? { ...c, rows: c.rows.slice(0, MAX_ROWS_PER_CARD) } : c))
    .slice(-MAX_CARDS_PER_REPLY);
}
