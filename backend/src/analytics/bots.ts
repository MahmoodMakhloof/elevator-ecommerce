/**
 * Programs that open pages without a person behind them: search and SEO
 * crawlers, link previews, speed and uptime checks, test browsers. Several run
 * JavaScript, so without this each visit counted as a new active user.
 * Pure (spec: bots.spec.ts).
 */
const PROGRAMS =
  /(?<!cu)bot|crawl|spider|slurp|headless|lighthouse|pagespeed|page speed|gtmetrix|ptst\/|pingdom|uptime|monitor|phantomjs|puppeteer|playwright|selenium|screaming frog|inspectiontool|googleother|mediapartners|apis-google|facebookexternalhit|facebookcatalog|meta-external|whatsapp\/|skypeuripreview|bingpreview|embedly|python|curl\/|wget\/|axios|node-fetch|undici|go-http-client|java\/|libwww|scrapy/i;

export const isBot = (userAgent: string | null | undefined): boolean => !!userAgent && PROGRAMS.test(userAgent);
