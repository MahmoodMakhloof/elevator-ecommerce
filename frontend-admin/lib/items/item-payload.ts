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
  categoryId: string;
  brand: string;
  images: string[];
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
  categoryId: string;
  brand?: string;
  specifications?: Record<string, any>;
  images: string[];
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
    categoryId: form.categoryId,
    brand: form.brand || undefined,
    specifications,
    // Always sent, including as `[]`: removing the last image is a real edit,
    // not "no change".
    images: form.images,
    length: form.length ? parseFloat(form.length) : undefined,
    width: form.width ? parseFloat(form.width) : undefined,
    height: form.height ? parseFloat(form.height) : undefined,
    weight: form.weight ? parseFloat(form.weight) : undefined,
  };
}
