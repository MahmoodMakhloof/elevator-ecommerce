export type BlogCategorySlug = 'اسعار-المصاعد' | 'ادلة-الشراء' | 'صيانة-المصاعد';

/**
 * One hand-authored SEO article. Content is Arabic HTML limited to the tags
 * `sanitizeBlogHtml` allows, so an admin re-saving it in the editor keeps it
 * intact.
 */
export interface SeoArticle {
  /** Arabic keyword slug — the public URL, never change once published. */
  slug: string;
  categorySlug: BlogCategorySlug;
  /** The query cluster this article is built to rank for (first = primary). */
  keywords: string[];
  titleAr: string;
  excerptAr: string;
  /** ≤ 60 chars where possible; ends with the brand. */
  metaTitleAr: string;
  /** ≤ 160 chars. */
  metaDescriptionAr: string;
  /** Site-relative path under frontend-client/public, e.g. /images/blog/x.webp */
  coverImage: string;
  contentAr: string;
  featured?: boolean;
  /** Publication date offset for first creation only. */
  daysAgo: number;
}
