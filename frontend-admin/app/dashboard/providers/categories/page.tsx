"use client";

/**
 * OWNER: agent "PROVIDERS". Admin-managed service categories: elevator work and
 * related trades (scaffolding, civil works, cranes…). Providers offer several,
 * a «اطلب فني» job asks for one, tenders use the same list for "services
 * wanted". Grouped (ELEVATOR / SITE_WORKS / ENGINEERING / LOGISTICS) and
 * enabled per country (no country = everywhere). A used category cannot be
 * deleted: deactivate it (jobs keep their history).
 */

import { useState } from "react";
import { Layers, Pencil, Plus, Trash2 } from "lucide-react";
import { toast } from "react-hot-toast";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { EmptyState, ErrorState, LoadingState, PageHeader, Section, useConfirm } from "@/components/admin";
import { useCountries } from "@/components/market/pickers";
import { apiErrorText } from "@/lib/i18n";
import { flag } from "@/lib/market";
import { GROUP_AR, providersAdmin, type AdminServiceCategory, type CategoryGroup, type CategoryInput } from "@/lib/providers";
import { useAsync } from "@/lib/use-async";
import { ServicesNav } from "../_nav";

const GROUPS = Object.keys(GROUP_AR) as CategoryGroup[];

interface FormState {
  id: string | null;
  slug: string;
  nameAr: string;
  nameEn: string;
  icon: string;
  group: CategoryGroup;
  sortOrder: string;
  isActive: boolean;
  countries: string[];
}

const EMPTY: FormState = { id: null, slug: "", nameAr: "", nameEn: "", icon: "", group: "ELEVATOR", sortOrder: "0", isActive: true, countries: [] };

const toForm = (c: AdminServiceCategory): FormState => ({
  id: c.id,
  slug: c.slug,
  nameAr: c.nameAr,
  nameEn: c.nameEn,
  icon: c.icon ?? "",
  group: c.group,
  sortOrder: String(c.sortOrder),
  isActive: c.isActive,
  countries: c.countries ?? [],
});

