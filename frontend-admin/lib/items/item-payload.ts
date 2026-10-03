/**
 * Builds the PATCH body for `updateItem`.
 *
 * The backend treats an absent key as "leave this column alone"
 * (`...(dto.images !== undefined && { images })`), and axios drops `undefined`
 * values when it serialises the body. So anything the admin can *clear* in the
 * form must be sent as an explicit value, never as `undefined` — otherwise the
 * request succeeds, the toast says "updated", and the old value survives.
 */

export interface ItemFormValues {
  name: string;
  nameAr: string;
  description: string;
  descriptionAr: string;
  seoTitle: string;
  seoDescription: string;
  categoryId: string;
  brand: string;
  brandId: string;
  images: string[];
  isActive: boolean;
  length: string;
  width: string;
  height: string;
  weight: string;
}

export interface ItemUpdatePayload {
  name: string;
  nameAr?: string;
  description?: string;
  descriptionAr?: string;
  seoTitle: string;
  seoDescription: string;
  categoryId: string;
  brand?: string;
  brandId: string | null;
  specifications?: Record<string, any>;
  images: string[];
  isActive: boolean;
  length?: number;
  width?: number;
  height?: number;
  weight?: number;
}

export function buildItemUpdatePayload(
  form: ItemFormValues,
  specifications?: Record<string, any>
): ItemUpdatePayload {
  return {
    name: form.name,
    nameAr: form.nameAr || undefined,
    description: form.description || undefined,
    descriptionAr: form.descriptionAr || undefined,
    // Sent even when empty: "" clears the override and the storefront falls
    // back to the title it derives from the name.
    seoTitle: form.seoTitle.trim(),
    seoDescription: form.seoDescription.trim(),
    categoryId: form.categoryId,
    brand: form.brand || undefined,
    // Same trap again: clearing the brand must reach the server as an explicit
    // null, or the old link survives an edit that said "No brand".
    brandId: form.brandId || null,
    specifications,
    // Always sent, including as `[]`: removing the last image is a real edit,
    // not "no change".
    images: form.images,
    // Same trap: `form.isActive || undefined` would turn "hide this product"
    // into a no-op, since axios drops undefined keys.
    isActive: form.isActive,
    length: form.length ? parseFloat(form.length) : undefined,
    width: form.width ? parseFloat(form.width) : undefined,
    height: form.height ? parseFloat(form.height) : undefined,
    weight: form.weight ? parseFloat(form.weight) : undefined,
  };
}
