"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { apiClient } from "@/lib/api/client";
import type { BomCoverageReport, BomPattern } from "@/lib/types";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { AlertTriangle, EyeOff, Undo2 } from "lucide-react";
import { toast } from "react-hot-toast";

export default function BomCoveragePage() {
  const [patterns, setPatterns] = useState<BomPattern[]>([]);
  const [patternId, setPatternId] = useState<string | undefined>();
  const [report, setReport] = useState<BomCoverageReport | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const load = useCallback(async (id?: string) => {
    setLoading(true);
    try {
      const r = await apiClient.getBomCoverage(id);
      setReport(r);
      setPatternId(r.patternId);
    } catch {
      toast.error("مفيش قالب نشط أو حصل خطأ في تحميل التغطية");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    apiClient.getBomPatterns().then((p: BomPattern[]) => setPatterns(p ?? []));
    load();
  }, [load]);

  const saveExclusions = async (next: { categoryIds: string[]; itemIds: string[] }) => {
    if (!report) return;
    setSaving(true);
    try {
      setReport(await apiClient.setBomExclusions(report.patternId, next));
    } catch {
      toast.error("مقدرناش نحفظ الاستثناء");
    } finally {
      setSaving(false);
    }
  };
  const excludeCategory = (id: string) =>
    report && saveExclusions({ ...report.exclusions, categoryIds: [...report.exclusions.categoryIds, id] });
  const excludeItem = (id: string) =>
    report && saveExclusions({ ...report.exclusions, itemIds: [...report.exclusions.itemIds, id] });
  const clearExclusions = () => saveExclusions({ categoryIds: [], itemIds: [] });

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold">تغطية قائمة المواد</h1>
          <p className="text-muted-foreground mt-1">
            المنتجات اللي القالب مش بيغطيها، والبنود اللي مش لاقية منتج أو مورد.
          </p>
        </div>
        <Select value={patternId} onValueChange={(v) => load(v)}>
          <SelectTrigger className="w-[260px]"><SelectValue placeholder="القالب" /></SelectTrigger>
          <SelectContent>
            {patterns.map((p) => <SelectItem key={p.id} value={p.id}>{p.name}</SelectItem>)}
          </SelectContent>
        </Select>
      </div>

      {loading || !report ? (
        <div className="grid gap-4 md:grid-cols-4">{Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-24 rounded-xl" />)}</div>
      ) : (
        <>
          <div className="grid gap-4 grid-cols-2 md:grid-cols-4">
            {[
              { label: "نسبة التغطية", value: `${report.totals.coveredPct}%` },
              { label: "منتجات غير مغطاة", value: report.totals.uncovered },
              { label: "مستثناة", value: report.totals.excluded },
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
            <CardHeader className="flex flex-row items-center justify-between">
              <CardTitle className="text-base">منتجات غير مغطاة ({report.totals.uncovered})</CardTitle>
              {(report.exclusions.categoryIds.length > 0 || report.exclusions.itemIds.length > 0) && (
                <Button size="sm" variant="ghost" className="gap-1" disabled={saving} onClick={clearExclusions}>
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
                    <span className="font-medium">{g.categoryName} <Badge variant="secondary">{g.items.length}</Badge></span>
                    <Button size="sm" variant="outline" className="gap-1" disabled={saving}
                      onClick={(e) => { e.preventDefault(); e.stopPropagation(); excludeCategory(g.categoryId); }}>
                      <EyeOff className="h-4 w-4" /> استثناء القسم
                    </Button>
                  </summary>
                  <ul className="mt-2 divide-y divide-border/60">
                    {g.items.map((it) => (
                      <li key={it.id} className="flex items-center justify-between py-1.5 text-sm">
                        <Link href={`/dashboard/items/${it.id}/edit`} className="hover:underline">{it.name}</Link>
                        <Button size="sm" variant="ghost" disabled={saving} onClick={() => excludeItem(it.id)}>استثناء</Button>
                      </li>
                    ))}
                  </ul>
                </details>
              ))}
            </CardContent>
          </Card>
        </>
      )}
    </div>
  );
}
