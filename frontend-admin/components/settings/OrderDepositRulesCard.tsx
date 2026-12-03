"use client";

import { settingsSaveErrorMessage } from "@/lib/settings/stale-write";
import { useEffect, useRef, useState } from "react";
import { toast } from "react-hot-toast";
import { Loader2, Save, Wallet } from "lucide-react";
import { apiClient } from "@/lib/api/client";
import { depositExample } from "@/lib/settings/payment-rules";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { ErrorState, LoadingState, Money } from "@/components/admin";

/**
 * How customers pay. There is no cash on delivery: every order is a transfer
 * to the platform — the whole total, or (when enabled here) a deposit with the
 * balance paid in cash at the door. Checkout and the bots read the same two
 * settings through GET /public/payment-options.
 */
export function OrderDepositRulesCard() {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [enabled, setEnabled] = useState(true);
  const [percent, setPercent] = useState("");
  const [loadError, setLoadError] = useState<unknown>(null);

  // Pricing snapshot this card loaded (lost-update protection).
  const version = useRef<string | null>(null);

  const load = async () => {
    setLoadError(null);
    try {
      const s = await apiClient.getAdminPricingSettings();
      version.current = s.version ?? null;
      setEnabled(s.orderDepositEnabled ?? true);
      setPercent(String(Math.round((s.orderDepositPercent ?? 0.25) * 100)));
    } catch (error) {
      // Never show (and let the admin save) placeholder values over the real rule.
      setLoadError(error);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const example = depositExample(percent);
  const percentValid = example !== null;

  const save = async () => {
    if (enabled && !percentValid) {
      toast.error("يجب أن تكون نسبة العربون بين 1% و99%");
      return;
    }
    setSaving(true);
    try {
      const expectedVersion = version.current ?? undefined;
      await apiClient.updateAdminPricingSettings(
        enabled
          ? { orderDepositEnabled: true, orderDepositPercent: Number(percent) / 100, expectedVersion }
          : { orderDepositEnabled: false, expectedVersion }
      );
      toast.success("تم حفظ طريقة الدفع");
      await load();
    } catch (error) {
      toast.error(settingsSaveErrorMessage(error, "تعذّر حفظ طريقة الدفع"));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Wallet className="h-5 w-5" />
          طريقة الدفع
        </CardTitle>
        <CardDescription>
          لا يوجد دفع عند الاستلام. يحوّل العميل إلى حساب المنصة (بنكي أو إنستاباي) كامل قيمة الطلب، أو عربونًا ويدفع الباقي نقدًا عند الاستلام إذا فعّلت ذلك هنا.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-5">
        {loading ? (
          <LoadingState variant="list" count={2} />
        ) : loadError ? (
          <ErrorState
            compact
            error={loadError}
            onRetry={() => {
              setLoading(true);
              void load();
            }}
          />
        ) : (
          <>
            <div className="flex items-center justify-between rounded-lg border p-4">
              <div>
                <p className="font-medium">السماح بدفع عربون</p>
                <p className="text-xs text-muted-foreground">
                  {enabled
                    ? "مفعّل: العميل يختار بين تحويل كامل المبلغ أو عربون والباقي عند الاستلام."
                    : "متوقف: يجب أن يحوّل العميل كامل قيمة الطلب."}
                </p>
              </div>
              <Switch checked={enabled} onCheckedChange={setEnabled} aria-label="السماح بدفع عربون" />
            </div>

            <div className={`space-y-2 max-w-xs ${enabled ? "" : "opacity-50 pointer-events-none"}`}>
              <Label htmlFor="orderDepositPercent">نسبة العربون (%)</Label>
              <Input
                id="orderDepositPercent"
                type="number"
                min="1"
                max="99"
                step="1"
                value={percent}
                onChange={(e) => setPercent(e.target.value)}
                className={enabled && !percentValid ? "border-destructive focus-visible:ring-destructive" : ""}
              />
              <p className="text-xs text-muted-foreground">من إجمالي الطلب، بين 1% و99%، على أي حجم طلب.</p>
            </div>

            {enabled && example && (
              <div className="rounded-lg bg-muted/50 p-4 text-sm">
                <p className="font-medium mb-1">مثال:</p>
                <p className="text-muted-foreground">
                  طلب بقيمة <Money amount={example.orderTotal} /> ← عربون <Money amount={example.deposit} />، والباقي <Money amount={example.balance} /> نقدًا عند الاستلام.
                </p>
              </div>
            )}

            <Button onClick={save} disabled={saving}>
              {saving ? <Loader2 className="h-4 w-4 me-2 animate-spin" /> : <Save className="h-4 w-4 me-2" />}
              حفظ طريقة الدفع
            </Button>
          </>
        )}
      </CardContent>
    </Card>
  );
}
