/**
 * Public teaser of an open-market part request, for share links
 * (storefront /market/r/[id], customer app «شارك الطلب»).
 *
 * Only the owner and the matched traders see a request's details. Anyone
 * else gets this teaser: reference, category, delivery country, status and
 * how many offers it has — no title, description, photos, voice note,
 * specs, city or anything about the customer.
 */
export interface PublicRequestTeaser {
  id: string;
  reference: string;
  status: string;
  offersCount: number;
  createdAt: Date;
  category: { id: string; slug: string; name: string; nameAr: string | null } | null;
  country: { code: string; nameAr: string; nameEn: string } | null;
}

export function toPublicRequestTeaser(r: any): PublicRequestTeaser {
  return {
    id: r.id,
    reference: r.reference,
    status: r.status,
    offersCount: Number(r.offersCount ?? 0),
    createdAt: r.createdAt,
    category: r.category
      ? { id: r.category.id, slug: r.category.slug, name: r.category.name, nameAr: r.category.nameAr ?? null }
      : null,
    country: r.country ? { code: r.country.code, nameAr: r.country.nameAr, nameEn: r.country.nameEn } : null,
  };
}
