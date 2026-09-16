"use client";

import { useEffect, useState } from "react";
import { isAxiosError } from "axios";
import { toast } from "react-hot-toast";
import { Loader2, Save, Wallet } from "lucide-react";
import { apiClient } from "@/lib/api/client";
import { formatCurrency } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";

/**
 * When a cash order needs a deposit before it goes to a trader.
 *
 * Each customer can order up to a cash cap without paying anything upfront.
 * The cap starts at the base and grows with every order they actually
 * received, up to the ceiling. Above it, the order waits for a deposit.
 */
export function OrderDepositRulesCard() {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [enabled, setEnabled] = useState(true);
  const [base, setBase] = useState("");
  const [increment, setIncrement] = useState("");
  const [max, setMax] = useState("");
  const [percent, setPercent] = useState("");

  const load = async () => {
    try {
      const s = await apiClient.getAdminPricingSettings();
      setEnabled(s.orderDepositEnabled ?? true);
      setBase(String(s.codCapBase ?? 15000));
      setIncrement(String(s.codCapIncrement ?? 10000));
      setMax(String(s.codCapMax ?? 200000));
      setPercent(String(Math.round((s.orderDepositPercent ?? 0.25) * 100)));
    } catch {
      toast.error("تعذر تحميل إعدادات العربون");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const n = (v: string) => Number(v);
  const valid = {
    base: Number.isFinite(n(base)) && n(base) >= 1,
    increment: Number.isFinite(n(increment)) && n(increment) >= 0,
    max: Number.isFinite(n(max)) && n(max) >= 0 && (n(max) === 0 || n(max) >= n(base)),
    percent: Number.isFinite(n(percent)) && n(percent) >= 1 && n(percent) <= 99,
  };

  const save = async () => {
    if (enabled && !Object.values(valid).every(Boolean)) {
      toast.error("راجع الأرقام المعلّمة بالأحمر");
      return;
    }
    setSaving(true);
    try {
      await apiClient.updateAdminPricingSettings(
        enabled
          ? {
              orderDepositEnabled: true,
              codCapBase: n(base),
              codCapIncrement: n(increment),
              codCapMax: n(max),
              orderDepositPercent: n(percent) / 100,
            }
          : { orderDepositEnabled: false }
      );
      toast.success("تم حفظ قواعد العربون");
      await load();
    } catch (error) {
      const message = isAxiosError(error) ? error.response?.data?.message : undefined;
      toast.error(Array.isArray(message) ? message.join("، ") : message || "تعذر حفظ قواعد العربون");
    } finally {
      setSaving(false);
    }
  };

  const errorClass = (ok: boolean) => (enabled && !ok ? "border-red-500 focus-visible:ring-red-500" : "");
  const exampleOrders = [0, 1, 3];

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Wallet className="h-5 w-5" />
          العربون على طلبات الكاش الكبيرة
        </CardTitle>
        <CardDescription>
          كل عميل يقدر يطلب كاش عند الاستلام لحد مبلغ معين. لو الطلب أكبر من كده، الطلب يستنى عربون قبل ما يتبعت لتاجر.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-5">
        {loading ? (
          <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
        ) : (
          <>
            <div className="flex items-center justify-between rounded-lg border p-4">
              <div>
                <p className="font-medium">اطلب عربون على الطلبات الكبيرة</p>
                <p className="text-xs text-muted-foreground">
                  {enabled ? "مفعّل: الطلب اللي فوق الحد يستنى العربون." : "متوقف: كل طلبات الكاش بتتبعت للتاجر على طول."}
                </p>
              </div>
              <Switch checked={enabled} onCheckedChange={setEnabled} aria-label="تفعيل العربون" />
            </div>

            <div className={`grid gap-4 md:grid-cols-2 ${enabled ? "" : "opacity-50 pointer-events-none"}`}>
              <div className="space-y-2">
                <Label htmlFor="codCapBase">الحد لعميل جديد (ج.م)</Label>
                <Input id="codCapBase" type="number" min="1" step="500" value={base} onChange={(e) => setBase(e.target.value)} className={errorClass(valid.base)} />
                <p className="text-xs text-muted-foreground">أكبر طلب كاش لعميل لسه مستلمش أي طلب.</p>
              </div>
              <div className="space-y-2">
                <Label htmlFor="codCapIncrement">زيادة الحد مع كل طلب اتسلّم (ج.م)</Label>
                <Input id="codCapIncrement" type="number" min="0" step="500" value={increment} onChange={(e) => setIncrement(e.target.value)} className={errorClass(valid.increment)} />
                <p className="text-xs text-muted-foreground">العميل اللي بيستلم طلباته بيكسب ثقة وحده أكبر.</p>
              </div>
              <div className="space-y-2">
                <Label htmlFor="codCapMax">أقصى حد (ج.م)</Label>
                <Input id="codCapMax" type="number" min="0" step="1000" value={max} onChange={(e) => setMax(e.target.value)} className={errorClass(valid.max)} />
                <p className="text-xs text-muted-foreground">الحد مش بيعدّي الرقم ده مهما زادت الطلبات. 0 = من غير سقف.</p>
              </div>
              <div className="space-y-2">
                <Label htmlFor="orderDepositPercent">نسبة العربون (%)</Label>
                <Input id="orderDepositPercent" type="number" min="1" max="99" step="1" value={percent} onChange={(e) => setPercent(e.target.value)} className={errorClass(valid.percent)} />
                <p className="text-xs text-muted-foreground">من إجمالي الطلب، بين 1% و99%.</p>
              </div>
            </div>

            {enabled && Object.values(valid).every(Boolean) && (
              <div className="rounded-lg bg-muted/50 p-4 text-sm space-y-1">
                <p className="font-medium mb-1">يعني إيه ده عمليًا:</p>
                {exampleOrders.map((delivered) => {
                  const grown = n(base) + delivered * n(increment);
                  const cap = n(max) > 0 ? Math.min(grown, n(max)) : grown;
                  return (
                    <p key={delivered} className="text-muted-foreground">
                      عميل استلم {delivered} طلب: يطلب كاش لحد {formatCurrency(cap)}، وفوقه يدفع عربون {n(percent)}%.
                    </p>
                  );
                })}
              </div>
            )}

            <Button onClick={save} disabled={saving}>
              {saving ? <Loader2 className="h-4 w-4 me-2 animate-spin" /> : <Save className="h-4 w-4 me-2" />}
              حفظ قواعد العربون
            </Button>
          </>
        )}
      </CardContent>
    </Card>
  );
}
