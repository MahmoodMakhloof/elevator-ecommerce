import { t } from '../i18n/i18n';
import { maskText } from './contact-mask';

/**
 * How a request is named in pushes, in-app notices and WhatsApp templates:
 * its title (the first line's name unless the customer typed one), plus the
 * number of lines when there are several: «باب أوتوماتيك (عدد البنود: 5)».
 */
export function requestHeadline(title: string, lineCount: number | null | undefined, locale: string): string {
  const n = Number(lineCount ?? 1);
  return n > 1 ? t(locale, 'market.lines.headline', { title, count: n }) : title;
}

/** The headline as a trader sees it (contact details masked). */
export function traderHeadline(title: string, lineCount: number | null | undefined, locale: string): string {
  return requestHeadline(maskText(title, t(locale, 'market.contactHidden')) ?? '', lineCount, locale);
}

/** Quote cart: several items of one batch named in one notice: «باب أوتوماتيك (عدد القطع: 3)». */
export function batchHeadline(title: string, count: number, locale: string): string {
  return count > 1 ? t(locale, 'market.batch.headline', { title, count }) : title;
}
