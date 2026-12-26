/**
 * «أسعار … 2026» is typed once, in the admin or with an article, while the products and the price table under it are
 * today's. The year in the title follows the calendar, or every such page reads a year old on the first of January.
 * Only a year that has passed is moved, and none from before these titles began: «شاشة 2024» names a product.
 */
const FIRST = 2026;

export const thisYear = (text: string, year = new Date().getFullYear()): string =>
  text.replace(/(?<!\d)20\d\d(?!\d)/g, (y) => (Number(y) >= FIRST && Number(y) < year ? String(year) : y));
