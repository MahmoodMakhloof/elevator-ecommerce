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
export function assertIsSubCategory(category: { parentId: string | null }): void {
  if (!category.parentId) {
    throw new BadRequestException('Items must be assigned to a sub-category');
  }
}
