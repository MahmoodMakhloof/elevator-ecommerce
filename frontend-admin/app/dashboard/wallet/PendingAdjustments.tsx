"use client";

/**
 * Manual wallet entries above the approval threshold (security audit
 * 2026-12-07): a second staff member (admin or superadmin, not the one who
 * requested it) approves or rejects. Hidden when nothing is pending.
 */
import { useState } from "react";
import Link from "next/link";
import { CheckCircle2, Loader2, XCircle } from "lucide-react";
import { toast } from "react-hot-toast";
import { apiClient } from "@/lib/api/client";
import { useAsync } from "@/lib/use-async";
import { apiErrorText } from "@/lib/i18n";
import { Button } from "@/components/ui/button";
import { DateText, Money, useConfirm } from "@/components/admin";
import { useAuthStore } from "@/lib/store/auth.store";

interface AdjustmentRequest {
  id: string;
  targetUserId: string;
  type: "CREDIT" | "DEBIT";
  reason: string;
  amount: number | string;
  note: string;
  requestedById: string;
  createdAt: string;
}

export function PendingAdjustments() {
  const [busy, setBusy] = useState<string | null>(null);
  const { confirm, confirmDialog } = useConfirm();
  // FINANCE can see the list; only an admin approves or rejects (server: @Roles("ADMIN")).
  const canDecide = useAuthStore((s) => s.user?.role === "ADMIN");
  const { data, reload } = useAsync(async () => {
    const res = await apiClient.getWalletAdjustments("PENDING");
    return (Array.isArray(res) ? res : []) as AdjustmentRequest[];
  }, []);
  const rows = data ?? [];
  if (!rows.length) return null;

  const approve = async (id: string) => {
    setBusy(id);
    try {
      await apiClient.approveWalletAdjustment(id);
      toast.success("اعتُمد القيد ونُفّذ");
      reload();
    } catch (error) {
      toast.error(`تعذّر اعتماد القيد: ${apiErrorText(error)}`);
    } finally {
      setBusy(null);
    }
  };

  const reject = async (id: string) => {
    const { confirmed, reason } = await confirm({
      title: "رفض القيد اليدوي؟",
      description: "لن يُنفَّذ القيد على المحفظة.",
      confirmLabel: "رفض",
      tone: "destructive",
      withReason: true,
      reasonRequired: true,
      reasonLabel: "سبب الرفض",
    });
    if (!confirmed || !reason?.trim()) return;
    setBusy(id);
    try {
      await apiClient.rejectWalletAdjustment(id, reason.trim());
      toast.success("رُفض القيد");
      reload();
    } catch (error) {
      toast.error(`تعذّر رفض القيد: ${apiErrorText(error)}`);
    } finally {
      setBusy(null);
    }
  };

  return (
    <section className="mb-6 rounded-lg border border-border bg-card p-4" aria-labelledby="pending-adjustments">
      <h2 id="pending-adjustments" className="mb-1 text-base font-semibold">قيود يدوية بانتظار الاعتماد</h2>
      <p className="mb-3 text-sm text-muted-foreground">
        قيود أعلى من حد الاعتماد؛ يعتمدها مشرف غير الذي طلبها.
      </p>
      <ul className="divide-y divide-border">
        {rows.map((r) => (
          <li key={r.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
            <div className="min-w-0 text-sm">
              <p className="font-semibold">
                {r.type === "CREDIT" ? "إضافة" : "خصم"} <Money amount={r.amount} /> · {r.reason}
              </p>
              <p className="text-muted-foreground">
                <Link href={`/dashboard/wallet/${r.targetUserId}`} className="underline">محفظة العميل</Link> · {r.note} · <DateText value={r.createdAt} />
              </p>
            </div>
            {canDecide ? (
            <div className="flex gap-2">
              <Button variant="destructive" size="sm" disabled={busy === r.id} onClick={() => reject(r.id)}>
                <XCircle aria-hidden="true" />
                رفض
              </Button>
              <Button variant="success" size="sm" disabled={busy === r.id} onClick={() => approve(r.id)}>
                {busy === r.id ? <Loader2 className="animate-spin" aria-hidden="true" /> : <CheckCircle2 aria-hidden="true" />}
                اعتماد
              </Button>
            </div>
            ) : (
              <span className="text-xs text-muted-foreground">يعتمده مسؤول النظام</span>
            )}
          </li>
        ))}
      </ul>
      {confirmDialog}
    </section>
  );
}
