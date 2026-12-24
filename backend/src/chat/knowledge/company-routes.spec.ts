import * as fs from 'fs';
import * as path from 'path';
import { COMPANY_INFO_TOPICS, CompanyFacts, renderCompanyCard, renderCompanyInfo } from './company-facts';

/**
 * Every page the bot links must exist in the customer app. A renamed or removed
 * route (as /design-cabin was, when the Cabin Studio replaced it) otherwise sends
 * customers to a 404 or a redirect with no test noticing.
 */
const SITE = 'https://montralift.com';
const APP_DIR = path.resolve(__dirname, '../../../../frontend-client/app');

const FACTS: CompanyFacts = {
  name: 'Montra',
  siteUrl: SITE,
  phone: '+201016180477',
  phoneSecondary: '+201000000001',
  whatsapp: '201016180477',
  email: 'info@montralift.com',
  supportEmail: 'support@montralift.com',
  businessHours: 'السبت - الخميس',
  address: 'القاهرة',
  emergencyPhone: '+201016180477',
  managedServices: false,
  returnWindowDays: 14,
  vatPercent: 14,
  serviceFees: { NEW_INSTALLATION: 1500, REPAIR: 500, MAINTENANCE_CONTRACT: 750, MODERNIZATION: 1000 },
  serviceDepositPercent: 30,
  cabinDepositPercent: 0.4,
  orderHoldHours: 72,
  payment: { depositEnabled: true, depositPercent: 0.25, bank: null, instapayLink: null },
  shippingRanges: { SMALL: [100, 200], MEDIUM: [500, 1000], LARGE: [1500, 3000], VERY_LARGE: [3500, 5000] },
};

const PAGE_FILES = ['page.tsx', 'page.ts', 'page.jsx', 'page.js'];

/**
 * Whether a URL path has a page. Next.js route groups such as `(account)`
 * are folders that don't appear in the URL, so /orders may live at
 * app/(account)/orders/page.tsx.
 */
function pageExists(dir: string, segments: string[]): boolean {
  if (!fs.existsSync(dir)) return false;
  if (segments.length === 0 && PAGE_FILES.some((f) => fs.existsSync(path.join(dir, f)))) return true;
  if (segments.length > 0 && pageExists(path.join(dir, segments[0]), segments.slice(1))) return true;
  return fs
    .readdirSync(dir, { withFileTypes: true })
    .some((d) => d.isDirectory() && /^\(.+\)$/.test(d.name) && pageExists(path.join(dir, d.name), segments));
}

/** "https://montralift.com/services/book)." → "/services/book". */
function linkedRoutes(text: string): string[] {
  const out = new Set<string>();
  const re = new RegExp(`${SITE.replace(/[.]/g, '\\.')}(/[^\\s)،,]*)`, 'g');
  for (const m of text.matchAll(re)) out.add(m[1].replace(/[.:]+$/, ''));
  return [...out].sort();
}

describe('routes the bot links', () => {
  const texts = [renderCompanyCard(FACTS), ...COMPANY_INFO_TOPICS.map((t) => renderCompanyInfo(t, FACTS)), renderCompanyInfo('services', { ...FACTS, managedServices: true })];
  const routes = [...new Set(texts.flatMap(linkedRoutes))].sort();

  it('reads the customer app from this checkout', () => {
    expect(fs.existsSync(APP_DIR)).toBe(true);
  });

  it('parses the routes out of the text', () => {
    expect(linkedRoutes(`راجع ${SITE}/warranty). و${SITE}/services/book، تم`)).toEqual(['/services/book', '/warranty']);
    expect(routes).toEqual(expect.arrayContaining(['/studio', '/technicians/request', '/used/new', '/services/book', '/how-it-works']));
  });

  it.each(routes.map((r) => [r]))('%s exists under frontend-client/app', (route) => {
    const page = pageExists(APP_DIR, route.split('/').filter(Boolean));
    expect({ route, page }).toEqual({ route, page: true });
  });

  it('finds pages inside Next.js route groups like app/(account)/', () => {
    expect(pageExists(APP_DIR, ['orders'])).toBe(true);
    expect(pageExists(APP_DIR, ['no-such-page-anywhere'])).toBe(false);
  });

  it('never links the retired cabin designer', () => {
    expect(routes.filter((r) => r.startsWith('/design-cabin'))).toEqual([]);
  });
});
