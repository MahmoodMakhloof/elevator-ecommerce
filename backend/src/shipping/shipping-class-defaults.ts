/** Default EGP [min, max] per shipping class, used when no admin rate is configured. */
export type ShippingClass = 'SMALL' | 'MEDIUM' | 'LARGE' | 'VERY_LARGE';

export const SHIPPING_CLASS_ORDER: ShippingClass[] = ['SMALL', 'MEDIUM', 'LARGE', 'VERY_LARGE'];

export const SHIPPING_CLASS_DEFAULTS: Record<ShippingClass, [number, number]> = {
  SMALL: [100, 200],
  MEDIUM: [500, 1000],
  LARGE: [1500, 3000],
  VERY_LARGE: [3500, 5000],
};
