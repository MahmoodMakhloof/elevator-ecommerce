"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { AlertTriangle, CheckCircle2, EyeOff, ListTree, Undo2 } from "lucide-react";
import { toast } from "react-hot-toast";

import { apiClient } from "@/lib/api/client";
import type { BomCoverageReport, BomPattern } from "@/lib/types";
import { arabicErrorMessage } from "@/lib/i18n";
import { formatNumber } from "@/lib/format/format";
import { formatPercent } from "@/lib/projects";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import {
  EmptyState,
  ErrorState,
  LoadingState,
  PageHeader,
  Section,
  StatCard,
  useConfirm,
} from "@/components/admin";

type ApiError = { response?: { data?: { message?: unknown }; status?: number }; message?: string };

export default function BomCoveragePage() {
  const [patterns, setPatterns] = useState<BomPattern[]>([]);
  const [patternId, setPatternId] = useState<string | undefined>();
  const [report, setReport] = useState<BomCoverageReport | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(false);
  const { confirm, confirmDialog } = useConfirm();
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
      toast.error("لا يوجد قالب نشط أو تعذّر تحميل التغطية");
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
    } catch (e) {
      const err = e as ApiError;
      toast.error(
        `تعذّر حفظ الاستثناء: ${arabicErrorMessage(err.response?.data?.message ?? err.message, err.response?.status)}`,
      );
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

  const askClearExclusions = async () => {
    if (!report) return;
    const { confirmed } = await confirm({
      title: "إلغاء كل الاستثناءات؟",
      description: `سيعود ${formatNumber(report.exclusions.categoryIds.length)} قسم و${formatNumber(
        report.exclusions.itemIds.length,
      )} صنف إلى قائمة الأصناف غير المغطاة.`,
      confirmLabel: "إلغاء الاستثناءات",
      cancelLabel: "رجوع",
      tone: "destructive",
    });
    if (confirmed) void clearExclusions();
  };

  const hasExclusions =
    !!report && (report.exclusions.categoryIds.length > 0 || report.exclusions.itemIds.length > 0);

  return (
    <div>
      <PageHeader
        title="تغطية قوائم المواد"
        description="الأصناف التي لا يغطيها القالب، والبنود التي لا تجد صنفًا أو موردًا."
        actions={
          <Select value={patternId ?? ""} onValueChange={(v) => load(v)}>
            <SelectTrigger className="w-full sm:w-[260px]" aria-label="القالب">
              <SelectValue placeholder="القالب" />
            </SelectTrigger>
            <SelectContent>
              {patterns.map((p) => (
                <SelectItem key={p.id} value={p.id}>
                  {p.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        }
      />

      {error && !report ? (
        <div className="flex flex-col items-center gap-3">
          <ErrorState
            className="w-full"
            title="تعذّر تحميل التغطية"
            description="قد لا يوجد قالب نشط. راجع قوالب قوائم المواد ثم أعد المحاولة."
            onRetry={() => void load(patternId)}
          />
          <Button asChild variant="link" size="sm">
            <Link href="/dashboard/bom-patterns">قوالب قوائم المواد</Link>
          </Button>
        </div>
      ) : loading || !report ? (
        <LoadingState variant="cards" count={4} />
      ) : (
        <div className="flex flex-col gap-6">
          <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
            <StatCard label="نسبة التغطية" value={formatPercent(report.totals.coveredPct)} />
            <StatCard label="مستثناة" value={formatNumber(report.totals.excluded)} />
            <StatCard label="بدائل لا تطابق أصنافًا" value={formatNumber(report.deadAlternatives.length)} />
            <StatCard label="بنود بدون مورد" value={formatNumber(report.unsuppliedLines.length)} />
          </div>

          {report.deadAlternatives.length > 0 || report.unsuppliedLines.length > 0 ? (
            <Section
              title="تنبيهات القالب"
              icon={<AlertTriangle className="text-destructive" />}
              className="border-destructive/40"
              actions={
                <Button asChild variant="outline" size="sm">
                  <Link href={`/dashboard/bom-patterns/${report.patternId}/edit`}>تعديل القالب</Link>
                </Button>
              }
            >
              <ul className="flex flex-col gap-2 text-sm">
                {report.deadAlternatives.map((d) => (
                  <li key={`${d.lineId}-${d.index}`}>
                    البند <b>{d.lineLabel}</b>: البديل «{d.label}» لا يطابق أي صنف نشط.
                  </li>
                ))}
                {report.unsuppliedLines.map((u) => (
                  <li key={u.lineId}>
                    البند <b>{u.lineLabel}</b>: لا يوجد مورد نشط لأي صنف من بدائله.
                  </li>
                ))}
              </ul>
            </Section>
          ) : null}

          <Section
            title={`أصناف غير مغطاة (${formatNumber(report.totals.uncovered)})`}
            icon={<ListTree />}
            actions={
              hasExclusions ? (
                <Button size="sm" variant="ghost" disabled={saving} onClick={() => void askClearExclusions()}>
                  <Undo2 aria-hidden="true" />
                  إلغاء كل الاستثناءات
                </Button>
              ) : null
            }
          >
            {report.uncovered.length === 0 ? (
              <EmptyState
                compact
                icon={<CheckCircle2 />}
                title="كل الأصناف النشطة مغطاة أو مستثناة"
                description="لا يوجد صنف نشط خارج هذا القالب."
              />
            ) : (
              <div className="flex flex-col gap-3">
                {report.uncovered.map((g) => (
                  <details key={g.categoryId} className="rounded-md border border-border p-3">
                    <summary className="flex cursor-pointer items-center justify-between gap-2 rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                      <span className="flex min-w-0 flex-wrap items-center gap-2 break-words font-medium">
                        {g.categoryName}
                        <Badge variant="neutral">{formatNumber(g.items.length)}</Badge>
                      </span>
                      <Button
                        size="sm"
                        variant="outline"
                        className="shrink-0"
                        disabled={saving}
                        onClick={(e) => {
                          e.preventDefault();
                          e.stopPropagation();
                          excludeCategory(g.categoryId);
                        }}
                      >
                        <EyeOff aria-hidden="true" />
                        استثناء القسم
                      </Button>
                    </summary>
                    <ul className="mt-2 divide-y divide-border">
                      {g.items.map((it) => (
                        <li key={it.id} className="flex items-center justify-between gap-2 py-1.5 text-sm">
                          <Link
                            href={`/dashboard/items/${it.id}/edit`}
                            className="min-w-0 break-words rounded-sm hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                          >
                            {it.name}
                          </Link>
                          <Button
                            size="sm"
                            variant="ghost"
                            className="shrink-0"
                            disabled={saving}
                            onClick={() => excludeItem(it.id)}
                          >
                            استثناء
                          </Button>
                        </li>
                      ))}
                    </ul>
                  </details>
                ))}
              </div>
            )}
          </Section>
        </div>
      )}
      {confirmDialog}
    </div>
  );
}
