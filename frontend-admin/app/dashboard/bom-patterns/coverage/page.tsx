"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { apiClient } from "@/lib/api/client";
import type { BomCoverageReport, BomPattern } from "@/lib/types";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { AlertTriangle, EyeOff, Undo2 } from "lucide-react";
import { toast } from "react-hot-toast";

export default function BomCoveragePage() {
  const [patterns, setPatterns] = useState<BomPattern[]>([]);
  const [patternId, setPatternId] = useState<string | undefined>();
  const [report, setReport] = useState<BomCoverageReport | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(false);
  const [confirmingClear, setConfirmingClear] = useState(false);
  const exclusionsRef = useRef<{ categoryIds: string[]; itemIds: string[] }>({ categoryIds: [], itemIds: [] });
  const savingRef = useRef(false);
  const lastPatternRef = useRef<string | undefined>(undefined);

  const load = useCallback(async (id?: string) => {
    setLoading(true);
    try {
      const r = await apiClient.getBomCoverage(id);
      setReport(r);
      exclusionsRef.current = r.exclusions;
      lastPatternRef.current = r.patternId;
      setPatternId(r.patternId);
      setError(false);
    } catch {
      toast.error("مفيش قالب نشط أو حصل خطأ في تحميل التغطية");
      if (lastPatternRef.current) setPatternId(lastPatternRef.current);
      else setError(true);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    apiClient.getBomPatterns().then((p: BomPattern[]) => setPatterns(p ?? [])).catch(() => setPatterns([]));
    load();
  }, [load]);

  const saveExclusions = async (next: { categoryIds: string[]; itemIds: string[] }) => {
    if (!report || savingRef.current) return;
    savingRef.current = true;
    setSaving(true);
    try {
      const r = await apiClient.setBomExclusions(report.patternId, next);
      exclusionsRef.current = r.exclusions;
      setReport(r);
    } catch {
      toast.error("مقدرناش نحفظ الاستثناء");
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  };
  const excludeCategory = (id: string) => {
    const cur = exclusionsRef.current;
    return saveExclusions({ ...cur, categoryIds: Array.from(new Set([...cur.categoryIds, id])) });
  };
  const excludeItem = (id: string) => {
    const cur = exclusionsRef.current;
    return saveExclusions({ ...cur, itemIds: Array.from(new Set([...cur.itemIds, id])) });
  };
  const clearExclusions = () => saveExclusions({ categoryIds: [], itemIds: [] });

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="min-w-0">
          <h1 className="text-3xl font-bold">تغطية قائمة المواد</h1>
          <p className="text-muted-foreground mt-1">
            المنتجات اللي القالب مش بيغطيها، والبنود اللي مش لاقية منتج أو مورد.
          </p>
        </div>
        <Select value={patternId ?? ""} onValueChange={(v) => load(v)}>
          <SelectTrigger className="w-full sm:w-[260px]"><SelectValue placeholder="القالب" /></SelectTrigger>
          <SelectContent>
            {patterns.map((p) => <SelectItem key={p.id} value={p.id}>{p.name}</SelectItem>)}
          </SelectContent>
        </Select>
      </div>

      {error && !report ? (
        <Card>
          <CardContent className="p-6 space-y-3 text-sm">
            <p>مفيش قالب نشط أو حصل خطأ في تحميل التغطية.</p>
            <Link href="/dashboard/bom-patterns" className="text-primary underline">قوالب قوائم المواد</Link>
          </CardContent>
        </Card>
      ) : loading || !report ? (
        <div className="grid gap-4 md:grid-cols-4">{Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-24 rounded-xl" />)}</div>
      ) : (
        <>
          <div className="grid gap-4 grid-cols-2 md:grid-cols-4">
            {[
              { label: "نسبة التغطية", value: `${report.totals.coveredPct}%` },
              { label: "مستثناة", value: report.totals.excluded },
              { label: "بدائل مش لاقية منتجات", value: report.deadAlternatives.length },
              { label: "بنود بدون مورد", value: report.unsuppliedLines.length },
            ].map((k) => (
              <Card key={k.label}>
                <CardContent className="p-4">
                  <p className="text-sm text-muted-foreground">{k.label}</p>
                  <p className="text-2xl font-bold mt-1">{k.value}</p>
                </CardContent>
              </Card>
            ))}
          </div>

          {(report.deadAlternatives.length > 0 || report.unsuppliedLines.length > 0) && (
            <Card className="border-destructive/40">
              <CardHeader><CardTitle className="flex items-center gap-2 text-base"><AlertTriangle className="h-4 w-4 text-destructive" /> تنبيهات القالب</CardTitle></CardHeader>
              <CardContent className="space-y-2 text-sm">
                {report.deadAlternatives.map((d) => (
                  <p key={`${d.lineId}-${d.index}`}>البند <b>{d.lineLabel}</b>: البديل «{d.label}» مش بيطابق أي منتج نشط.</p>
                ))}
                {report.unsuppliedLines.map((u) => (
                  <p key={u.lineId}>البند <b>{u.lineLabel}</b>: ولا منتج من بدائله عليه مورد نشط.</p>
                ))}
                <Link href={`/dashboard/bom-patterns/${report.patternId}/edit`} className="text-primary underline">تعديل القالب</Link>
              </CardContent>
            </Card>
          )}

          <Card>
            <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2">
              <CardTitle className="text-base">منتجات غير مغطاة ({report.totals.uncovered})</CardTitle>
              {(report.exclusions.categoryIds.length > 0 || report.exclusions.itemIds.length > 0) && (
                <Button size="sm" variant="ghost" className="gap-1" disabled={saving} onClick={() => setConfirmingClear(true)}>
                  <Undo2 className="h-4 w-4" /> إلغاء كل الاستثناءات
                </Button>
              )}
            </CardHeader>
            <CardContent className="space-y-3">
              {report.uncovered.length === 0 ? (
                <p className="text-muted-foreground text-sm">كل المنتجات النشطة متغطية أو مستثناة.</p>
              ) : report.uncovered.map((g) => (
                <details key={g.categoryId} className="rounded-lg border border-border/60 p-3">
                  <summary className="flex cursor-pointer items-center justify-between gap-2">
                    <span className="min-w-0 break-words font-medium">{g.categoryName} <Badge variant="secondary">{g.items.length}</Badge></span>
                    <Button size="sm" variant="outline" className="gap-1 shrink-0" disabled={saving}
                      onClick={(e) => { e.preventDefault(); e.stopPropagation(); excludeCategory(g.categoryId); }}>
                      <EyeOff className="h-4 w-4" /> استثناء القسم
                    </Button>
                  </summary>
                  <ul className="mt-2 divide-y divide-border/60">
                    {g.items.map((it) => (
                      <li key={it.id} className="flex items-center justify-between gap-2 py-1.5 text-sm">
                        <Link href={`/dashboard/items/${it.id}/edit`} className="min-w-0 break-words hover:underline">{it.name}</Link>
                        <Button size="sm" variant="ghost" className="shrink-0" disabled={saving} onClick={() => excludeItem(it.id)}>استثناء</Button>
                      </li>
                    ))}
                  </ul>
                </details>
              ))}
            </CardContent>
          </Card>
        </>
      )}
      <AlertDialog open={confirmingClear} onOpenChange={setConfirmingClear}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>إلغاء كل الاستثناءات؟</AlertDialogTitle>
            <AlertDialogDescription>
              {report
                ? `هيرجع ${report.exclusions.categoryIds.length} قسم و${report.exclusions.itemIds.length} منتج لقائمة المنتجات غير المغطاة.`
                : null}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>رجوع</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => clearExclusions()}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              إلغاء الاستثناءات
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
