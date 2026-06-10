"use client";

import { useEffect, useState } from "react";
import { toast } from "react-hot-toast";
import { Plus, Pencil, Trash2, Loader2, Boxes } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Modal } from "@/components/ui/modal";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { useI18n } from "@/lib/i18n";
import { apiClient } from "@/lib/api/client";
import { RoleGate } from "@/components/RoleGate";

type CatalogKind = "MATERIAL" | "FLOOR" | "DOOR";

interface CatalogItem {
  id: string;
  name: string;
  nameAr?: string | null;
  swatchImage?: string | null;
  priceModifier: number;
  pricePerSqM?: number;
  isActive: boolean;
  sortOrder?: number;
  kind?: "WALL" | "CEILING";
  isMarble?: boolean;
}

function swatchColor(name: string): string {
  let h = 0;
  for (let i = 0; i < name.length; i++) h = (h * 31 + name.charCodeAt(i)) % 360;
  return `hsl(${h}, 20%, 60%)`;
}

export default function CabinCatalogPage() {
  return (
    <RoleGate allow={["CABIN_MANUFACTURER"]}>
      <CabinCatalogInner />
    </RoleGate>
  );
}

function CabinCatalogInner() {
  const { locale } = useI18n();
  const L = (ar: string, en: string) => (locale === "ar" ? ar : en);

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-2">
        <Boxes className="h-6 w-6 text-primary" />
        <h1 className="text-2xl font-bold">{L("كتالوج الكابينة", "Cabin Catalog")}</h1>
      </div>
      <p className="text-sm text-muted-foreground">
        {L(
          "أدر خاماتك وأنماط الأبواب ورخام الأرضية وأسعارك. يستخدمها العملاء أثناء تصميم الكابينة.",
          "Manage your materials, door styles, floor marble and pricing. Clients use these while designing.",
        )}
      </p>

      <Tabs defaultValue="materials">
        <TabsList>
          <TabsTrigger value="materials">{L("الخامات", "Materials")}</TabsTrigger>
          <TabsTrigger value="floors">{L("الأرضية / الرخامة", "Floor / Marble")}</TabsTrigger>
          <TabsTrigger value="doors">{L("الأبواب", "Doors")}</TabsTrigger>
          <TabsTrigger value="pricing">{L("التسعير", "Pricing")}</TabsTrigger>
        </TabsList>
        <TabsContent value="materials">
          <CatalogSection kind="MATERIAL" />
        </TabsContent>
        <TabsContent value="floors">
          <CatalogSection kind="FLOOR" />
        </TabsContent>
        <TabsContent value="doors">
          <CatalogSection kind="DOOR" />
        </TabsContent>
        <TabsContent value="pricing">
          <PricingSection />
        </TabsContent>
      </Tabs>
    </div>
  );
}

function CatalogSection({ kind }: { kind: CatalogKind }) {
  const { locale } = useI18n();
  const L = (ar: string, en: string) => (locale === "ar" ? ar : en);
  const [items, setItems] = useState<CatalogItem[] | null>(null);
  const [editing, setEditing] = useState<CatalogItem | "new" | null>(null);

  const load = () => {
    const fn =
      kind === "MATERIAL"
        ? apiClient.getCabinMaterials()
        : kind === "FLOOR"
        ? apiClient.getCabinFloors()
        : apiClient.getCabinDoorStyles();
    fn.then(setItems).catch(() => toast.error(L("فشل التحميل", "Failed to load")));
  };

  useEffect(load, [kind]); // eslint-disable-line react-hooks/exhaustive-deps

  const del = async (id: string) => {
    if (!confirm(L("حذف هذا العنصر؟", "Delete this item?"))) return;
    try {
      if (kind === "MATERIAL") await apiClient.deleteCabinMaterial(id);
      else if (kind === "FLOOR") await apiClient.deleteCabinFloor(id);
      else await apiClient.deleteCabinDoorStyle(id);
      toast.success(L("تم الحذف", "Deleted"));
      load();
    } catch {
      toast.error(L("فشل الحذف", "Delete failed"));
    }
  };

  return (
    <div className="mt-4 space-y-4">
      <div className="flex justify-end">
        <Button size="sm" onClick={() => setEditing("new")}>
          <Plus className="h-4 w-4" />
          {L("إضافة", "Add")}
        </Button>
      </div>

      {!items && <p className="text-sm text-muted-foreground">{L("جارٍ التحميل…", "Loading…")}</p>}
      {items && items.length === 0 && (
        <Card className="p-8 text-center text-sm text-muted-foreground">
          {L("لا توجد عناصر بعد.", "No items yet.")}
        </Card>
      )}

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {items?.map((item) => (
          <Card key={item.id} className="flex items-center gap-3 p-3">
            <span
              className="h-10 w-10 shrink-0 rounded-md border bg-cover bg-center"
              style={
                item.swatchImage
                  ? { backgroundImage: `url(${item.swatchImage})` }
                  : { backgroundColor: swatchColor(item.name) }
              }
            />
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-medium">
                {locale === "ar" && item.nameAr ? item.nameAr : item.name}
              </p>
              <div className="flex flex-wrap items-center gap-1 text-xs text-muted-foreground">
                {item.kind && <Badge variant="secondary">{item.kind}</Badge>}
                {item.isMarble && <Badge variant="secondary">{L("رخام", "Marble")}</Badge>}
                {!item.isActive && <Badge variant="outline">{L("غير نشط", "Inactive")}</Badge>}
                <span dir="ltr">+{item.priceModifier}</span>
                {item.pricePerSqM ? <span dir="ltr">· {item.pricePerSqM}/m²</span> : null}
              </div>
            </div>
            <button onClick={() => setEditing(item)} className="rounded p-1.5 hover:bg-muted" aria-label="edit">
              <Pencil className="h-4 w-4" />
            </button>
            <button onClick={() => del(item.id)} className="rounded p-1.5 text-destructive hover:bg-destructive/10" aria-label="delete">
              <Trash2 className="h-4 w-4" />
            </button>
          </Card>
        ))}
      </div>

      {editing && (
        <CatalogForm
          kind={kind}
          item={editing === "new" ? null : editing}
          onClose={() => setEditing(null)}
          onSaved={() => {
            setEditing(null);
            load();
          }}
        />
      )}
    </div>
  );
}

