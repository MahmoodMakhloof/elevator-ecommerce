"use client";

import { useMemo } from "react";
import { useSearchParams } from "next/navigation";
import { Info, AlertTriangle } from "lucide-react";
import { toast } from "react-hot-toast";

import { apiClient } from "@/lib/api/client";
import { readPartnerPrefill, type PartnerPrefill } from "@/lib/partner-applications";

/**
 * Prefill from a join application ("إنشاء الحساب" on /dashboard/partner-applications).
 * Calls useSearchParams, so the caller must sit inside a <Suspense> boundary.
 */
export function usePartnerPrefill(): PartnerPrefill {
  const searchParams = useSearchParams();
  return useMemo(() => readPartnerPrefill(searchParams), [searchParams]);
}

export function PartnerPrefillNotice({ prefill }: { prefill: PartnerPrefill }) {
  if (!prefill.applicationId) return null;
  return (
    <div role="status" className="flex items-start gap-2 rounded-md bg-info-soft p-3 text-sm text-info">
      <Info className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
      <p>
        البيانات جاية من طلب الانضمام{" "}
        <bdi className="font-semibold">{prefill.source ?? ""}</bdi> — راجعها قبل الإنشاء
      </p>
    </div>
  );
}

/**
 * After the account exists, close the application. Never throws: the account
 * is already created, so a failure here only warns and the redirect goes on.
 */
export async function markPartnerApplicationApproved(applicationId: string | null): Promise<void> {
  if (!applicationId) return;
  try {
    await apiClient.updatePartnerApplication(applicationId, { status: "APPROVED" });
  } catch {
    toast("تم إنشاء الحساب، لكن حالة طلب الانضمام لم تتحدّث — حدّثها من صفحة طلبات الانضمام", { icon: <AlertTriangle aria-hidden className="size-4 shrink-0 text-warning" strokeWidth={1.75} />, duration: 8000 });
  }
}
