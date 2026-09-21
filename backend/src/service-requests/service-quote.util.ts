import { BadRequestException } from '@nestjs/common';
import { Prisma } from '@prisma/client';

const D = Prisma.Decimal;
type Dec = Prisma.Decimal;

export interface QuoteLineInput {
  description: string;
  quantity: number;
  unitPrice: number;
}

export interface ComputedQuote {
  lines: Array<QuoteLineInput & { lineTotal: string }>;
  subtotal: Dec;
  inspectionCredit: Dec;
  total: Dec;
  depositPercent: Dec;
  depositAmount: Dec;
}

const money = (v: Dec) => v.toDecimalPlaces(2, D.ROUND_HALF_UP);

/**
 * The only place a service quote's money is computed. The admin screen shows a
 * live preview with the same formula, but the stored numbers always come from
 * here.
 *
 * The inspection fee is credited against the job, capped at the subtotal: a
 * tiny job can wipe out the credit, but it can never produce a negative total.
 */
export function computeServiceQuote(
  lines: QuoteLineInput[],
  inspectionFee: Dec | number | string,
  depositPercent: number,
): ComputedQuote {
  if (!Array.isArray(lines) || lines.length === 0) {
    throw new BadRequestException('A quote needs at least one line');
  }
  if (!(depositPercent >= 0 && depositPercent <= 100)) {
    throw new BadRequestException('deposit percent must be between 0 and 100');
  }

  const priced = lines.map((line, i) => {
    if (!line.description || !line.description.trim()) {
      throw new BadRequestException(`Line ${i + 1}: description is required`);
    }
    if (!(line.quantity > 0)) {
      throw new BadRequestException(`Line ${i + 1}: quantity must be greater than 0`);
    }
    if (!(line.unitPrice >= 0)) {
      throw new BadRequestException(`Line ${i + 1}: price cannot be negative`);
    }
    const lineTotal = money(new D(line.quantity).mul(line.unitPrice));
    return {
      description: line.description.trim(),
      quantity: line.quantity,
      unitPrice: line.unitPrice,
      lineTotal: lineTotal.toFixed(2),
    };
  });

  const subtotal = money(priced.reduce((acc, l) => acc.add(l.lineTotal), new D(0)));
  const fee = money(new D(inspectionFee));
  const inspectionCredit = D.min(fee, subtotal);
  const total = money(subtotal.sub(inspectionCredit));
  const pct = new D(depositPercent);
  const depositAmount = money(total.mul(pct).div(100));

  return { lines: priced, subtotal, inspectionCredit, total, depositPercent: pct, depositAmount };
}
