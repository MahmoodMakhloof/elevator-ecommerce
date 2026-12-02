/**
 * Money helpers for financial calculations.
 *
 * All money in Montra is represented as Decimal(19,4) in the database and
 * as Prisma.Decimal in TypeScript. This module centralises arithmetic,
 * rounding, and conversion helpers so services never use IEEE-754 `number`
 * for money.
 */
import { Prisma } from '@prisma/client';

export const Decimal = Prisma.Decimal;
export type Decimal = Prisma.Decimal;
export type DecimalLike = Decimal | number | string;

/** Egypt standard VAT rate (%). */
export const VAT_PERCENTAGE = 14;

/** Convert a numeric/string value to a Prisma.Decimal. */
export function toDecimal(value: DecimalLike): Decimal {
  return new Decimal(value);
}

/** Round an EGP amount to 2 decimal places using Decimal arithmetic. */
export function round2(value: DecimalLike): Decimal {
  const rounded = toDecimal(value).toDecimalPlaces(2, Decimal.ROUND_HALF_UP);
  // Normalise -0 to 0 so money values never carry a negative zero sign.
  return rounded.isZero() ? new Decimal(0) : rounded;
}

/** Convert a money value to a plain number (for serialisation only). */
export function toNumber(value: DecimalLike): number {
  return toDecimal(value).toNumber();
}

export interface VatBreakdown {
  /** Net amount, exclusive of VAT. */
  subtotal: Decimal;
  /** VAT contained within the gross total. */
  vatAmount: Decimal;
  /** Gross total — exactly what the customer paid. */
  total: Decimal;
}

/**
 * Split a VAT-inclusive gross total into net + VAT at `vatPercentage`.
 * `total` is returned unchanged (rounded), so the amount charged never shifts.
 */
export function splitVatInclusive(
  grossTotal: DecimalLike,
  vatPercentage: number = VAT_PERCENTAGE,
): VatBreakdown {
  const total = round2(grossTotal);
  const vatRate = toDecimal(vatPercentage).div(100 + vatPercentage);
  const vatAmount = round2(total.mul(vatRate));
  const subtotal = round2(total.minus(vatAmount));
  return { subtotal, vatAmount, total };
}

/** Sum an array of money values. */
export function sum(values: DecimalLike[]): Decimal {
  return values.reduce<Decimal>((acc, v) => acc.plus(toDecimal(v)), new Decimal(0));
}

/** True if `a` and `b` represent the same money amount. */
export function eq(a: DecimalLike, b: DecimalLike): boolean {
  return toDecimal(a).equals(toDecimal(b));
}

/** True if `a` is greater than `b`. */
export function gt(a: DecimalLike, b: DecimalLike): boolean {
  return toDecimal(a).gt(toDecimal(b));
}

/** True if `a` is greater than or equal to `b`. */
export function gte(a: DecimalLike, b: DecimalLike): boolean {
  return toDecimal(a).gte(toDecimal(b));
}

/** True if `a` is less than `b`. */
export function lt(a: DecimalLike, b: DecimalLike): boolean {
  return toDecimal(a).lt(toDecimal(b));
}

/** True if `a` is less than or equal to `b`. */
export function lte(a: DecimalLike, b: DecimalLike): boolean {
  return toDecimal(a).lte(toDecimal(b));
}

/** Return the maximum of two money values. */
export function max(a: DecimalLike, b: DecimalLike): Decimal {
  return Decimal.max(toDecimal(a), toDecimal(b));
}

/** Return the minimum of two money values. */
export function min(a: DecimalLike, b: DecimalLike): Decimal {
  return Decimal.min(toDecimal(a), toDecimal(b));
}