function CatalogForm({
  kind,
  item,
  onClose,
  onSaved,
}: {
  kind: CatalogKind;
  item: CatalogItem | null;
  onClose: () => void;
  onSaved: () => void;
}) {
  const { locale } = useI18n();
  const L = (ar: string, en: string) => (locale === "ar" ? ar : en);
  const [form, setForm] = useState<CatalogItem>(
    item ?? {
      id: "",
      name: "",
      nameAr: "",
      priceModifier: 0,
      pricePerSqM: 0,
      isActive: true,
      sortOrder: 0,
      kind: kind === "MATERIAL" ? "WALL" : undefined,
      isMarble: kind === "FLOOR" ? true : undefined,
    },
  );
  const [saving, setSaving] = useState(false);

  const set = (patch: Partial<CatalogItem>) => setForm((f) => ({ ...f, ...patch }));

  const submit = async () => {
    if (!form.name.trim()) {
      toast.error(L("الاسم مطلوب", "Name is required"));
      return;
    }
    setSaving(true);
    const payload: any = {
      name: form.name,
      nameAr: form.nameAr || undefined,
      swatchImage: form.swatchImage || undefined,
      priceModifier: Number(form.priceModifier) || 0,
      isActive: form.isActive,
      sortOrder: Number(form.sortOrder) || 0,
    };
    if (kind === "MATERIAL") {
      payload.kind = form.kind ?? "WALL";
      payload.pricePerSqM = Number(form.pricePerSqM) || 0;
    } else if (kind === "FLOOR") {
      payload.isMarble = !!form.isMarble;
      payload.pricePerSqM = Number(form.pricePerSqM) || 0;
    }
    try {
      if (item) {
        if (kind === "MATERIAL") await apiClient.updateCabinMaterial(item.id, payload);
        else if (kind === "FLOOR") await apiClient.updateCabinFloor(item.id, payload);
        else await apiClient.updateCabinDoorStyle(item.id, payload);
      } else {
        if (kind === "MATERIAL") await apiClient.createCabinMaterial(payload);
        else if (kind === "FLOOR") await apiClient.createCabinFloor(payload);
        else await apiClient.createCabinDoorStyle(payload);
      }
      toast.success(L("تم الحفظ", "Saved"));
      onSaved();
    } catch {
      toast.error(L("فشل الحفظ", "Save failed"));
      setSaving(false);
    }
  };

  const field = "h-10 w-full rounded-md border bg-background px-3 text-sm";
  const titleText =
    kind === "MATERIAL" ? L("خامة", "Material") : kind === "FLOOR" ? L("أرضية / رخامة", "Floor / Marble") : L("نمط باب", "Door style");

  return (
    <Modal open onClose={onClose} title={item ? L("تعديل", "Edit") + " — " + titleText : L("إضافة", "Add") + " — " + titleText}>
      <div className="space-y-3">
        <div className="grid grid-cols-2 gap-3">
          <label className="text-sm">
            <span className="mb-1 block text-xs text-muted-foreground">{L("الاسم (إنجليزي)", "Name (EN)")}</span>
            <input className={field} value={form.name} onChange={(e) => set({ name: e.target.value })} />
          </label>
          <label className="text-sm">
            <span className="mb-1 block text-xs text-muted-foreground">{L("الاسم (عربي)", "Name (AR)")}</span>
            <input className={field} value={form.nameAr ?? ""} onChange={(e) => set({ nameAr: e.target.value })} dir="rtl" />
          </label>
        </div>

        {kind === "MATERIAL" && (
          <label className="text-sm">
            <span className="mb-1 block text-xs text-muted-foreground">{L("النوع", "Type")}</span>
            <select className={field} value={form.kind} onChange={(e) => set({ kind: e.target.value as any })}>
              <option value="WALL">{L("جدار", "Wall")}</option>
              <option value="CEILING">{L("سقف", "Ceiling")}</option>
            </select>
          </label>
        )}

        {kind === "FLOOR" && (
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={!!form.isMarble} onChange={(e) => set({ isMarble: e.target.checked })} />
            {L("رخام (الرخامة)", "Marble (الرخامة)")}
          </label>
        )}

        <div className="grid grid-cols-2 gap-3">
          <label className="text-sm">
            <span className="mb-1 block text-xs text-muted-foreground">{L("سعر إضافي ثابت", "Flat add-on")}</span>
            <input type="number" className={field} value={form.priceModifier} onChange={(e) => set({ priceModifier: Number(e.target.value) })} dir="ltr" />
          </label>
          {kind !== "DOOR" && (
            <label className="text-sm">
              <span className="mb-1 block text-xs text-muted-foreground">{L("سعر/م²", "Price /m²")}</span>
              <input type="number" className={field} value={form.pricePerSqM ?? 0} onChange={(e) => set({ pricePerSqM: Number(e.target.value) })} dir="ltr" />
            </label>
          )}
        </div>

        <label className="text-sm">
          <span className="mb-1 block text-xs text-muted-foreground">{L("رابط صورة العينة (اختياري)", "Swatch image URL (optional)")}</span>
          <input className={field} value={form.swatchImage ?? ""} onChange={(e) => set({ swatchImage: e.target.value })} dir="ltr" />
        </label>

        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={form.isActive} onChange={(e) => set({ isActive: e.target.checked })} />
          {L("نشط", "Active")}
        </label>

        <div className="flex justify-end gap-2 pt-2">
          <Button variant="outline" onClick={onClose}>
            {L("إلغاء", "Cancel")}
          </Button>
          <Button onClick={submit} disabled={saving}>
            {saving && <Loader2 className="h-4 w-4 animate-spin" />}
            {L("حفظ", "Save")}
          </Button>
        </div>
      </div>
    </Modal>
  );
}

