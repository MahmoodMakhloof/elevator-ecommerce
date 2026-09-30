/** Public Montra rating — never carries supplier identity. */
export interface ReviewSummary {
  average: number;
  count: number;
  recent: Array<{
    rating: number;
    comment: string;
    name: string;
    governorate: string | null;
    date: string;
  }>;
}

/** The rating (and its JSON-LD) only shows once there are this many reviews. */
export const MIN_PUBLIC_REVIEWS = 3;

export function hasPublicRating(s: ReviewSummary | null | undefined): s is ReviewSummary {
  return !!s && s.count >= MIN_PUBLIC_REVIEWS && s.average > 0;
}

export interface CompletedProject {
  id: string;
  title: string;
  titleAr: string | null;
  governorate: string;
  buildingType: string;
  floors: number;
  elevatorsCount: number | null;
  description: string;
  images: string[];
  completedAt: string | null;
}

export function projectTitle(p: Pick<CompletedProject, "title" | "titleAr">): string {
  return p.titleAr || p.title;
}
