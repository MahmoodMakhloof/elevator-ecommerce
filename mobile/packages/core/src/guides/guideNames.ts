/** Short names and lists the guide's screens share: the native twin of frontend-client/components/guides/guide-data.ts. */
import { guideBySlug } from './content';
import { splitGuideTitle } from './content/hub';
import { lessonOf } from './content/lessons';
import { GUIDE_PLACES, PART_ORDER, type PlaceKey } from './content/places';
import { partPicture } from './stage/pictures';

export interface PartCard {
  slug: string;
  /** Its piece on the whole lift. */
  node: string;
  nameAr: string;
  ideaAr: string;
  thumb: string;
}
export interface PlaceCards {
  key: PlaceKey;
  nameAr: string;
  textAr: string;
  parts: PartCard[];
}

export function partCard(slug: string, node = ''): PartCard | null {
  const l = lessonOf(slug);
  return l ? { slug, node, nameAr: l.nameAr, ideaAr: l.ideaAr, thumb: partPicture(l.model.key, '-s') } : null;
}

export const PLACE_CARDS: PlaceCards[] = GUIDE_PLACES.map((p) => ({
  key: p.key,
  nameAr: p.nameAr,
  textAr: p.textAr,
  parts: p.parts.map((x) => partCard(x.slug, x.node)).filter((x): x is PartCard => !!x),
}));

export const HYDRAULIC_SLUG = PART_ORDER[PART_ORDER.length - 1];

/** The guide's short name: the lesson's, else the title before its colon. */
export function shortName(slug: string): string {
  const g = guideBySlug(slug);
  return lessonOf(slug)?.nameAr ?? (g ? splitGuideTitle(g.titleAr)[0] : slug);
}