function PricingSection() {
  const { locale } = useI18n();
  const L = (ar: string, en: string) => (locale === "ar" ? ar : en);
  const [form, setForm] = useState<any | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    apiClient
      .getCabinPricing()
      .then((p) =>
        setForm(
          p ?? {
            basePrice: 0,
            pricePerCubicMeter: 0,
            pricePerExtraDoor: 0,
            minWidthMm: 800,
            maxWidthMm: 2500,
            minDepthMm: 800,
            maxDepthMm: 3000,
            minHeightMm: 2000,
            maxHeightMm: 3000,
            leadTimeDays: 14,
            isActive: true,
          },
        ),
      )
      .catch(() => toast.error(L("فشل التحميل", "Failed to load")));
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  if (!form) return <p className="mt-4 text-sm text-muted-foreground">{L("جارٍ التحميل…", "Loading…")}</p>;

  const set = (k: string, v: number) => setForm((f: any) => ({ ...f, [k]: v }));
  const field = "h-10 w-full rounded-md border bg-background px-3 text-sm";

  const save = async () => {
    setSaving(true);
    try {
      const { id, manufacturerId, createdAt, updatedAt, currency, ...rest } = form;
      await apiClient.upsertCabinPricing(rest);
      toast.success(L("تم حفظ التسعير", "Pricing saved"));
    } catch {
      toast.error(L("فشل الحفظ", "Save failed"));
    } finally {
      setSaving(false);
    }
  };

  const num = (label: string, key: string) => (
    <label className="text-sm">
      <span className="mb-1 block text-xs text-muted-foreground">{label}</span>
      <input type="number" className={field} value={form[key]} onChange={(e) => set(key, Number(e.target.value))} dir="ltr" />
    </label>
  );

  return (
    <Card className="mt-4 space-y-4 p-5">
      <div className="grid grid-cols-2 gap-3 md:grid-cols-3">
        {num(L("السعر الأساسي", "Base price"), "basePrice")}
        {num(L("سعر/م³", "Price /m³"), "pricePerCubicMeter")}
        {num(L("سعر باب إضافي", "Extra door price"), "pricePerExtraDoor")}
        {num(L("أقل عرض", "Min width"), "minWidthMm")}
        {num(L("أقصى عرض", "Max width"), "maxWidthMm")}
        {num(L("أقل عمق", "Min depth"), "minDepthMm")}
        {num(L("أقصى عمق", "Max depth"), "maxDepthMm")}
        {num(L("أقل ارتفاع", "Min height"), "minHeightMm")}
        {num(L("أقصى ارتفاع", "Max height"), "maxHeightMm")}
        {num(L("مدة التنفيذ (يوم)", "Lead time (days)"), "leadTimeDays")}
      </div>
      <div className="flex justify-end">
        <Button onClick={save} disabled={saving}>
          {saving && <Loader2 className="h-4 w-4 animate-spin" />}
          {L("حفظ التسعير", "Save pricing")}
        </Button>
      </div>
    </Card>
  );
}