export default function ServiceCategoriesPage() {
  const list = useAsync(() => providersAdmin.categories(), []);
  const countries = useCountries();
  const { confirm, confirmDialog } = useConfirm();
  const [form, setForm] = useState<FormState | null>(null);
  const [saving, setSaving] = useState(false);

  const save = async () => {
    if (!form) return;
    const slug = form.slug.trim().toLowerCase();
    if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) return toast.error("المعرّف: حروف إنجليزية صغيرة وأرقام وشرطات فقط، مثل motor-rewinding");
    if (form.nameAr.trim().length < 2 || form.nameEn.trim().length < 2) return toast.error("الاسم بالعربية والإنجليزية مطلوب");
    const body: CategoryInput = {
      slug,
      nameAr: form.nameAr.trim(),
      nameEn: form.nameEn.trim(),
      icon: form.icon.trim() || undefined,
      group: form.group,
      sortOrder: Math.max(0, parseInt(form.sortOrder, 10) || 0),
      isActive: form.isActive,
      countries: form.countries,
    };
    setSaving(true);
    try {
      if (form.id) await providersAdmin.updateCategory(form.id, body);
      else await providersAdmin.createCategory(body);
      toast.success("تم الحفظ");
      setForm(null);
      list.reload();
    } catch (e) {
      toast.error(apiErrorText(e));
    } finally {
      setSaving(false);
    }
  };

  const toggleActive = async (c: AdminServiceCategory) => {
    try {
      await providersAdmin.updateCategory(c.id, { isActive: !c.isActive });
      list.reload();
    } catch (e) {
      toast.error(apiErrorText(e));
    }
  };

  const remove = async (c: AdminServiceCategory) => {
    const { confirmed } = await confirm({
      title: `حذف «${c.nameAr}»`,
      description: "يُحذف القسم من ملفات مقدّمي الخدمة. لا يمكن حذف قسم عليه طلبات: أوقفه بدلًا من ذلك.",
      tone: "destructive",
      confirmLabel: "حذف",
    });
    if (!confirmed) return;
    try {
      await providersAdmin.deleteCategory(c.id);
      toast.success("تم الحذف");
      list.reload();
    } catch (e) {
      toast.error(apiErrorText(e));
    }
  };

  const toggleCountry = (code: string) =>
    form && setForm({ ...form, countries: form.countries.includes(code) ? form.countries.filter((c) => c !== code) : [...form.countries, code] });

  const grouped = GROUPS.map((g) => ({ group: g, items: (list.data ?? []).filter((c) => c.group === g) })).filter((x) => x.items.length);

  return (
    <div className="space-y-5">
      <PageHeader
        title="أقسام الخدمات"
        description="الخدمات التي يقدّمها الفنيون والشركات ويطلبها العملاء، وتُستخدم أيضًا في «الخدمات المطلوبة» بالمناقصات. فعّل كل قسم في كل الدول أو في دول محددة."
        actions={<Button onClick={() => setForm({ ...EMPTY, sortOrder: String(list.data?.length ?? 0) })}><Plus className="size-4" /> قسم جديد</Button>}
      />
      <ServicesNav />

      {form && (
        <Section title={form.id ? `تعديل «${form.nameAr}»` : "قسم جديد"}>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1">
              <Label htmlFor="nameAr">الاسم بالعربية</Label>
              <Input id="nameAr" value={form.nameAr} onChange={(e) => setForm({ ...form, nameAr: e.target.value })} maxLength={100} />
            </div>
            <div className="space-y-1">
              <Label htmlFor="nameEn">الاسم بالإنجليزية</Label>
              <Input id="nameEn" dir="ltr" value={form.nameEn} onChange={(e) => setForm({ ...form, nameEn: e.target.value })} maxLength={100} />
            </div>
            <div className="space-y-1">
              <Label htmlFor="slug">المعرّف (slug)</Label>
              <Input id="slug" dir="ltr" value={form.slug} onChange={(e) => setForm({ ...form, slug: e.target.value })} maxLength={60} placeholder="motor-rewinding" />
              {form.id && <p className="text-xs text-muted-foreground">تستخدمه المناقصات والروابط: غيّره بحذر.</p>}
            </div>
            <div className="space-y-1">
              <Label htmlFor="group">المجموعة</Label>
              <Select value={form.group} onValueChange={(v) => setForm({ ...form, group: v as CategoryGroup })}>
                <SelectTrigger id="group" className="w-full"><SelectValue /></SelectTrigger>
                <SelectContent>
                  {GROUPS.map((g) => <SelectItem key={g} value={g}>{GROUP_AR[g]}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1">
              <Label htmlFor="icon">الأيقونة (اختياري)</Label>
              <Input id="icon" dir="ltr" value={form.icon} onChange={(e) => setForm({ ...form, icon: e.target.value })} maxLength={50} placeholder="construct-outline" />
            </div>
            <div className="space-y-1">
              <Label htmlFor="sort">الترتيب</Label>
              <Input id="sort" dir="ltr" inputMode="numeric" value={form.sortOrder} onChange={(e) => setForm({ ...form, sortOrder: e.target.value.replace(/\D/g, "") })} />
            </div>
            <div className="flex items-center gap-2 sm:col-span-2">
              <Switch id="active" checked={form.isActive} onCheckedChange={(v) => setForm({ ...form, isActive: v })} />
              <Label htmlFor="active">مفعّل (يظهر للعملاء ومقدّمي الخدمة)</Label>
            </div>
            <div className="space-y-2 sm:col-span-2">
              <Label>الدول</Label>
              <p className="text-xs text-muted-foreground">بدون اختيار = متاح في كل الدول.</p>
              <div className="flex flex-wrap gap-2">
                {countries.map((c) => (
                  <button
                    key={c.code}
                    type="button"
                    aria-pressed={form.countries.includes(c.code)}
                    onClick={() => toggleCountry(c.code)}
                    className={`rounded-full border px-3 py-1 text-sm ${form.countries.includes(c.code) ? "border-primary bg-primary text-primary-foreground" : "hover:bg-muted"}`}
                  >
                    {flag(c.code)} {c.nameAr}
                  </button>
                ))}
              </div>
            </div>
            <div className="flex gap-2 sm:col-span-2">
              <Button onClick={save} disabled={saving}>حفظ</Button>
              <Button variant="outline" onClick={() => setForm(null)} disabled={saving}>إلغاء</Button>
            </div>
          </div>
        </Section>
      )}

      {list.error ? (
        <ErrorState error={list.error} onRetry={list.reload} />
      ) : !list.data ? (
        <LoadingState variant="table" />
      ) : !list.data.length ? (
        <EmptyState icon={<Layers className="size-6" />} title="لا توجد أقسام" />
      ) : (
        grouped.map(({ group, items }) => (
          <Section key={group} title={GROUP_AR[group]}>
            <ul className="divide-y">
              {items.map((c) => (
                <li key={c.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                  <div className="space-y-1">
                    <p className="font-semibold">
                      {c.nameAr} <span className="text-sm font-normal text-muted-foreground" dir="ltr">· {c.nameEn} · {c.slug}</span>
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {c.countries?.length ? c.countries.map((x) => `${flag(x)} ${x}`).join("  ") : "كل الدول"} · مقدّمو خدمة {c.providersCount} · طلبات {c.jobsCount}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    {!c.isActive && <Badge variant="secondary">موقوف</Badge>}
                    <Switch checked={c.isActive} onCheckedChange={() => toggleActive(c)} aria-label={`تفعيل ${c.nameAr}`} />
                    <Button size="sm" variant="outline" onClick={() => setForm(toForm(c))}><Pencil className="size-4" /> تعديل</Button>
                    <Button size="sm" variant="ghost" onClick={() => remove(c)} disabled={c.jobsCount > 0} title={c.jobsCount > 0 ? "عليه طلبات: أوقفه بدلًا من الحذف" : undefined}>
                      <Trash2 className="size-4" />
                    </Button>
                  </div>
                </li>
              ))}
            </ul>
          </Section>
        ))
      )}
      {confirmDialog}
    </div>
  );
}
