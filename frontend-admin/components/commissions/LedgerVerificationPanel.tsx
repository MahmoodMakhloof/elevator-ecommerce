"use client";

import { AlertCircle, CheckCircle2 } from "lucide-react";

import { Money } from "@/components/admin";
import { formatNumber } from "@/lib/format/format";
import { cn } from "@/lib/utils";

export interface LedgerDiscrepancy {
  entryId: string;
  expectedBalanceAfter: number;
  actualBalanceAfter: number;
  difference: number;
}

export interface LedgerVerificationResult {
  integrity: boolean;
  storedBalance: number;
  calculatedBalance: number;
  discrepancy: number;
  totalEntries: number;
  discrepancies?: LedgerDiscrepancy[];
}

/**
 * Result of "التحقق من الرصيد" on the commission ledger: stored vs recomputed
 * balance and up to five mismatching entries. Presentation only; the figures
 * come straight from the verify endpoint and show piasters (decimals={2}) so a
 * sub-pound discrepancy is visible.
 */
export function LedgerVerificationPanel({ result }: { result: LedgerVerificationResult }) {
  const ok = result.integrity;
  return (
    <div
      role="status"
      className={cn(
        "rounded-md border p-4",
        ok ? "border-success/30 bg-success-soft" : "border-destructive/30 bg-destructive-soft",
      )}
    >
      <div className="mb-3 flex items-center gap-2">
        {ok ? (
          <CheckCircle2 className="size-5 text-success" aria-hidden="true" />
        ) : (
          <AlertCircle className="size-5 text-destructive" aria-hidden="true" />
        )}
        <h3 className={cn("font-semibold", ok ? "text-success" : "text-destructive")}>
          التحقق من الرصيد {ok ? "ناجح" : "فشل"}
        </h3>
      </div>
      <dl className="grid grid-cols-2 gap-4 text-sm md:grid-cols-4">
        <div>
          <dt className="text-muted-foreground">الرصيد المسجل</dt>
          <dd className="font-semibold text-foreground">
            <Money amount={result.storedBalance} decimals={2} />
          </dd>
        </div>
        <div>
          <dt className="text-muted-foreground">الرصيد المحسوب</dt>
          <dd className="font-semibold text-foreground">
            <Money amount={result.calculatedBalance} decimals={2} />
          </dd>
        </div>
        <div>
          <dt className="text-muted-foreground">الفرق</dt>
          <dd
            className={cn(
              "font-semibold",
              Math.abs(result.discrepancy) > 0.01 ? "text-destructive" : "text-success",
            )}
          >
            <Money amount={result.discrepancy} decimals={2} />
          </dd>
        </div>
        <div>
          <dt className="text-muted-foreground">إجمالي القيود</dt>
          <dd className="numeric font-semibold text-foreground">{formatNumber(result.totalEntries)}</dd>
        </div>
      </dl>
      {result.discrepancies && result.discrepancies.length > 0 ? (
        <div className="mt-3">
          <p className="text-sm font-semibold text-destructive">
            تم العثور على {formatNumber(result.discrepancies.length)} فروق:
          </p>
          <ul className="mt-1 list-inside list-disc text-sm text-destructive">
            {result.discrepancies.slice(0, 5).map((d, idx) => (
              <li key={idx}>
                القيد <bdi dir="ltr">{d.entryId.slice(0, 8)}</bdi>: المتوقع <Money amount={d.expectedBalanceAfter} decimals={2} />،
                الفعلي <Money amount={d.actualBalanceAfter} decimals={2} /> (الفرق: <Money amount={d.difference} decimals={2} />)
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </div>
  );
}
