"use client";

/**
 * «المرحلة التجريبية» (docs/PILOT.md): which sections are shown and where
 * requests are accepted, plus the waitlist of people outside the pilot area.
 * Saving writes pilot.hiddenSections / pilot.regions (GET|PUT /admin/pilot).
 * Nothing set = every section open everywhere.
 */

import { useEffect, useMemo, useState } from "react";
import { Download, Save } from "lucide-react";
import { toast } from "react-hot-toast";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { DateText, EmptyState, ErrorState, LoadingState, PageHeader, Section } from "@/components/admin";
import { PILOT_SECTIONS, PILOT_SECTION_AR, opsAdmin, type PilotSection } from "@/lib/ops";
import { useAsync } from "@/lib/use-async";

type CountryMode = "ALL" | "REGIONS";

export default function PilotPage() {
  const scope = useAsync(() => opsAdmin.pilot(), []);
  const [hidden, setHidden] = useState<PilotSection[]>([]);
  const [limited, setLimited] = useState(false);
  const [regions, setRegions] = useState<Record<string, string[]>>({});
  const [saving, setSaving] = useState(false);
  const [contacted, setContacted] = useState("0");
  const waitlist = useAsync(() => opsAdmin.waitlist({ contacted }), [contacted]);

  useEffect(() => {
    if (!scope.data) return;
    setHidden(scope.data.hiddenSections);
    setRegions(scope.data.regions);
    setLimited(Object.keys(scope.data.regions).length > 0);
  }, [scope.data]);

  const countries = useMemo(() => scope.data?.countries ?? [], [scope.data]);
  const modeOf = (code: string): CountryMode | null => (!(code in regions) ? null : regions[code].length ? "REGIONS" : "ALL");

  const toggleSection = (s: PilotSection, shown: boolean) =>
    setHidden((h) => (shown ? h.filter((x) => x !== s) : [...new Set([...h, s])]));

  const setCountry = (code: string, mode: CountryMode | null) =>
    setRegions((r) => {
      const next = { ...r };
      if (mode === null) delete next[code];
      else next[code] = mode === "ALL" ? [] : r[code]?.length ? r[code] : [];
      return next;
    });

  const toggleRegion = (code: string, id: string, on: boolean) =>
    setRegions((r) => ({ ...r, [code]: on ? [...new Set([...(r[code] ?? []), id])] : (r[code] ?? []).filter((x) => x !== id) }));

  const save = async () => {
    setSaving(true);
    try {
      const res = await opsAdmin.savePilot({ hiddenSections: hidden, regions: limited ? regions : {}, expectedVersion: scope.data?.version });
      scope.setData(res);
      toast.success("اتحفظت إعدادات المرحلة التجريبية");
    } catch (e) {
      const m = (e as { response?: { data?: { message?: string; code?: string } } })?.response?.data;
      toast.error(m?.code === "SETTINGS_STALE" ? "حد تاني عدّل الإعدادات. حدّث الصفحة وحاول تاني." : typeof m?.message === "string" ? m.message : "فشل الحفظ");
    } finally {
      setSaving(false);
    }
  };

  if (scope.loading && !scope.data) return <LoadingState />;
  if (scope.error && !scope.data) return <ErrorState error={scope.error} onRetry={scope.reload} />;

  return (
    <div className="space-y-5">
      <PageHeader
        title="المرحلة التجريبية"
        description="اختر الأقسام الظاهرة والمناطق التي تُقبل منها الطلبات. ما لم تحدّد شيئًا يبقى كل شيء مفتوحًا في كل مكان. خارج المناطق يُعرض على الشخص ترك رقمه في قائمة الانتظار."
        actions={
          <Button onClick={() => void save()} disabled={saving}>
            <Save className="size-4" /> حفظ
          </Button>
        }
      />

      <Section title="الأقسام الظاهرة" description="القسم المخفي يختفي من الموقع والتطبيقات وخريطة الموقع، ويُرفض إنشاء طلب جديد فيه برسالة لطيفة.">
        <div className="grid gap-3 sm:grid-cols-2">
          {PILOT_SECTIONS.map((s) => (
            <div key={s} className="flex min-h-11 items-center justify-between gap-3 rounded-md border border-border px-3">
              <Label htmlFor={`sec-${s}`} className="text-sm font-medium">{PILOT_SECTION_AR[s]}</Label>
              <Switch id={`sec-${s}`} checked={!hidden.includes(s)} onCheckedChange={(v) => toggleSection(s, v)} />
            </div>
          ))}
        </div>
      </Section>

      <Section title="المناطق" description="عند التفعيل لا تُقبل الطلبات إلا من الدول والمحافظات المحددة.">
        <div className="mb-3 flex min-h-11 items-center justify-between gap-3 rounded-md border border-border px-3">
          <Label htmlFor="limit-areas" className="text-sm font-medium">قصر الطلبات على مناطق محددة</Label>
          <Switch id="limit-areas" checked={limited} onCheckedChange={setLimited} />
        </div>
        {limited ? (
          <div className="space-y-4">
            {countries.map((c) => {
              const mode = modeOf(c.code);
              return (
                <div key={c.code} className="space-y-2 rounded-md border border-border p-3">
                  <div className="flex flex-wrap items-center gap-4">
                    <span className="min-w-28 text-sm font-semibold">{c.nameAr}</span>
                    {(
                      [
                        [null, "مغلقة"],
                        ["ALL", "كل المحافظات"],
                        ["REGIONS", "محافظات محددة"],
                      ] as Array<[CountryMode | null, string]>
                    ).map(([m, label]) => (
                      <label key={String(m)} className="flex min-h-11 cursor-pointer items-center gap-2 text-sm">
                        <input type="radio" name={`mode-${c.code}`} checked={mode === m} onChange={() => setCountry(c.code, m)} className="size-4 accent-primary" />
                        {label}
                      </label>
                    ))}
                  </div>
                  {mode === "REGIONS" ? (
                    <div className="grid gap-2 sm:grid-cols-3">
                      {c.regions.map((r) => (
                        <label key={r.id} className="flex min-h-11 cursor-pointer items-center gap-2 text-sm">
                          <Checkbox checked={(regions[c.code] ?? []).includes(r.id)} onCheckedChange={(v) => toggleRegion(c.code, r.id, v === true)} />
                          {r.nameAr}
                        </label>
                      ))}
                      {(regions[c.code] ?? []).length === 0 ? <p className="col-span-full text-xs text-muted-foreground">بدون اختيار محافظة تُعامل الدولة كأنها مفتوحة بالكامل.</p> : null}
                    </div>
                  ) : null}
                </div>
              );
            })}
          </div>
        ) : null}
      </Section>

      <Section
        title="قائمة الانتظار"
        description="أشخاص طلبوا من خارج المناطق وتركوا أرقامهم."
        actions={
          <div className="flex items-center gap-2">
            <Select value={contacted || "all"} onValueChange={(v) => setContacted(v === "all" ? "" : v)}>
              <SelectTrigger aria-label="الحالة" className="w-40"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="0">لم نتواصل</SelectItem>
                <SelectItem value="1">تم التواصل</SelectItem>
                <SelectItem value="all">الكل</SelectItem>
              </SelectContent>
            </Select>
            <Button asChild variant="outline">
              <a href={opsAdmin.waitlistCsvUrl()} download>
                <Download className="size-4" /> تصدير
              </a>
            </Button>
          </div>
        }
      >
        {waitlist.loading && !waitlist.data ? (
          <LoadingState />
        ) : waitlist.error && !waitlist.data ? (
          <ErrorState error={waitlist.error} onRetry={waitlist.reload} />
        ) : !waitlist.data?.items.length ? (
          <EmptyState title="لا أحد في قائمة الانتظار" />
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>التاريخ</TableHead>
                <TableHead>الدولة / المدينة</TableHead>
                <TableHead>الرقم</TableHead>
                <TableHead>القسم</TableHead>
                <TableHead />
              </TableRow>
            </TableHeader>
            <TableBody>
              {waitlist.data.items.map((l) => (
                <TableRow key={l.id}>
                  <TableCell><DateText value={l.createdAt} /></TableCell>
                  <TableCell>{[l.countryCode, l.city].filter(Boolean).join(" · ")}</TableCell>
                  <TableCell dir="ltr" className="text-start">{l.phone}</TableCell>
                  <TableCell>{l.section ? PILOT_SECTION_AR[l.section as PilotSection] ?? l.section : "—"}</TableCell>
                  <TableCell>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={async () => {
                        await opsAdmin.markContacted(l.id, !l.contactedAt).catch(() => toast.error("فشل التحديث"));
                        waitlist.reload();
                      }}
                    >
                      {l.contactedAt ? "إلغاء «تم التواصل»" : "تم التواصل"}
                    </Button>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </Section>
    </div>
  );
}
