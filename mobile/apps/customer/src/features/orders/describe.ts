/**
 * What one «طلباتي» entry says, the same way for every type: the part of the list it belongs
 * to, its name, its photo (or the icon of its type) and one line about where it stands. Pure,
 * so the screen and its rows only draw.
 *
 *   reply    something waits for the customer: offers to compare, a transfer, a contract or a visit
 *   running  open, nothing to do now
 *   done     finished, cancelled or expired
 */

import {
  assetUrl,
  formatDate,
  inReadingOrder,
  localizeCity,
  localizedName,
  placeLabel,
  relativeTime,
  type IconName,
  type Locale,
  type Money,
  type TFunction,
} from '@montra/core';
import type { Href } from 'expo-router';
import { orderRef, productImage, productName } from '../store/lib/format';
import type { ActivityItem, ActivityKind } from './activity';

export type ActivityGroup = 'reply' | 'running' | 'done';

export interface ActivityAsk {
  /** «3 عروض», «المطلوب تحويله». */
  title: string;
  /** Offers to compare; 0 when something else waits (a transfer, a contract). */
  offers: number;
  /** The amount under it: the best offer or what is due, with what stands before it («تبدأ من») or after it («شهريًا»). */
  price: { label: string | null; amount: Money; after?: string; currency: string; decimals?: number | null } | null;
  /** The button: «قارن العروض», «أكمل الدفع». */
  action: string;
  /** The same in one word, for a row's small button: «قارن», «أكمل». */
  short: string;
}

export interface ActivityView {
  group: ActivityGroup;
  /** The type in short: «طلب فني», «مناقصة». */
  kind: string;
  title: string;
  photo: string | null;
  icon: IconName;
  /** Under the name on a card: «عرض سعر · القاهرة · منذ 57 دقيقة». */
  meta: string;
  /** Under the name on a row: «طلب شراء MO-20418 · تم الشحن». */
  status: string;
  /** What waits for the customer (group `reply` only). */
  ask: ActivityAsk | null;
  href: Href;
}

const ICONS: Record<ActivityKind, IconName> = {
  request: 'time-outline',
  order: 'car-outline',
  job: 'construct-outline',
  tender: 'document-text-outline',
  cabin: 'elevator',
  contract: 'calendar-outline',
  service: 'construct-outline',
  maintenance: 'calendar-outline',
  project: 'business-outline',
  used: 'pricetag-outline',
  return: 'arrow-undo-outline',
};

const dots = (...parts: Array<string | null | undefined>) => parts.filter((p): p is string => !!p).join(' · ');
const money = (v: Money | null | undefined): v is Money => v !== null && v !== undefined && Number(v) > 0;

