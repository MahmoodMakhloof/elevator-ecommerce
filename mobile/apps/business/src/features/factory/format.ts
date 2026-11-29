/**
 * OWNER: agent "business-factory-shared".
 * Text helpers for cabin orders, mirroring frontend-trader's cabin-shared.tsx so a
 * factory reads the same job sheet in the app and on the portal. Numbers use
 * Latin digits (formatNumber) like every price and size in the app.
 */

import { formatNumber, type cabinApi, type Locale, type TFunction } from '@montra/core';

type Design = cabinApi.CabinOrderDesign;

/** Picks the Arabic or English name of a catalog row; falls back to whichever exists. */
export function pickName(name: string | null | undefined, nameAr: string | null | undefined, locale: Locale): string {
  return (locale === 'ar' ? nameAr || name : name || nameAr) ?? '';
}

export function modelName(design: Design | null | undefined, t: TFunction, locale: Locale): string {
  const model = design?.model;
  return model ? pickName(model.name, model.nameAr, locale) : t('factory.orders.customDesign');
}

export function dimensionsText(design: Design | null | undefined, t: TFunction): string {
  const d = design?.dimensions;
  if (!d) return '—';
  return t('factory.units.dimensions', { width: formatNumber(d.widthMm), depth: formatNumber(d.depthMm), height: formatNumber(d.heightMm) });
}

export function doorsText(design: Design | null | undefined, t: TFunction): string {
  const count = design?.doorCount ?? 0;
  return t('factory.units.doors', { count });
}

/** An order placed before the type was recorded is a passenger lift. */
export function elevatorTypeText(design: Design | null | undefined, t: TFunction): string {
  return t(`factory.elevatorTypes.${design?.elevatorType ?? 'PASSENGER'}`);
}

/** "1,000 كجم (13 أشخاص)" — persons only for lifts that carry people. */
export function ratedLoadText(design: Design | null | undefined, t: TFunction): string {
  const kg = design?.ratedLoadKg;
  if (kg == null) return t('factory.detail.ratedLoadUnknown');
  if (design?.ratedPersons && design.elevatorType !== 'FREIGHT') {
    return t('factory.units.loadPersons', { kg: formatNumber(kg), persons: formatNumber(design.ratedPersons) });
  }
  return t('factory.units.load', { kg: formatNumber(kg) });
}

/**
 * A door's opening type. Only a HOME car carries its own door leaves; on other
 * types the car is an opening (jamb + sill) and the type is the landing door's.
 */
export function doorOpeningText(opening: string | null | undefined, t: TFunction, elevatorType?: string | null): string {
  const key = `factory.doorOpenings.${opening ?? ''}`;
  const name = opening && t(key) !== key ? t(key) : t('factory.doorOpenings.unknown');
  return elevatorType === 'HOME' || !opening ? name : t('factory.detail.landingDoor', { opening: name });
}

export function wallText(wall: string | null | undefined, t: TFunction): string {
  const key = `factory.walls.${wall ?? ''}`;
  return wall && t(key) !== key ? t(key) : wall ?? '';
}

export function deliveryAreaText(order: Pick<cabinApi.CabinOrder, 'deliveryArea'>, locale: Locale): string | null {
  const area = order.deliveryArea;
  if (!area) return null;
  const parts = [area.city, area.governorate].filter((p): p is string => !!p && !!p.trim());
  return parts.length ? parts.join(locale === 'ar' ? '، ' : ', ') : null;
}

/** Shipping address as display lines (object from toSupplierAddress, or a legacy string). */
export function addressLines(address: cabinApi.CabinOrder['shippingAddress'], locale: Locale): string[] {
  if (!address) return [];
  if (typeof address === 'string') return [address];
  const sep = locale === 'ar' ? '، ' : ', ';
  const join = (...xs: Array<unknown>) => xs.filter((x): x is string => typeof x === 'string' && !!x.trim()).join(sep);
  return [
    join(address.fullName ?? address.name),
    join(address.street ?? address.address, address.building, address.floor, address.apartment),
    join(address.landmark),
    join(address.area ?? address.district, address.city, address.governorate),
    join(address.notes),
  ].filter(Boolean);
}

/** A frozen option reference: its name, or a marker when the option was since deleted. */
export function optionText(ref: cabinApi.CabinOptionRef | null | undefined, t: TFunction, locale: Locale, fallback: string): string {
  if (!ref) return fallback;
  return pickName(ref.name, ref.nameAr, locale) || t('factory.spec.unknownFinish');
}

/** Lookup in a small enum dictionary (factory.spec.shapes.RECT…), raw code when unknown. */
export function enumText(t: TFunction, base: string, code: string | null | undefined): string {
  if (!code) return '';
  const key = `${base}.${code}`;
  const value = t(key);
  return value === key ? code : value;
}

export function mm(value: number | null | undefined): string {
  return value == null ? '—' : formatNumber(value);
}
