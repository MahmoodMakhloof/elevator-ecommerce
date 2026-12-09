/**
 * Public trader profile (SEO pages on the storefront: /traders/[slug]).
 *
 * Whitelist only: name, logo, description, country, categories, rating and
 * recent PUBLIC reviews. Never the phone, address, commercial record, tax id,
 * email, finances or moderation state — customers reach a trader through the
 * open market (contact reveal), not from this page.
 */

export interface PublicTraderReview {
  rating: number;
  comment: string | null;
  createdAt: Date;
  /** Reviewer's first name only. */
  author: string | null;
}

export interface PublicTraderView {
  id: string;
  slug: string;
  name: string;
  logo: string | null;
  description: string | null;
  descriptionAr: string | null;
  countryCode: string;
  country: { code: string; nameAr: string; nameEn: string } | null;
  categories: { id: string; slug: string; name: string; nameAr: string | null }[];
  rating: number;
  ratingCount: number;
  verified: boolean;
  /** «تاجر مؤسس» */
  isFoundingTrader: boolean;
  memberSince: Date;
  reviews: PublicTraderReview[];
}

/** Which profiles may be public at all (Prisma where). */
export const PUBLIC_TRADER_WHERE = {
  isActive: true,
  isVerified: true,
  anonymizedAt: null,
  isCabinManufacturer: false,
} as const;

/** Reviews shown publicly: visible, counted, with a comment or not. */
export const PUBLIC_REVIEW_WHERE = { isPublic: true, excludedReason: null } as const;

/** First word of a display name, capped; null when empty. */
export function firstName(name: string | null | undefined): string | null {
  const first = (name ?? '').trim().split(/\s+/)[0] ?? '';
  return first ? first.slice(0, 30) : null;
}

export function toPublicTraderView(t: any, reviews: any[]): PublicTraderView {
  return {
    id: t.id,
    slug: t.companySlug,
    name: t.companyName,
    logo: t.logo ?? null,
    description: t.description ?? null,
    descriptionAr: t.descriptionAr ?? null,
    countryCode: t.countryCode,
    country: t.countryRef
      ? { code: t.countryRef.code, nameAr: t.countryRef.nameAr, nameEn: t.countryRef.nameEn }
      : null,
    categories: (t.interestCategories ?? [])
      .map((tc: any) => tc.category)
      .filter((c: any) => c && c.isActive !== false)
      .map((c: any) => ({ id: c.id, slug: c.slug, name: c.name, nameAr: c.nameAr ?? null })),
    rating: Number(t.rating ?? 0),
    ratingCount: Number(t.ratingCount ?? 0),
    verified: !!t.isVerified,
    isFoundingTrader: !!t.isFoundingTrader,
    memberSince: t.createdAt,
    reviews: reviews.map((r) => ({
      rating: r.rating,
      comment: r.comment ? String(r.comment).slice(0, 1000) : null,
      createdAt: r.createdAt,
      author: firstName(r.user?.name),
    })),
  };
}
