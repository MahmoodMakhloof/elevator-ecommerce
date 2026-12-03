import { Decimal, round2, toDecimal, toNumber } from '../common/money.util';

/**
 * Net dues of a commission record: what it still carries after refund returns.
 *
 * Source of truth (docs/MONEY.md): CommissionRecord.reversedAmount moves in the
 * same transaction, by the same amount, as the REVERSED ledger entry, so
 * margin − reversedAmount is exactly the record's contribution to the dues
 * ledger. A fully reversed record carries nothing. WAIVED removes what was
 * still owed, so it also carries nothing; its margin stays visible gross.
 */
export interface NetDuesRecord {
  margin: any;
  reversedAmount?: any;
  status?: string;
}

/** What the record still carries after returns (0 once fully reversed). */
export function netDues(r: NetDuesRecord): Decimal {
  if (r.status === 'REVERSED') return toDecimal(0);
  return round2(Decimal.max(toDecimal(r.margin ?? 0).minus(r.reversedAmount ?? 0), 0));
}

/** Reversed part of a record, capped at its margin. */
export function reversedPart(r: NetDuesRecord): Decimal {
  const margin = toDecimal(r.margin ?? 0);
  return round2(Decimal.min(toDecimal(r.reversedAmount ?? 0), margin));
}

/**
 * Platform-wide summary over commission records, net of returns.
 * Status buckets hold net dues; the gross figure and reversed total are kept
 * alongside so a report can show "booked − returned = owed".
 */
export function summarizeCommissionRecords(records: NetDuesRecord[]) {
  let gross = toDecimal(0);
  let reversed = toDecimal(0);
  let accrued = toDecimal(0);
  let invoiced = toDecimal(0);
  let paid = toDecimal(0);
  let waived = toDecimal(0);
  for (const r of records) {
    gross = gross.plus(toDecimal(r.margin ?? 0));
    reversed = reversed.plus(reversedPart(r));
    const net = round2(Decimal.max(toDecimal(r.margin ?? 0).minus(r.reversedAmount ?? 0), 0));
    switch (r.status) {
      case 'ACCRUED':
        accrued = accrued.plus(net);
        break;
      case 'INVOICED':
        invoiced = invoiced.plus(net);
        break;
      case 'PAID':
        paid = paid.plus(net);
        break;
      case 'WAIVED':
        waived = waived.plus(net);
        break;
    }
  }
  return {
    totalCommissions: toNumber(round2(gross.minus(reversed))),
    totalAccrued: toNumber(accrued),
    totalInvoiced: toNumber(invoiced),
    totalPaid: toNumber(paid),
    totalWaived: toNumber(waived),
    totalGross: toNumber(round2(gross)),
    totalReversed: toNumber(reversed),
    recordCount: records.length,
  };
}
