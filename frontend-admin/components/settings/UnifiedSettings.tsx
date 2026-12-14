"use client";

import { settingsSaveErrorMessage } from "@/lib/settings/stale-write";
import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { toast } from "react-hot-toast";
import { ExternalLink, Loader2, RotateCcw, Save, Search, TrendingUp } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { EmptyState, ErrorState, LoadingState, SearchInput, usePrompt } from "@/components/admin";
import { confirmationRequired } from "@/lib/monetization";
import { apiClient } from "@/lib/api/client";
import {
  dirtyKeys,
  displayValue,
  groupByDomain,
  isProfitSwitchOn,
  matchesSearch,
  validateValue,
  type RegistryDefinition,
  type RegistryDomain,
} from "@/lib/settings/registry-view";

/**
 * «الإعدادات» — every registry-declared business setting in one place,
 * grouped by the ten domains, searchable, with each key's default and current
 * value, client-side validation (the backend re-validates on save) and profit
 * switches marked. Structured values (commission bands, bank account, rate
 * cards, subscription prices) stay read-only here and link to their editor.
 */
export function UnifiedSettings({ onSaved }: { onSaved?: (values: Record<string, string>, versions?: Record<string, string | null>) => void } = {}) {
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<unknown>(null);
  const [domains, setDomains] = useState<RegistryDomain[]>([]);
  const [definitions, setDefinitions] = useState<RegistryDefinition[]>([]);
  const [values, setValues] = useState<Record<string, string>>({});
  const [saved, setSaved] = useState<Record<string, string>>({});
  const [versions, setVersions] = useState<Record<string, string | null>>({});
  const [query, setQuery] = useState("");
  const [domainFilter, setDomainFilter] = useState<string>("all");
  const [profitOnly, setProfitOnly] = useState(false);
  const [saving, setSaving] = useState(false);
  const { prompt, dialog: promptDialog } = usePrompt();

  const load = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const data = await apiClient.getUnifiedSettings();
      setDomains(data.domains ?? []);
      setDefinitions(data.definitions as RegistryDefinition[]);
      setValues(data.values);
      setSaved(data.values);
      setVersions(data.versions ?? {});
    } catch (error) {
      setLoadError(error);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const dirty = useMemo(() => dirtyKeys(values, saved), [values, saved]);
  const byKey = useMemo(() => new Map(definitions.map((d) => [d.key, d])), [definitions]);
  const errors = useMemo(() => {
    const out: Record<string, string> = {};
    for (const key of dirty) {
      const d = byKey.get(key);
      const error = d ? validateValue(d, values[key] ?? "") : null;
      if (error) out[key] = error;
    }
    return out;
  }, [dirty, byKey, values]);

  useEffect(() => {
    if (dirty.length === 0) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty.length]);

  const groups = useMemo(
    () =>
      groupByDomain(
        domains,
        definitions,
        (d) =>
          (domainFilter === "all" || d.domain === domainFilter) &&
          (!profitOnly || d.profitSwitch === true) &&
          matchesSearch(d, query),
      ),
    [domains, definitions, domainFilter, profitOnly, query],
  );

  const profitSwitches = useMemo(() => definitions.filter((d) => d.profitSwitch), [definitions]);
  const profitOnCount = profitSwitches.filter((d) => isProfitSwitchOn(d, values[d.key])).length;

  const setValue = (key: string, value: string) => setValues((prev) => ({ ...prev, [key]: value }));

  const save = async (confirmOpen?: string[]): Promise<void> => {
    if (Object.keys(errors).length > 0) {
      toast.error("صحّح القيم المعلَّمة قبل الحفظ");
      return;
    }
    setSaving(true);
    try {
      const patch: Record<string, string> = {};
      for (const key of dirty) patch[key] = values[key] ?? "";
      const expected: Record<string, string | null> = {};
      for (const key of dirty) if (key in versions) expected[key] = versions[key];
      const result = await apiClient.updateUnifiedSettings(patch, expected, confirmOpen);
      if (result?.versions) setVersions((prev) => ({ ...prev, ...result.versions }));
      const next = (result?.values as Record<string, string> | undefined) ?? { ...saved, ...patch };
      setValues(next);
      setSaved(next);
      onSaved?.(next, result?.versions);
      toast.success("تم حفظ الإعدادات");
    } catch (error) {
      const need = confirmationRequired(error);
      if (!need) {
        toast.error(settingsSaveErrorMessage(error, "تعذّر حفظ الإعدادات"));
        return;
      }
      // A profit switch opens before its date or with unmet gates: advisory, so ask for a typed, logged confirmation.
      const phrases: string[] = [];
      for (const m of need) {
        const typed = await prompt({
          title: "فتح مفتاح ربح قبل جاهزيته؟",
          description: `${m.unmetAr.join("؛ ")}. هذا قرار استرشادي وليس منعًا، لكنه يُسجَّل باسمك في سجل النشاط. الأفضل الفتح من صفحة «جاهزية الربح».`,
          label: `للتأكيد اكتب: ${m.phrase}`,
          dir: "ltr",
          confirmLabel: "احفظ وافتح المفتاح",
          validate: (v) => (v.trim() === m.phrase ? null : `اكتب النص بالضبط: ${m.phrase}`),
        });
        if (typed === null) return;
        phrases.push(m.phrase);
      }
      setSaving(false);
      await save(phrases);
      return;
    } finally {
      setSaving(false);
    }
  };

  if (loading) return <LoadingState variant="detail" />;
  if (loadError) return <ErrorState error={loadError} onRetry={() => void load()} />;

  return (
    <div className="space-y-6">
      {promptDialog}
      <Card>
        <CardContent className="flex flex-col gap-4 pt-6 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-1 flex-col gap-3 sm:flex-row sm:items-center">
            <SearchInput
              value={query}
              onChange={setQuery}
              placeholder="ابحث باسم الإعداد أو وصفه أو مفتاحه…"
              className="sm:max-w-sm"
              aria-label="بحث في الإعدادات"
            />
            <Select value={domainFilter} onValueChange={setDomainFilter}>
              <SelectTrigger className="sm:w-56" aria-label="المجال">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">كل المجالات</SelectItem>
                {domains.map((d) => (
                  <SelectItem key={d.id} value={d.id}>
                    {d.labelAr}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <label className="flex items-center gap-2 text-sm">
              <Switch checked={profitOnly} onCheckedChange={setProfitOnly} aria-label="مفاتيح الربح فقط" />
              مفاتيح الربح فقط
            </label>
          </div>
          <div className="flex items-center gap-3">
            <Badge variant={profitOnCount > 0 ? "warning" : "neutral"}>
              <TrendingUp />
              مفاتيح الربح المفعّلة: {profitOnCount} من {profitSwitches.length}
            </Badge>
            <Button onClick={() => void save()} disabled={saving || dirty.length === 0}>
              {saving ? <Loader2 className="me-2 h-4 w-4 animate-spin" /> : <Save className="me-2 h-4 w-4" />}
              {dirty.length > 0 ? `حفظ ${dirty.length} تعديل` : "لا توجد تعديلات"}
            </Button>
          </div>
        </CardContent>
      </Card>

      {groups.length === 0 ? (
        <EmptyState icon={<Search />} title="لا توجد إعدادات مطابقة" description="جرّب كلمة أخرى أو اختر «كل المجالات»." />
      ) : (
        groups.map(({ domain, definitions: rows }) => (
          <Card key={domain.id} id={`domain-${domain.id}`}>
            <CardHeader>
              <CardTitle>
                {domain.labelAr} <span className="text-sm font-normal text-muted-foreground">({domain.labelEn})</span>
              </CardTitle>
              <CardDescription>{domain.descriptionAr}</CardDescription>
            </CardHeader>
            <CardContent className="divide-y">
              {rows.map((d) => (
                <SettingRow
                  key={d.key}
                  definition={d}
                  value={values[d.key] ?? ""}
                  savedValue={saved[d.key] ?? ""}
                  error={errors[d.key] ?? null}
                  onChange={(v) => setValue(d.key, v)}
                />
              ))}
            </CardContent>
          </Card>
        ))
      )}
    </div>
  );
}

export function SettingRow({
  definition: d,
  value,
  savedValue,
  error,
  onChange,
}: {
  definition: RegistryDefinition;
  value: string;
  savedValue: string;
  error: string | null;
  onChange: (value: string) => void;
}) {
  const id = `setting-${d.key}`;
  const isDirty = value !== savedValue;
  const defaultValue = d.defaultValue ?? "";
  const profitOn = isProfitSwitchOn(d, value);
  const bounds = d.type === "number" && d.min != null && d.max != null ? ` · من ${d.min} إلى ${d.max}` : "";

  return (
    <div className={`grid gap-3 py-4 md:grid-cols-[minmax(0,1fr)_minmax(0,320px)] ${isDirty ? "bg-warning-soft/30" : ""}`}>
      <div className="space-y-1">
        <div className="flex flex-wrap items-center gap-2">
          <Label htmlFor={id} className="text-sm font-semibold">
            {d.label}
          </Label>
          {d.profitSwitch ? (
            <Badge variant={profitOn ? "warning" : "neutral"}>
              <TrendingUp />
              {profitOn ? "مفتاح ربح — مفعّل" : "مفتاح ربح — متوقف"}
            </Badge>
          ) : null}
          {isDirty ? <Badge variant="info">معدَّل</Badge> : null}
        </div>
        {d.description ? <p className="text-xs text-muted-foreground">{d.description}</p> : null}
        <p className="text-xs text-muted-foreground" dir="ltr">
          <code>{d.key}</code>
          {d.labelEn ? ` · ${d.labelEn}` : ""}
        </p>
        <p className="text-xs text-muted-foreground">
          الافتراضي: <span dir="auto">{displayValue(d, defaultValue)}</span>
          {" · "}الحالي: <span dir="auto">{displayValue(d, savedValue)}</span>
          {bounds}
        </p>
      </div>

      <div className="space-y-1">
        {d.adminHref ? (
          <Button asChild variant="outline" size="sm">
            <Link href={d.adminHref}>
              <ExternalLink className="me-2 h-4 w-4" />
              يُعدَّل من صفحته المخصّصة
            </Link>
          </Button>
        ) : d.type === "boolean" ? (
          <div className="flex items-center gap-3">
            <Switch id={id} checked={value === "1"} onCheckedChange={(on) => onChange(on ? "1" : "0")} aria-label={d.label} />
            <span className="text-sm text-muted-foreground">{value === "1" ? "مفعّل" : "متوقف"}</span>
          </div>
        ) : d.type === "select" ? (
          <Select value={value || defaultValue} onValueChange={onChange}>
            <SelectTrigger id={id} aria-label={d.label}>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {(d.options ?? []).map((o) => (
                <SelectItem key={o.value} value={o.value}>
                  {o.labelAr}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        ) : d.type === "textarea" || d.type === "json" ? (
          <Textarea id={id} value={value} rows={2} dir={d.type === "json" ? "ltr" : undefined} placeholder={d.placeholder ?? ""} onChange={(e) => onChange(e.target.value)} />
        ) : (
          <Input
            id={id}
            value={value}
            placeholder={d.placeholder ?? defaultValue}
            inputMode={d.type === "number" ? "decimal" : undefined}
            dir={d.type === "text" ? undefined : "ltr"}
            aria-invalid={error ? true : undefined}
            onChange={(e) => onChange(e.target.value)}
          />
        )}
        {error ? <p className="text-xs text-destructive">{error}</p> : null}
        {!d.adminHref && defaultValue !== "" && value !== defaultValue ? (
          <Button type="button" variant="ghost" size="sm" onClick={() => onChange(defaultValue)}>
            <RotateCcw className="me-2 h-3 w-3" />
            استعادة الافتراضي
          </Button>
        ) : null}
      </div>
    </div>
  );
}
