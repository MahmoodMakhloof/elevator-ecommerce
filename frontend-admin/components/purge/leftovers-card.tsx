"use client";

import { useState } from "react";
import { CheckCircle2 } from "lucide-react";
import { toast } from "react-hot-toast";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { ConfirmDialog, ErrorState, LoadingState } from "@/components/admin";
import { apiClient, type PurgeKind } from "@/lib/api/client";
import { formatNumber } from "@/lib/format/format";
import { useAsync } from "@/lib/use-async";
import { CountGrid } from "./count-grid";

/**
 * What older permanent deletes left in the statistics: counted when the page
 * opens, removed after a confirmation. One line once there is nothing left.
 */
export function LeftoversCard({
  onCleaned,
  onShowAnonymized,
}: {
  onCleaned: () => void;
  onShowAnonymized: (kind: PurgeKind) => void;
}) {
  const { data, error, reload } = useAsync(() => apiClient.purgeLeftovers(), []);
  const [confirming, setConfirming] = useState(false);
  const found = !!data && (data.total > 0 || data.recounted > 0);
  const hidden: Array<[PurgeKind, string, number]> = data
    ? [
        ["USER", "عملاء وفنيون", data.anonymized.users],
        ["TRADER", "تجار", data.anonymized.traders],
      ]
    : [];

  const clean = async () => {
    if (!data) return;
    try {
      await apiClient.cleanPurgeLeftovers(data.total);
    } catch (e) {
      // The list may have grown since it was read: show the new one behind the message.
      void reload();
      throw e;
    }
    toast.success("تم حذف البقايا");
    await reload();
    onCleaned();
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">بقايا الحسابات المحذوفة</CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        {error ? (
          <ErrorState error={error} onRetry={reload} />
        ) : !data ? (
          <LoadingState variant="detail" />
        ) : found ? (
          <>
            <p className="text-sm text-muted-foreground">
              سجلات تخص حسابات حُذفت نهائيًا من قبل، وما زالت محسوبة في «المؤشرات» وأرقام السوق والمناقصات والخدمات.
            </p>
            <CountGrid counts={Object.fromEntries(Object.entries(data.counts).sort((a, b) => b[1] - a[1]))} />
            {data.recounted > 0 && (
              <p className="text-sm text-muted-foreground">
                تقييمات وعدادات سيُعاد حسابها لحسابات باقية: <span className="font-semibold tabular-nums">{formatNumber(data.recounted)}</span>
              </p>
            )}
            <Button variant="destructive" onClick={() => setConfirming(true)}>
              احذف البقايا نهائيًا
            </Button>
          </>
        ) : (
          <p className="flex items-center gap-2 text-sm">
            <CheckCircle2 className="h-4 w-4 shrink-0 text-success" aria-hidden />
            لا توجد بقايا. الأرقام لا تشمل أي حساب محذوف نهائيًا.
          </p>
        )}

        {hidden.some(([, , n]) => n > 0) && (
          <div className="space-y-1 border-t border-border pt-3 text-sm text-muted-foreground">
            <p>حسابات أُخفيت هويتها ولم تُحذف: سجلاتها باقية ومحسوبة في الأرقام. إن كانت تجارب، احذفها نهائيًا:</p>
            <div className="flex flex-wrap gap-x-4">
              {hidden
                .filter(([, , n]) => n > 0)
                .map(([kind, label, n]) => (
                  <Button key={kind} variant="link" className="min-h-11 px-0" onClick={() => onShowAnonymized(kind)}>
                    {label} ({formatNumber(n)})
                  </Button>
                ))}
            </div>
          </div>
        )}
      </CardContent>

      <ConfirmDialog
        open={confirming}
        onOpenChange={setConfirming}
        tone="destructive"
        title="حذف البقايا نهائيًا؟"
        description="لا يمكن التراجع. تُحفَظ نسخة من السجلات قبل الحذف ويمكن تنزيلها من «سجل العمليات»، أما الملفات فلا تُحفَظ."
        confirmLabel="احذف نهائيًا"
        onConfirm={clean}
      />
    </Card>
  );
}
