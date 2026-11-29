/**
 * Pure translation logic (no React, no native modules) so it is trivially
 * testable and usable outside components (push handlers, toasts).
 *
 * Messages are nested objects per namespace: `t('market.offers.title')` reads
 * catalogs[locale].market.offers.title. A leaf may be a plural object
 * `{ zero, one, two, few, many, other }` chosen by `vars.count` with the
 * locale's CLDR rules — Arabic needs all six.
 */

import { DEFAULT_LOCALE, type Locale } from './locales';

export type PluralForms = Partial<Record<'zero' | 'one' | 'two' | 'few' | 'many', string>> & { other: string };
export interface Messages {
  [key: string]: string | PluralForms | Messages;
}
/** namespace → messages, per locale: `{ ar: { common: {...}, market: {...} } }`. */
export type Catalogs = Record<Locale, Record<string, Messages>>;
export type TranslateVars = Record<string, string | number | null | undefined>;
export type TFunction = (key: string, vars?: TranslateVars) => string;

function isPlural(node: unknown): node is PluralForms {
  return !!node && typeof node === 'object' && typeof (node as PluralForms).other === 'string';
}

function lookup(messages: Record<string, Messages> | undefined, key: string): unknown {
  if (!messages) return undefined;
  let node: unknown = messages;
  for (const part of key.split('.')) {
    if (!node || typeof node !== 'object') return undefined;
    node = (node as Record<string, unknown>)[part];
  }
  return node;
}

/** CLDR-ish fallback for engines without Intl.PluralRules. */
function fallbackPluralCategory(locale: Locale, n: number): keyof PluralForms {
  if (locale === 'ar') {
    const mod100 = n % 100;
    if (n === 0) return 'zero';
    if (n === 1) return 'one';
    if (n === 2) return 'two';
    if (mod100 >= 3 && mod100 <= 10) return 'few';
    if (mod100 >= 11 && mod100 <= 99) return 'many';
    return 'other';
  }
  return n === 1 ? 'one' : 'other';
}

const pluralRulesCache = new Map<string, Intl.PluralRules | null>();

function pluralCategory(locale: Locale, n: number): keyof PluralForms {
  if (!pluralRulesCache.has(locale)) {
    try {
      pluralRulesCache.set(locale, new Intl.PluralRules(locale));
    } catch {
      pluralRulesCache.set(locale, null);
    }
  }
  const rules = pluralRulesCache.get(locale);
  return rules ? (rules.select(n) as keyof PluralForms) : fallbackPluralCategory(locale, n);
}

export function interpolate(template: string, vars?: TranslateVars): string {
  if (!vars) return template;
  return template.replace(/\{(\w+)\}/g, (match, name: string) => {
    const v = vars[name];
    return v === undefined || v === null ? match : String(v);
  });
}

function resolve(node: unknown, locale: Locale, vars?: TranslateVars): string | undefined {
  if (typeof node === 'string') return interpolate(node, vars);
  if (isPlural(node)) {
    const count = typeof vars?.count === 'number' ? vars.count : Number(vars?.count ?? NaN);
    const form = Number.isFinite(count) ? node[pluralCategory(locale, count)] : undefined;
    return interpolate(form ?? node.other, vars);
  }
  return undefined;
}

const warned = new Set<string>();

export interface Translator {
  supported: Locale[];
  translate: (locale: Locale, key: string, vars?: TranslateVars) => string;
}

/**
 * Builds a translator over the given catalogs. Missing keys fall back to
 * Arabic (the complete reference catalog), then to the key itself so a gap
 * is visible but never crashes.
 */
export function createI18n(catalogs: Catalogs, fallback: Locale = DEFAULT_LOCALE): Translator {
  const supported = Object.keys(catalogs);
  return {
    supported,
    translate(locale, key, vars) {
      const hit = resolve(lookup(catalogs[locale], key), locale, vars);
      if (hit !== undefined) return hit;
      const fb = resolve(lookup(catalogs[fallback], key), fallback, vars);
      if (__DEV__ && !warned.has(`${locale}:${key}`)) {
        warned.add(`${locale}:${key}`);
        console.warn(`[i18n] missing ${fb === undefined ? 'key' : `"${locale}" text for`} "${key}"`);
      }
      return fb ?? key;
    },
  };
}

/** Deep-merges namespace maps; later catalogs win. Used to add core's `common`. */
export function mergeCatalogs(...list: Catalogs[]): Catalogs {
  const out: Catalogs = {};
  for (const catalogs of list) {
    for (const [locale, namespaces] of Object.entries(catalogs)) {
      out[locale] = { ...(out[locale] ?? {}), ...namespaces };
    }
  }
  return out;
}