/** `t` for fixed copy, `mt` for copy that changes when Montra manages the country's market. */
export function describeActivity(item: ActivityItem, { t, mt, locale }: { t: TFunction; mt: TFunction; locale: Locale }): ActivityView {
  const kind = t(`nav.orders.short.${item.kind}`);
  const when = relativeTime(item.at, t);
  const compare = (offers: number) => ({
    action: t(offers > 1 ? 'roleHome.compare' : 'roleHome.customer.viewOffer'),
    short: t(offers > 1 ? 'roleHome.compareShort' : 'roleHome.reviewShort'),
  });
  const finish = (action: string) => ({ action, short: t('roleHome.finishShort') });
  const review = (action: string) => ({ action, short: t('roleHome.reviewShort') });
  const view = (v: Partial<ActivityView> & Pick<ActivityView, 'group' | 'title' | 'status' | 'href'>): ActivityView => ({
    kind,
    photo: null,
    icon: ICONS[item.kind],
    meta: dots(kind, when),
    ask: null,
    ...v,
    title: inReadingOrder(v.title, locale),
    status: inReadingOrder(v.status, locale),
  });

  switch (item.kind) {
    case 'request': {
      const d = item.data;
      const all = item.batch?.requests ?? [d];
      const open = all.filter((r) => r.status === 'OPEN');
      const offers = open.reduce((n, r) => n + (r.offersCount || 0), 0);
      const group = offers > 0 ? 'reply' : open.length > 0 ? 'running' : 'done';
      const place = localizeCity(d.city, locale) || placeLabel(d, locale);
      return view({
        group,
        title: item.batch ? t('market.batch.cardTitle', { count: item.batch.size }) : d.title,
        photo: item.batch ? null : assetUrl(d.images?.[0]),
        icon: item.batch ? 'layers-outline' : ICONS.request,
        meta: dots(kind, place, when),
        status: group === 'done' ? dots(kind, item.batch ? t('market.batch.ended') : t(`market.status.${d.status}`), when) : dots(kind, mt('roleHome.customer.waiting')),
        ask: offers
          ? {
              title: t('roleHome.offersBadge', { count: offers }),
              offers,
              price:
                !item.batch && money(d.bestPrice)
                  ? { label: t(offers > 1 ? 'nav.orders.from' : 'nav.orders.at'), amount: d.bestPrice, currency: d.country.currency, decimals: d.country.currencyDecimals }
                  : null,
              ...compare(offers),
            }
          : null,
        href: item.batch
          ? { pathname: '/request/batch/[batchId]', params: { batchId: item.batch.batchId } }
          : { pathname: '/request/[id]', params: { id: d.id } },
      });
    }
    case 'order': {
      const d = item.data;
      const lines = d.orderItems ?? [];
      const first = productName(lines[0]?.item, locale);
      const number = t('nav.orders.orderNumber', { ref: orderRef(d) });
      const closed = d.status === 'CANCELLED' || d.status === 'DELIVERED';
      const owes = !closed && d.depositStatus === 'PENDING';
      return view({
        group: owes ? 'reply' : closed ? 'done' : 'running',
        title: !first ? number : lines.length > 1 ? t('nav.orders.andMore', { name: first, count: lines.length - 1 }) : first,
        photo: productImage(lines[0]?.item?.images),
        meta: dots(first ? number : kind, when),
        // The number helps while the order is on its way; afterwards the date says more.
        status: closed ? dots(kind, t(`store.orderStatus.${d.status}`), when) : dots(first ? number : null, t(`store.orderStatus.${d.status}`)),
        ask: owes
          ? {
              title: t('store.payment.awaitingTransfer'),
              offers: 0,
              price: money(d.depositAmount) ? { label: null, amount: d.depositAmount, currency: d.currency } : null,
              ...finish(t('nav.orders.pay')),
            }
          : null,
        href: { pathname: '/shop/orders/[id]', params: { id: d.id } },
      });
    }
    case 'job': {
      const d = item.data;
      const open = d.status === 'OPEN';
      const offers = open ? d.offersCount : 0;
      return view({
        group: offers ? 'reply' : open ? 'running' : 'done',
        title: d.title,
        photo: assetUrl(d.images?.[0]),
        meta: dots(localizedName(d.category, locale) || kind, localizeCity(d.city, locale), when),
        status: open ? dots(kind, t('services.jobs.offers', { count: 0 })) : dots(kind, t(`services.status.${d.status}`), when),
        ask: offers ? { title: t('roleHome.offersBadge', { count: offers }), offers, price: null, ...compare(offers) } : null,
        href: { pathname: '/technicians/jobs/[id]', params: { id: d.id } },
      });
    }
    case 'tender': {
      const d = item.data;
      const bids = d.status === 'CLOSED' ? d.bidsCount : 0;
      const draft = d.status === 'DRAFT' || d.status === 'PENDING_PAYMENT';
      return view({
        group: draft || bids ? 'reply' : d.status === 'OPEN' || d.status === 'CLOSED' ? 'running' : 'done',
        title: d.title,
        status:
          d.status === 'OPEN'
            ? dots(kind, t('nav.orders.until', { date: formatDate(d.deadline, locale) }), d.bidsCount ? t('roleHome.offersBadge', { count: d.bidsCount }) : null)
            : dots(kind, t(`tenders.status.${d.status}`)),
        ask: draft
          ? { title: t(`tenders.status.${d.status}`), offers: 0, price: null, ...finish(t(d.status === 'DRAFT' ? 'nav.orders.finishTender' : 'nav.orders.pay')) }
          : bids
            ? { title: t('roleHome.offersBadge', { count: bids }), offers: bids, price: null, ...compare(bids) }
            : null,
        href: { pathname: '/tender/[id]', params: { id: d.id } },
      });
    }
    case 'cabin': {
      const d = item.data;
      const model = d.cabinDesign?.model;
      const closed = d.status === 'CANCELLED' || d.status === 'DELIVERED';
      const owes = !closed && d.depositStatus === 'PENDING';
      return view({
        group: owes ? 'reply' : closed ? 'done' : 'running',
        title: d.cabinDesign?.name || (locale === 'ar' ? model?.nameAr || model?.name : model?.name) || t('nav.orders.cabinNumber', { ref: d.orderNumber }),
        status: dots(kind, t(`projects.status.order.${d.status}`), closed ? when : null),
        ask: owes
          ? {
              title: t('projects.cabin.depositDue'),
              offers: 0,
              price: money(d.depositAmount) ? { label: null, amount: d.depositAmount, currency: d.currency } : null,
              ...finish(t('nav.orders.pay')),
            }
          : null,
        href: { pathname: '/project/cabin-orders/[id]', params: { id: d.id } },
      });
    }
    case 'contract': {
      const d = item.data;
      const asks = d.status === 'PROPOSED' && d.can.accept;
      // Visits the company logged: each one waits for the customer's word.
      const visits = d.status === 'ACTIVE' ? d.summary.logged : 0;
      return view({
        group: asks || visits ? 'reply' : d.status === 'PROPOSED' || d.status === 'ACTIVE' ? 'running' : 'done',
        title: d.provider.displayName,
        status: dots(kind, t(`contracts.status.${d.status}`), d.status === 'ACTIVE' && d.summary.nextDue ? t('nav.orders.nextVisit', { date: formatDate(d.summary.nextDue, locale) }) : null),
        ask: asks
          ? {
              title: t('nav.orders.contractOffer'),
              offers: 0,
              price: money(d.monthlyPrice) ? { label: null, amount: d.monthlyPrice, after: t('nav.orders.monthly'), currency: d.currency, decimals: d.currencyDecimals } : null,
              ...review(t('nav.orders.reviewContract')),
            }
          : visits
            ? { title: t('nav.orders.visitLogged', { count: visits }), offers: 0, price: null, ...review(t('nav.orders.reviewVisit')) }
            : null,
        href: { pathname: '/technicians/contracts/[id]', params: { id: d.id } },
      });
    }
    case 'service': {
      const d = item.data;
      const pays = d.status === 'PENDING_PAYMENT' || (d.status === 'ACCEPTED' && d.depositStatus === 'PENDING');
      const asks = pays || d.status === 'QUOTED';
      return view({
        group: asks ? 'reply' : d.status === 'COMPLETED' || d.status === 'CANCELLED' || d.status === 'DECLINED' ? 'done' : 'running',
        title: t(`projects.services.type.${d.type}`),
        meta: dots(kind, localizeCity(d.city, locale), when),
        status: dots(kind, t(`projects.status.service.${d.status}`)),
        ask: asks ? { title: t(`projects.status.service.${d.status}`), offers: 0, price: null, ...(pays ? finish(t('nav.orders.pay')) : compare(1)) } : null,
        href: { pathname: '/project/services/[id]', params: { id: d.id } },
      });
    }
    case 'maintenance': {
      const d = item.data;
      const unpaid = d.status === 'ACTIVE' ? d.invoices.filter((i) => i.status === 'UNPAID').length : 0;
      return view({
        group: unpaid ? 'reply' : d.status === 'ACTIVE' || d.status === 'PAUSED' ? 'running' : 'done',
        title: t('projects.maintenance.contractTitle', { ref: d.referenceCode }),
        status: dots(kind, t(`projects.status.maintenance.${d.status}`)),
        ask: unpaid ? { title: t('projects.maintenance.unpaidInvoices', { count: unpaid }), offers: 0, price: null, ...review(t('nav.orders.reviewInvoices')) } : null,
        href: { pathname: '/project/maintenance/[id]', params: { id: d.id } },
      });
    }
    case 'project': {
      const d = item.data;
      return view({
        group: d.status === 'ORDERED' || d.status === 'CANCELLED' ? 'done' : 'running',
        title: d.name,
        status: dots(kind, t(`projects.status.project.${d.status}`), when),
        href: { pathname: '/project/[id]', params: { id: d.id } },
      });
    }
    case 'used': {
      const d = item.data;
      return view({
        group: d.status === 'SOLD' || d.status === 'EXPIRED' || d.status === 'REJECTED' ? 'done' : 'running',
        title: d.title,
        photo: assetUrl(d.images[0]),
        status: dots(kind, t(`used.status.${d.status}`), when),
        href: { pathname: '/used/[id]', params: { id: d.id } },
      });
    }
    case 'return': {
      const d = item.data;
      const status = d.aggregateStatus ?? d.status;
      return view({
        group: status === 'COMPLETED' || status === 'REJECTED' || status === 'CANCELLED' ? 'done' : 'running',
        title: t('store.returns.number', { ref: d.returnNumber }),
        status: dots(t(d.returnType === 'REFUND_ONLY' ? 'store.returns.kindRefund' : 'store.returns.kindExchange'), t(`store.returnStatus.${status}`), when),
        href: { pathname: '/shop/returns/[id]', params: { id: d.id } },
      });
    }
  }
}
