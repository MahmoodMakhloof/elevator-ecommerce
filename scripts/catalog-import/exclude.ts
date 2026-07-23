/**
 * Non-product and off-domain filter.
 *
 * The crawl pulled in things that are not elevator parts: labour services (survey,
 * installation, repair, maintenance subscriptions, engineering drawings), equipment
 * rentals, and standalone site tools (diesel generators, welding machines, angle-
 * grinder discs, drill bits, scaffolds). A storefront selling *parts* should not list
 * these, so they are dropped before emit.
 *
 * Each rule carries a human-readable reason, reported by the curate stage so the
 * exclusion set is auditable rather than a hidden blocklist.
 */
import { normalizeArabic, normalizeDigits } from './lexicon'

const norm = (s: string): string => normalizeArabic(normalizeDigits(s))
const has = (haystack: string, needle: string): boolean => haystack.includes(norm(needle))
const hasAny = (haystack: string, needles: string[]): boolean => needles.some((n) => has(haystack, n))

interface ExclusionRule {
  reason: string
  match: (n: string) => boolean
}

const RULES: ExclusionRule[] = [
  {
    reason: 'labour service, not a part',
    // Every service listing carries the word "خدمة"; call-station products ("طلب لطش",
    // "علبة طلبات") never do, so this does not catch them.
    match: (n) => has(n, 'خدمه') || hasAny(n, ['لف موتور', 'لف مواتير', 'الاشتراك في الصيانه', 'رسومات هندسيه', 'كشف على حاله', 'عروض تركيب', 'اصلاح الاعطال']),
  },
  {
    reason: 'equipment rental, not a part',
    match: (n) => has(n, 'ايجار'),
  },
  {
    reason: 'standalone generator, not an elevator part',
    match: (n) => has(n, 'مولد'),
  },
  {
    reason: 'welding machine, not an elevator part',
    match: (n) => has(n, 'ماكينه لحام') || hasAny(n, ['ماكوتا', 'arc 250', 'arc 375', 'tig 250', 'tig 275', 'tig 375']),
  },
  {
    reason: 'site tool or consumable, not an elevator part',
    // Angle-grinder disc, drill bit, wooden scaffold. "مسمار هيلتي" (anchor bolt) is a
    // real fixing and is matched by "بنطه"/"حجر" only, so it is not caught here.
    match: (n) => hasAny(n, ['حجر صاروخ', 'بنطه', 'سقاله']),
  },
  {
    reason: 'reference publication, not a part',
    match: (n) => has(n, 'الكود المصري'),
  },
]

export interface ExclusionResult {
  excluded: boolean
  reason?: string
}

export const exclusionFor = (nameAr: string): ExclusionResult => {
  const n = norm(nameAr)
  for (const rule of RULES) {
    if (rule.match(n)) return { excluded: true, reason: rule.reason }
  }
  return { excluded: false }
}
