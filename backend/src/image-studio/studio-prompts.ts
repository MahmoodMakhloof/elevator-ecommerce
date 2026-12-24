/**
 * What the picture model is asked for. Pure (spec: studio-prompts.spec.ts).
 *
 * The rule behind the wording: a customer buys the part by its picture, so with
 * a photo of the part the model may only re-photograph it, never redesign it.
 */

export interface ProductFacts {
  name: string;
  nameAr?: string | null;
  brand?: string | null;
  category?: string | null;
  specifications?: unknown;
}

export interface CategoryFacts {
  name: string;
  nameAr?: string | null;
  parent?: string | null;
  /** Names of its sub-categories: what a main category holds. */
  children?: string[];
}

export interface PromptOptions {
  /** A photo is sent along. */
  hasReference: boolean;
  /** The admin's own request, usually Arabic. */
  note?: string | null;
}

const MAX_NOTE = 300;
const MAX_SPECS = 6;

/** Brand fields that name no brand. */
const NO_BRAND = /^(generic|other|unknown|none|n\/?a|-+|عام|أخرى|اخرى|غير محدد|بدون)$/i;

const oneLine = (s: unknown): string => String(s ?? '').replace(/\s+/g, ' ').trim();
const named = (name: string, nameAr?: string | null): string => {
  const [en, ar] = [oneLine(name), oneLine(nameAr)];
  return ar && ar !== en ? `${en} (${ar})` : en;
};

/** Short, visible facts only: no links, no prices, no long paragraphs. */
export function specLines(specifications: unknown): string[] {
  if (!specifications || typeof specifications !== 'object' || Array.isArray(specifications)) return [];
  return Object.entries(specifications as Record<string, unknown>)
    .filter(([, v]) => ['string', 'number'].includes(typeof v))
    .map(([k, v]) => [oneLine(k), oneLine(v)])
    .filter(([k, v]) => k && v && v.length <= 60 && !/https?:|www\.|price|سعر|sku|url|رابط/i.test(`${k} ${v}`))
    .slice(0, MAX_SPECS)
    .map(([k, v]) => `${k}: ${v}`);
}

/** Flat and lighter than metal, darker than white plastic: the background remover needs an edge on both. */
const BACKGROUND = 'Background: one plain, flat, light grey colour. No gradient, no shadow, no reflection on a surface, no props.';
const NOTHING_ADDED = 'Add no text, no logo and no watermark.';

const noteLine = (note?: string | null): string[] => {
  const text = oneLine(note).slice(0, MAX_NOTE);
  return text ? [`The shop owner also asks (may be in Arabic): ${text}`] : [];
};

export function productPrompt(p: ProductFacts, { hasReference, note }: PromptOptions): string {
  const specs = specLines(p.specifications);
  const brand = oneLine(p.brand);
  return [
    'Studio product photograph of one elevator spare part for an online store.',
    `Part: ${named(p.name, p.nameAr)}.`,
    ...(oneLine(p.category) ? [`Category: ${oneLine(p.category)}.`] : []),
    ...(brand && !NO_BRAND.test(brand) ? [`Brand: ${brand}.`] : []),
    ...(specs.length ? [`Details: ${specs.join('; ')}.`] : []),
    ...(hasReference
      ? [
          'The reference image shows the exact part. Photograph that same part again from the same angle: same shape and proportions, same number and position of holes, screws, buttons, connectors and cables, same materials and colours, and the same markings where they are printed on the part itself. Do not add, remove or redesign anything on it.',
          'Leave out everything that is not the part: people, hands, packaging, tables, other objects, price labels, dimension lines, shop logos, watermarks and text laid over the photo.',
        ]
      : ['There is no reference photo: show the usual, generic form of this part as fitted in passenger elevators, with no brand name and no lettering on it.']),
    'The whole part is in view, centred, filling about 85% of the square frame. Sharp focus everywhere, soft even lighting, true colours, realistic materials.',
    BACKGROUND,
    NOTHING_ADDED,
    ...noteLine(note),
  ].join('\n');
}

export function categoryPrompt(c: CategoryFacts, { hasReference, note }: PromptOptions): string {
  const children = (c.children ?? []).map(oneLine).filter(Boolean).slice(0, 8);
  return [
    'Studio product photograph that stands for one category of elevator spare parts in an online store.',
    `Category: ${named(c.name, c.nameAr)}.`,
    ...(oneLine(c.parent) ? [`It belongs to: ${oneLine(c.parent)}.`] : []),
    ...(children.length ? [`It holds: ${children.join(', ')}.`] : []),
    hasReference
      ? 'Use the reference image for what to show: the same kind of part, photographed again in a studio. Leave out people, packaging, other objects, shop logos, watermarks and text laid over the photo.'
      : 'Show one typical part of this category, or two or three that belong together, instantly recognisable at a small size.',
    'Everything is in view, centred, filling about 85% of the square frame. Sharp focus, soft even lighting, true colours, realistic materials, no brand name.',
    BACKGROUND,
    NOTHING_ADDED,
    ...noteLine(note),
  ].join('\n');
}
