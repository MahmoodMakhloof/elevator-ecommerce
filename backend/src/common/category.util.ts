import { BadRequestException } from '@nestjs/common';

/**
 * The catalog taxonomy is exactly two levels deep: main categories
 * (`parentId === null`) group things, sub-categories hold the products.
 *
 * Products attached directly to a main category are effectively unbrowsable —
 * the storefront lists a main category by rolling up its children, so an item
 * sitting on the parent falls between the cracks. The scraped catalog still
 * carries some of these; the admin table surfaces them via its
 * `orphanCategory` filter so they can be bulk re-categorized.
 *
 * Every path that assigns a category to a product must call this: admin
 * create/update, bulk recategorize, spreadsheet import, and item-request
 * approval. Missing one of them reopens the hole.
 */
/**
 * Thrown as the `error` code so clients can translate the reason instead of
 * pattern-matching English prose. The admin portal maps it to
 * «القسم اللي اختاره المورد قسم رئيسي — اختار قسم فرعي».
 */
export const CATEGORY_NOT_LEAF = 'CATEGORY_NOT_LEAF';

export function assertIsSubCategory(category: {
  parentId: string | null;
  name?: string;
  nameAr?: string | null;
}): void {
  if (!category.parentId) {
    const label = category.nameAr || category.name;
    throw new BadRequestException({
      statusCode: 400,
      error: CATEGORY_NOT_LEAF,
      message: label
        ? `"${label}" is a main category. Items must be assigned to a sub-category (a category with no children).`
        : 'Items must be assigned to a sub-category (a category with no children), not a main category.',
    });
  }
}
