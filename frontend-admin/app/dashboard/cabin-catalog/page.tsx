"use client";

import { useEffect, useState } from "react";
import { toast } from "react-hot-toast";
import {
  Boxes,
  Plus,
  Pencil,
  Trash2,
  Loader2,
  EyeOff,
  AlertTriangle,
  ExternalLink,
  Link2,
  Upload,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { apiClient } from "@/lib/api/client";

/**
 * The standard cabin catalog.
 *
 * Everything here is defined once by the platform and priced by every factory,
 * which is what makes their quotes comparable and lets the system pick one
 * automatically. Adding a whole new kind of choice — handrails, lighting,
 * ventilation — is a group added here, not a code change.
 */

type PricingBasis =
  | "FLAT"
  | "PER_SQM_WALL"
  | "PER_SQM_CEILING"
  | "PER_SQM_FLOOR"
  | "PER_DOOR"
  | "PER_CBM";

const BASIS_LABEL: Record<PricingBasis, string> = {
  FLAT: "مبلغ ثابت — يُحسب مرة واحدة",
  PER_SQM_WALL: "لكل م² من مساحة الجدران",
  PER_SQM_CEILING: "لكل م² من السقف",
  PER_SQM_FLOOR: "لكل م² من الأرضية",
  PER_DOOR: "لكل باب",
  PER_CBM: "لكل م³ من حجم الكابينة",
};

const BASIS_SHORT: Record<PricingBasis, string> = {
  FLAT: "مبلغ ثابت",
  PER_SQM_WALL: "لكل م² من الجدران",
  PER_SQM_CEILING: "لكل م² من السقف",
  PER_SQM_FLOOR: "لكل م² من الأرضية",
  PER_DOOR: "لكل باب",
  PER_CBM: "لكل م³",
};

/** Which part of the 3D cabin an option group's picks render onto in the studio. */
type CabinRenderSlot =
  | "WALL"
  | "CEILING"
  | "FLOOR"
  | "DOOR"
  | "COP"
  | "HANDRAIL"
  | "MIRROR"
  | "LIGHTING"
  | "NONE";

const RENDER_SLOTS: Array<{ code: CabinRenderSlot; ar: string; en: string }> = [
  { code: "WALL", ar: "جدار", en: "Wall" },
  { code: "CEILING", ar: "سقف", en: "Ceiling" },
  { code: "FLOOR", ar: "أرضية", en: "Floor" },
  { code: "DOOR", ar: "باب", en: "Door" },
  { code: "COP", ar: "لوحة التحكم", en: "Control panel (COP)" },
  { code: "HANDRAIL", ar: "درابزين", en: "Handrail" },
  { code: "MIRROR", ar: "مرآة", en: "Mirror" },
  { code: "LIGHTING", ar: "إضاءة", en: "Lighting" },
  { code: "NONE", ar: "بدون عرض ثلاثي الأبعاد", en: "None" },
];

/** The four elevator types a reference design can target (studio + engineering limits). */
type ElevatorTypeCode = "PASSENGER" | "BED" | "FREIGHT" | "HOME";
const ELEVATOR_TYPES: Array<{ code: ElevatorTypeCode; ar: string; en: string }> = [
  { code: "PASSENGER", ar: "مصعد ركاب", en: "Passenger" },
  { code: "BED", ar: "مصعد مستشفى / أسرّة", en: "Bed / hospital" },
  { code: "FREIGHT", ar: "مصعد بضائع", en: "Freight" },
  { code: "HOME", ar: "مصعد منزلي", en: "Home" },
];
const ELEVATOR_TYPE_AR: Record<string, string> = Object.fromEntries(
  ELEVATOR_TYPES.map((t) => [t.code, t.ar]),
);

/** Reference-design style grouping (backend/src/cabin/cabin-styles.ts). */
type CabinStyleCode =
  | "MODERN"
  | "CLASSIC"
  | "LUXURY"
  | "MINIMAL"
  | "NATURE"
  | "HEALTHCARE"
  | "INDUSTRIAL";
const CABIN_STYLES: Array<{ code: CabinStyleCode; ar: string; en: string }> = [
  { code: "MODERN", ar: "عصري", en: "Modern" },
  { code: "CLASSIC", ar: "كلاسيكي", en: "Classic" },
  { code: "LUXURY", ar: "فاخر", en: "Luxury" },
  { code: "MINIMAL", ar: "بسيط", en: "Minimal" },
  { code: "NATURE", ar: "طبيعي", en: "Nature" },
  { code: "HEALTHCARE", ar: "رعاية صحية", en: "Healthcare" },
  { code: "INDUSTRIAL", ar: "صناعي", en: "Industrial" },
];
const CABIN_STYLE_AR: Record<string, string> = Object.fromEntries(
  CABIN_STYLES.map((s) => [s.code, s.ar]),
);

/** Option appearance finish, stored in `option.specs.finish`. */
type CabinFinish =
  | "METAL"
  | "WOOD"
  | "STONE"
  | "PAINT"
  | "GLASS"
  | "MIRROR"
  | "LAMINATE"
  | "FABRIC";
const FINISHES: Array<{ code: CabinFinish; ar: string; en: string }> = [
  { code: "METAL", ar: "معدن", en: "Metal" },
  { code: "WOOD", ar: "خشب", en: "Wood" },
  { code: "STONE", ar: "حجر", en: "Stone" },
  { code: "PAINT", ar: "دهان", en: "Paint" },
  { code: "GLASS", ar: "زجاج", en: "Glass" },
  { code: "MIRROR", ar: "مرآة", en: "Mirror" },
  { code: "LAMINATE", ar: "لامينيت", en: "Laminate" },
  { code: "FABRIC", ar: "قماش", en: "Fabric" },
];

interface CabinOption {
  id: string;
  groupId: string;
  code: string;
  name: string;
  nameAr?: string | null;
  image?: string | null;
  specs?: Record<string, unknown> | null;
  sortOrder: number;
  isActive: boolean;
  /** Factories that offer this option at a price (admin list only). */
  _count?: { manufacturerPrices: number };
}

interface OptionGroup {
  id: string;
  code: string;
  name: string;
  nameAr?: string | null;
  pricingBasis: PricingBasis;
  selectionMode: "SINGLE" | "MULTI";
  isRequired: boolean;
  renderSlot?: CabinRenderSlot;
  sortOrder: number;
  isActive: boolean;
  options: CabinOption[];
}

export default function CabinCatalogPage() {
  return (
    <div className="space-y-6">
      <header className="space-y-2">
        <div className="flex items-center gap-2">
          <Boxes className="h-6 w-6 text-primary" />
          <h1 className="text-2xl font-bold">كتالوج الكبائن</h1>
        </div>
        <p className="max-w-3xl text-sm text-muted-foreground">
          خيارات تصميم العملاء وتسعير المصانع. يساعد الكتالوج الموحد في مقارنة عروض المصانع وترتيبها وإسناد الطلب تلقائيًا.
        </p>
      </header>

      <Tabs defaultValue="groups">
        <TabsList>
          <TabsTrigger value="groups">الخيارات</TabsTrigger>
          <TabsTrigger value="models">النماذج القياسية</TabsTrigger>
        </TabsList>
        <TabsContent value="groups">
          <OptionGroups />
        </TabsContent>
        <TabsContent value="models">
          <StandardModels />
        </TabsContent>
      </Tabs>
    </div>
  );
}

// ───────────────────────── option groups ─────────────────────────

function OptionGroups() {
  const [groups, setGroups] = useState<OptionGroup[] | null>(null);
  const [editingGroup, setEditingGroup] = useState<OptionGroup | "new" | null>(null);
  const [editingOption, setEditingOption] = useState<
    { group: OptionGroup; option: CabinOption | null } | null
  >(null);

  const load = () => {
    apiClient
      .getCabinOptionGroups()
      .then(setGroups)
      .catch(() => toast.error("تعذر تحميل الكتالوج"));
  };

  useEffect(load, []);

  const removeOption = async (option: CabinOption) => {
    if (!confirm(`حذف «${option.name}»؟`)) return;
    try {
      await apiClient.deleteCabinOption(option.id);
      toast.success("تم حذف الخيار");
      load();
    } catch (e: any) {
      // The API refuses when a model or saved design still uses it, and explains
      // that deactivating is the safe alternative. Show that, not a generic error.
      toast.error(e?.response?.data?.message ?? "تعذر حذف هذا الخيار");
    }
  };

  const removeGroup = async (group: OptionGroup) => {
    if (!confirm(`حذف «${group.name}»؟`)) return;
    try {
      await apiClient.deleteCabinOptionGroup(group.id);
      toast.success("تم حذف المجموعة");
      load();
    } catch (e: any) {
      toast.error(e?.response?.data?.message ?? "تعذر حذف هذه المجموعة");
    }
  };

  if (!groups) return <p className="mt-4 text-sm text-muted-foreground">جارٍ التحميل…</p>;

  return (
    <div className="mt-4 space-y-4">
      <div className="flex justify-end">
        <Button size="sm" onClick={() => setEditingGroup("new")}>
          <Plus className="h-4 w-4" />
          إضافة مجموعة
        </Button>
      </div>

      {groups.length === 0 && (
        <Card className="p-10 text-center">
          <p className="text-sm font-medium">لا توجد مجموعات خيارات بعد</p>
          <p className="mt-1 text-sm text-muted-foreground">
            المجموعة هي نوع من خيارات التصميم، مثل خامة الجدران أو تصميم السقف أو الدرابزين. أضف مجموعة ثم خيارات يختار منها العملاء.
          </p>
          <Button className="mt-4" size="sm" onClick={() => setEditingGroup("new")}>
            <Plus className="h-4 w-4" />
            إضافة أول مجموعة
          </Button>
        </Card>
      )}

      {groups.map((group) => (
        <Card key={group.id} className="overflow-hidden p-0">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b bg-muted/30 p-4">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="font-semibold">{group.name}</h3>
                {group.nameAr && (
                  <span className="text-sm text-muted-foreground" dir="rtl">
                    {group.nameAr}
                  </span>
                )}
                {group.isRequired && <Badge variant="secondary">مطلوب</Badge>}
                {group.selectionMode === "MULTI" && <Badge variant="outline">اختيار متعدد</Badge>}
                {!group.isActive && (
                  <Badge variant="outline">
                    <EyeOff className="h-3 w-3" /> مخفي
                  </Badge>
                )}
              </div>
              <p className="mt-0.5 text-xs text-muted-foreground">
                له سعر {BASIS_LABEL[group.pricingBasis].toLowerCase()} ·{" "}
                <code className="font-mono">{group.code}</code>
                {group.renderSlot && group.renderSlot !== "NONE" && (
                  <>
                    {" "}
                    · يُعرض على{" "}
                    {RENDER_SLOTS.find((s) => s.code === group.renderSlot)?.ar ?? group.renderSlot}
                  </>
                )}
              </p>
            </div>

            <div className="flex items-center gap-2">
              <Button size="sm" variant="outline" onClick={() => setEditingOption({ group, option: null })}>
                <Plus className="h-4 w-4" />
                إضافة خيار
              </Button>
              <button
                onClick={() => setEditingGroup(group)}
                className="rounded p-1.5 hover:bg-muted"
                aria-label={`تعديل ${group.name}`}
              >
                <Pencil className="h-4 w-4" />
              </button>
              <button
                onClick={() => removeGroup(group)}
                className="rounded p-1.5 text-destructive hover:bg-destructive/10"
                aria-label={`حذف ${group.name}`}
              >
                <Trash2 className="h-4 w-4" />
              </button>
            </div>
          </div>

          {group.options.length === 0 ? (
            <p className="p-6 text-center text-sm text-muted-foreground">
              لا توجد خيارات بعد. لا يمكن للعملاء إكمال التصميم إذا كانت المجموعة المطلوبة فارغة.
            </p>
          ) : (
            <div className="grid gap-2 p-3 sm:grid-cols-2 lg:grid-cols-3">
              {group.options.map((option) => (
                <div
                  key={option.id}
                  className="flex items-center gap-3 rounded-lg border p-2.5"
                >
                  <span
                    className="h-9 w-9 shrink-0 rounded border bg-cover bg-center"
                    style={
                      option.image
                        ? { backgroundImage: `url(${option.image})` }
                        : {
                            backgroundColor:
                              typeof option.specs?.colorHex === "string"
                                ? (option.specs.colorHex as string)
                                : swatchColor(option.name),
                          }
                    }
                    aria-hidden
                  />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium">{option.name}</p>
                    <p className="truncate text-xs text-muted-foreground">
                      {option.nameAr || <code className="font-mono">{option.code}</code>}
                    </p>
                  </div>
                  {!option.isActive && <Badge variant="outline">مخفي</Badge>}
                  {option._count && option._count.manufacturerPrices === 0 && (
                    <Badge variant="destructive" title="لا يوجد مصنع يسعّر هذا الخيار — العميل الذي يختاره لن يتمكن من الحصول على سعر">
                      غير مسعّر
                    </Badge>
                  )}
                  <button
                    onClick={() => setEditingOption({ group, option })}
                    className="rounded p-1.5 hover:bg-muted"
                    aria-label={`تعديل ${option.name}`}
                  >
                    <Pencil className="h-3.5 w-3.5" />
                  </button>
                  <button
                    onClick={() => removeOption(option)}
                    className="rounded p-1.5 text-destructive hover:bg-destructive/10"
                    aria-label={`حذف ${option.name}`}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </Card>
      ))}

      {editingGroup && (
        <GroupForm
          group={editingGroup === "new" ? null : editingGroup}
          onClose={() => setEditingGroup(null)}
          onSaved={() => {
            setEditingGroup(null);
            load();
          }}
        />
      )}

      {editingOption && (
        <OptionForm
          group={editingOption.group}
          option={editingOption.option}
          onClose={() => setEditingOption(null)}
          onSaved={() => {
            setEditingOption(null);
            load();
          }}
        />
      )}
    </div>
  );
}

/** Thin wrapper over the Radix dialog so the three forms below stay readable. */
function FormDialog({
  title,
  onClose,
  children,
}: {
  title: string;
  onClose: () => void;
  children: React.ReactNode;
}) {
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-h-[85vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
        </DialogHeader>
        {children}
      </DialogContent>
    </Dialog>
  );
}

function swatchColor(name: string): string {
  let h = 0;
  for (let i = 0; i < name.length; i++) h = (h * 31 + name.charCodeAt(i)) % 360;
  return `hsl(${h}, 20%, 60%)`;
}

const field = "h-10 w-full rounded-md border bg-background px-3 text-sm";

function GroupForm({
  group,
  onClose,
  onSaved,
}: {
  group: OptionGroup | null;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [form, setForm] = useState<any>(
    group ?? {
      code: "",
      name: "",
      nameAr: "",
      pricingBasis: "FLAT",
      selectionMode: "SINGLE",
      isRequired: false,
      renderSlot: "NONE",
      sortOrder: 0,
      isActive: true,
    },
  );
  const [saving, setSaving] = useState(false);
  const set = (patch: any) => setForm((f: any) => ({ ...f, ...patch }));

  const basisChanged = !!group && form.pricingBasis !== group.pricingBasis;

  const submit = async () => {
    if (!form.name.trim() || !form.code.trim()) {
      toast.error("الاسم والرمز مطلوبان");
      return;
    }
    setSaving(true);
    const payload = {
      code: form.code.trim(),
      name: form.name.trim(),
      nameAr: form.nameAr || undefined,
      pricingBasis: form.pricingBasis,
      selectionMode: form.selectionMode,
      isRequired: !!form.isRequired,
      renderSlot: form.renderSlot || "NONE",
      sortOrder: Number(form.sortOrder) || 0,
      isActive: !!form.isActive,
    };
    try {
      if (group) await apiClient.updateCabinOptionGroup(group.id, payload);
      else await apiClient.createCabinOptionGroup(payload);
      toast.success("تم حفظ المجموعة");
      onSaved();
    } catch (e: any) {
      toast.error(e?.response?.data?.message ?? "تعذر حفظ هذه المجموعة");
      setSaving(false);
    }
  };

  return (
    <FormDialog title={group ? "تعديل المجموعة" : "إضافة مجموعة"} onClose={onClose}>
      <div className="space-y-3">
        <div className="grid grid-cols-2 gap-3">
          <label className="text-sm">
            <span className="mb-1 block text-xs text-muted-foreground">الاسم</span>
            <input className={field} value={form.name} onChange={(e) => set({ name: e.target.value })} />
          </label>
          <label className="text-sm">
            <span className="mb-1 block text-xs text-muted-foreground">الاسم بالعربية</span>
            <input
              className={field}
              value={form.nameAr ?? ""}
              onChange={(e) => set({ nameAr: e.target.value })}
              dir="rtl"
            />
          </label>
        </div>

        <label className="text-sm">
          <span className="mb-1 block text-xs text-muted-foreground">
            الرمز المستخدم في واجهة API — يجب أن يكون فريدًا
          </span>
          <input
            className={`${field} font-mono`}
            value={form.code}
            onChange={(e) => set({ code: e.target.value.toUpperCase().replace(/\s+/g, "_") })}
            placeholder="HANDRAIL"
            dir="ltr"
            disabled={!!group}
          />
        </label>

        <label className="text-sm">
          <span className="mb-1 block text-xs text-muted-foreground">طريقة تسعير المصانع</span>
          <select
            className={field}
            value={form.pricingBasis}
            onChange={(e) => set({ pricingBasis: e.target.value })}
          >
            {Object.entries(BASIS_LABEL).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </label>

        <label className="text-sm">
          <span className="mb-1 block text-xs text-muted-foreground">
            الانتماء في أداة التصميم ثلاثية الأبعاد — Render in studio as
          </span>
          <select
            className={field}
            value={form.renderSlot ?? "NONE"}
            onChange={(e) => set({ renderSlot: e.target.value })}
          >
            {RENDER_SLOTS.map((slot) => (
              <option key={slot.code} value={slot.code}>
                {slot.ar} — {slot.en}
              </option>
            ))}
          </select>
        </label>

        {basisChanged && (
          <p className="flex items-start gap-2 rounded-md border border-amber-300 bg-amber-50 p-3 text-xs text-amber-800 dark:border-amber-800 dark:bg-amber-950/30 dark:text-amber-300">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>
              الأسعار الحالية مسجلة بالوحدة القديمة. لا يمكن الحفظ ما دامت هناك أسعار؛ أنشئ مجموعة جديدة بدلًا من ذلك.
            </span>
          </p>
        )}

        <div className="grid grid-cols-2 gap-3">
          <label className="text-sm">
            <span className="mb-1 block text-xs text-muted-foreground">خيارات العميل</span>
            <select
              className={field}
              value={form.selectionMode}
              onChange={(e) => set({ selectionMode: e.target.value })}
            >
              <option value="SINGLE">خيار واحد</option>
              <option value="MULTI">عدة خيارات</option>
            </select>
          </label>
          <label className="text-sm">
            <span className="mb-1 block text-xs text-muted-foreground">الترتيب في أداة التصميم</span>
            <input
              type="number"
              className={field}
              value={form.sortOrder}
              onChange={(e) => set({ sortOrder: Number(e.target.value) })}
              dir="ltr"
            />
          </label>
        </div>

        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={!!form.isRequired}
            onChange={(e) => set({ isRequired: e.target.checked })}
          />
          يجب اختيار قيمة من هذه المجموعة في كل تصميم
        </label>

        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={!!form.isActive}
            onChange={(e) => set({ isActive: e.target.checked })}
          />
          إظهار للعملاء
        </label>

        <div className="flex justify-end gap-2 pt-2">
          <Button variant="outline" onClick={onClose}>
            إلغاء
          </Button>
          <Button onClick={submit} disabled={saving}>
            {saving && <Loader2 className="h-4 w-4 animate-spin" />}
            حفظ المجموعة
          </Button>
        </div>
      </div>
    </FormDialog>
  );
}


// ───────────────────────── generated materials ─────────────────────────

/** Studio material families (frontend-client lib/cabin/materials-gen), with starter params. */
const MATERIAL_FAMILIES: Array<{ code: string; ar: string; en: string; params: Record<string, unknown> }> = [
  { code: "MARBLE", ar: "رخام", en: "Marble", params: { baseColor: "#f1efeb", veinColor: "#6f7277", veinDensity: 0.5, veinScale: 1, veinSharpness: 0.6 } },
  { code: "GRANITE", ar: "جرانيت / تيرازو", en: "Granite / terrazzo", params: { baseColor: "#8d8a86", speckleColors: ["#2a2a2c", "#e9e6e1"], speckleDensity: 0.5, speckleSize: 0.2, sparkle: 0 } },
  { code: "TRAVERTINE", ar: "ترافرتينو", en: "Travertine", params: { baseColor: "#dccbb0", bandColor: "#c3a986", bandScale: 1, poreDensity: 0.5 } },
  { code: "WOOD", ar: "خشب", en: "Wood", params: { baseColor: "#b98a5e", grainColor: "#6e4a2c", grainFrequency: 1, ringWarp: 0.5, plankWidth: 0 } },
  { code: "BRUSHED_METAL", ar: "ستانلس هيرلاين / مرآة", en: "Hairline / mirror metal", params: { tint: "steel", direction: "v", strength: 0.6, mirror: false } },
  { code: "PATTERN_METAL", ar: "معدن منقوش", en: "Patterned metal", params: { tint: "steel", pattern: "checker" } },
  { code: "SOLID", ar: "لون سادة", en: "Solid", params: { color: "#e4e1da", sheen: "satin", noise: 0.4 } },
  { code: "FABRIC", ar: "قماش", en: "Fabric", params: { color: "#6d6a73", scale: 1 } },
  { code: "LEATHER", ar: "جلد", en: "Leather", params: { color: "#5a3a2a", scale: 1 } },
  { code: "GLASS", ar: "زجاج", en: "Glass", params: { tint: "#cfe3e2", opacity: 0.35, frosted: false } },
];

const MATERIAL_CATEGORIES: Array<{ code: string; ar: string }> = [
  { code: "STONE", ar: "حجر ورخام" },
  { code: "WOOD", ar: "خشب" },
  { code: "METAL", ar: "معدن" },
  { code: "SOLID", ar: "ألوان سادة" },
  { code: "GLASS", ar: "زجاج" },
  { code: "FABRIC", ar: "قماش وجلد" },
  { code: "PATTERN", ar: "منقوش" },
];

const CEILING_PATTERN_IDS = [
  "GRID_SQUARES", "GRID_MIXED", "SLOTS_H", "SLOTS_SPLIT", "FRAMES", "CHEVRONS", "DIAMONDS", "DOTS",
  "DOTS_RADIAL", "RINGS", "ROSETTE_6", "ROSETTE_8", "STAR_8", "ISLAMIC_GRID", "HEXAGONS", "RADIAL_SLOTS",
  "SUNBURST", "CROSSES", "WAVES", "LEAVES", "BRICKS", "NESTED_DIAMONDS", "QUATREFOIL", "SEED_OF_LIFE",
];

/** The storefront's origin, for the studio's material lab preview. */
function clientOrigin(): string {
  const api = process.env.NEXT_PUBLIC_API_URL ?? "";
  try {
    const u = new URL(api);
    if (u.hostname.startsWith("api.")) return `${u.protocol}//${u.hostname.slice(4)}`;
    if (u.hostname === "localhost" || u.hostname === "127.0.0.1") return `${u.protocol}//${u.hostname}:3004`;
    return u.origin;
  } catch {
    return "https://montralift.com";
  }
}

function base64Url(value: unknown): string {
  const bytes = new TextEncoder().encode(JSON.stringify(value));
  let bin = "";
  bytes.forEach((b) => (bin += String.fromCharCode(b)));
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function OptionForm({
  group,
  option,
  onClose,
  onSaved,
}: {
  group: OptionGroup;
  option: CabinOption | null;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [form, setForm] = useState<any>(
    option
      ? {
          ...option,
          colorHex: (option.specs?.colorHex as string | undefined) ?? "",
          finish: (option.specs?.finish as string | undefined) ?? "",
          ...materialFields(option.specs),
        }
      : {
          code: "",
          name: "",
          nameAr: "",
          image: "",
          colorHex: "",
          finish: "",
          ...materialFields(null),
          sortOrder: 0,
          isActive: true,
        },
  );
  const [saving, setSaving] = useState(false);
  const set = (patch: any) => setForm((f: any) => ({ ...f, ...patch }));

  const HEX_RE = /^#[0-9a-f]{6}$/i;

  const submit = async () => {
    if (!form.name.trim()) {
      toast.error("الاسم مطلوب");
      return;
    }
    const colorHex = (form.colorHex || "").trim();
    if (colorHex && !HEX_RE.test(colorHex)) {
      toast.error("صيغة اللون يجب أن تكون مثل ‎#RRGGBB");
      return;
    }
    setSaving(true);
    // specs is a JSON blob the studio also uses for metalness/roughness/texture/pattern —
    // merge our two fields in without dropping anything else already stored there.
    const specs: Record<string, unknown> = { ...(option?.specs ?? {}) };
    if (colorHex) specs.colorHex = colorHex;
    else delete specs.colorHex;
    if (form.finish) specs.finish = form.finish;
    else delete specs.finish;
    const material = materialSpecs(form);
    if (typeof material === "string") {
      toast.error(material);
      setSaving(false);
      return;
    }
    for (const key of MATERIAL_KEYS) delete specs[key];
    Object.assign(specs, material);

    const payload = {
      groupId: group.id,
      code: (form.code || form.name).trim().toUpperCase().replace(/\s+/g, "_"),
      name: form.name.trim(),
      nameAr: form.nameAr || undefined,
      image: form.image || undefined,
      // Sent even when empty: that is how a cleared colour/finish is removed from
      // an existing option's specs, rather than silently left behind.
      specs,
      sortOrder: Number(form.sortOrder) || 0,
      isActive: !!form.isActive,
    };
    try {
      if (option) await apiClient.updateCabinOption(option.id, payload);
      else await apiClient.createCabinOption(payload);
      toast.success("تم حفظ الخيار");
      onSaved();
    } catch (e: any) {
      toast.error(e?.response?.data?.message ?? "تعذر حفظ هذا الخيار");
      setSaving(false);
    }
  };

  return (
    <FormDialog title={`${option ? "تعديل" : "إضافة"} الخيار — ${group.name}`} onClose={onClose}>
      <div className="space-y-3">
        <p className="text-xs text-muted-foreground">
          سيحدد المصنع سعر هذا الخيار {BASIS_SHORT[group.pricingBasis]}.
        </p>

        <div className="grid grid-cols-2 gap-3">
          <label className="text-sm">
            <span className="mb-1 block text-xs text-muted-foreground">الاسم</span>
            <input className={field} value={form.name} onChange={(e) => set({ name: e.target.value })} />
          </label>
          <label className="text-sm">
            <span className="mb-1 block text-xs text-muted-foreground">الاسم بالعربية</span>
            <input
              className={field}
              value={form.nameAr ?? ""}
              onChange={(e) => set({ nameAr: e.target.value })}
              dir="rtl"
            />
          </label>
        </div>

        <label className="text-sm">
          <span className="mb-1 block text-xs text-muted-foreground">رابط عينة اللون أو الصورة</span>
          <input
            className={field}
            value={form.image ?? ""}
            onChange={(e) => set({ image: e.target.value })}
            dir="ltr"
          />
        </label>

        <div className="grid grid-cols-2 gap-3">
          <label className="text-sm">
            <span className="mb-1 block text-xs text-muted-foreground">
              اللون في العرض ثلاثي الأبعاد — colorHex
            </span>
            <div className="flex items-center gap-2">
              <input
                type="color"
                className="h-10 w-12 shrink-0 rounded-md border bg-background p-1"
                value={HEX_RE.test(form.colorHex || "") ? form.colorHex : "#888888"}
                onChange={(e) => set({ colorHex: e.target.value })}
                aria-label="اللون"
              />
              <input
                className={`${field} font-mono`}
                value={form.colorHex ?? ""}
                onChange={(e) => set({ colorHex: e.target.value })}
                placeholder="#RRGGBB"
                dir="ltr"
              />
            </div>
          </label>
          <label className="text-sm">
            <span className="mb-1 block text-xs text-muted-foreground">الخامة — finish</span>
            <select
              className={field}
              value={form.finish ?? ""}
              onChange={(e) => set({ finish: e.target.value })}
            >
              <option value="">بدون تحديد</option>
              {FINISHES.map((f) => (
                <option key={f.code} value={f.code}>
                  {f.ar} — {f.en}
                </option>
              ))}
            </select>
          </label>
        </div>

        <MaterialEditor form={form} set={set} name={form.name} colorHex={form.colorHex} finish={form.finish} />

        <label className="text-sm">
          <span className="mb-1 block text-xs text-muted-foreground">
            الترتيب داخل المجموعة
          </span>
          <input
            type="number"
            className={field}
            value={form.sortOrder}
            onChange={(e) => set({ sortOrder: Number(e.target.value) })}
            dir="ltr"
          />
        </label>

        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={!!form.isActive}
            onChange={(e) => set({ isActive: e.target.checked })}
          />
          إظهار للعملاء
        </label>

        <div className="flex justify-end gap-2 pt-2">
          <Button variant="outline" onClick={onClose}>
            إلغاء
          </Button>
          <Button onClick={submit} disabled={saving}>
            {saving && <Loader2 className="h-4 w-4 animate-spin" />}
            حفظ الخيار
          </Button>
        </div>
      </div>
    </FormDialog>
  );
}


const MATERIAL_KEYS = ["procedural", "category", "tileMm", "tags", "ceilingPattern", "textureUrl"] as const;

/** The editor's fields, read from an option's specs. */
function materialFields(specs: Record<string, unknown> | null | undefined) {
  const p = (specs?.procedural ?? null) as { family?: string; params?: Record<string, unknown>; seed?: number } | null;
  const cp = (specs?.ceilingPattern ?? null) as { id?: string; lit?: boolean } | null;
  return {
    category: (specs?.category as string | undefined) ?? "",
    family: p?.family ?? "",
    seed: p?.seed ?? 1,
    paramsText: p?.params ? JSON.stringify(p.params, null, 2) : "",
    tileMm: (specs?.tileMm as number | undefined) ?? "",
    tagsText: Array.isArray(specs?.tags) ? (specs!.tags as string[]).join(", ") : "",
    ceilingPattern: cp?.id ?? "",
    ceilingLit: cp?.lit !== false,
    textureUrl: (specs?.textureUrl as string | undefined) ?? "",
  };
}

/** The specs keys the editor owns, or an error message to show. */
function materialSpecs(form: any): Record<string, unknown> | string {
  const out: Record<string, unknown> = {};
  if (form.category) out.category = form.category;
  if (form.family) {
    let params: Record<string, unknown> = {};
    if ((form.paramsText || "").trim()) {
      try {
        const parsed = JSON.parse(form.paramsText);
        if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return "يجب أن تكون الإعدادات كائن JSON";
        params = parsed;
      } catch {
        return "صيغة JSON للإعدادات غير صحيحة";
      }
    }
    const seed = Number(form.seed);
    out.procedural = { family: form.family, params, seed: Number.isFinite(seed) ? Math.round(seed) : 1 };
  }
  const tile = Number(form.tileMm);
  if (form.tileMm !== "" && Number.isFinite(tile) && tile > 0) out.tileMm = Math.min(6000, Math.max(50, Math.round(tile)));
  const tags = String(form.tagsText || "")
    .split(",")
    .map((t) => t.trim())
    .filter(Boolean)
    .slice(0, 12);
  if (tags.length) out.tags = tags;
  if (form.ceilingPattern) out.ceilingPattern = { id: form.ceilingPattern, lit: !!form.ceilingLit };
  const url = String(form.textureUrl || "").trim();
  if (url) {
    if (!url.startsWith("https://") && !(url.startsWith("/") && !url.startsWith("//"))) return "رابط الصورة لازم يبدأ بـ https://";
    out.textureUrl = url;
  }
  return out;
}

/**
 * How the studio draws this option: a generated material (family, params, seed),
 * its real tile size, category and tags, a perforated ceiling pattern, or an
 * uploaded photo that replaces the generated look. "Preview" opens the studio's
 * material lab with exactly these specs.
 */
function MaterialEditor({
  form,
  set,
  name,
  colorHex,
  finish,
}: {
  form: any;
  set: (patch: any) => void;
  name: string;
  colorHex: string;
  finish: string;
}) {
  const [uploading, setUploading] = useState(false);
  const specs = materialSpecs(form);
  const previewHref =
    typeof specs === "string"
      ? null
      : `${clientOrigin()}/studio/material-lab?name=${encodeURIComponent(name || "Preview")}&spec=${base64Url({
          ...specs,
          ...(colorHex ? { colorHex } : {}),
          ...(finish ? { finish } : {}),
        })}`;

  const upload = async (file: File | undefined) => {
    if (!file) return;
    setUploading(true);
    try {
      const res = await apiClient.uploadImage(file);
      set({ textureUrl: res.url });
      toast.success("تم رفع الصورة — ستظهر بدل الخامة المولّدة");
    } catch (e: any) {
      toast.error(e?.response?.data?.message ?? "تعذر رفع الصورة");
    } finally {
      setUploading(false);
    }
  };

  return (
    <fieldset className="space-y-3 rounded-lg border p-3">
      <legend className="px-1 text-xs font-semibold">الخامة في الاستوديو</legend>

      <div className="grid grid-cols-2 gap-3">
        <label className="text-sm">
          <span className="mb-1 block text-xs text-muted-foreground">التصنيف (فلتر الاستوديو)</span>
          <select className={field} value={form.category} onChange={(e) => set({ category: e.target.value })}>
            <option value="">بدون</option>
            {MATERIAL_CATEGORIES.map((c) => (
              <option key={c.code} value={c.code}>
                {c.ar}
              </option>
            ))}
          </select>
        </label>
        <label className="text-sm">
          <span className="mb-1 block text-xs text-muted-foreground">نوع الخامة المولّدة</span>
          <select
            className={field}
            value={form.family}
            onChange={(e) => {
              const fam = MATERIAL_FAMILIES.find((f) => f.code === e.target.value);
              set({ family: e.target.value, paramsText: fam ? JSON.stringify(fam.params, null, 2) : "" });
            }}
          >
            <option value="">بدون (لون فقط)</option>
            {MATERIAL_FAMILIES.map((f) => (
              <option key={f.code} value={f.code}>
                {f.ar} — {f.en}
              </option>
            ))}
          </select>
        </label>
      </div>

      {form.family && (
        <div className="grid grid-cols-[1fr_7rem] gap-3">
          <label className="text-sm">
            <span className="mb-1 block text-xs text-muted-foreground">الإعدادات (JSON)</span>
            <textarea
              className={`${field} h-32 font-mono text-xs`}
              value={form.paramsText}
              onChange={(e) => set({ paramsText: e.target.value })}
              dir="ltr"
              spellCheck={false}
            />
          </label>
          <label className="text-sm">
            <span className="mb-1 block text-xs text-muted-foreground">البذرة (seed)</span>
            <input type="number" className={field} value={form.seed} onChange={(e) => set({ seed: e.target.value })} dir="ltr" />
            <button type="button" className="mt-2 text-xs text-primary hover:underline" onClick={() => set({ seed: Math.floor(Math.random() * 100000) })}>
              شكل مختلف
            </button>
          </label>
        </div>
      )}

      <div className="grid grid-cols-2 gap-3">
        <label className="text-sm">
          <span className="mb-1 block text-xs text-muted-foreground">مقاس البلاطة الحقيقي (مم)</span>
          <input type="number" className={field} value={form.tileMm} onChange={(e) => set({ tileMm: e.target.value })} placeholder="1000" dir="ltr" />
        </label>
        <label className="text-sm">
          <span className="mb-1 block text-xs text-muted-foreground">كلمات بحث (مفصولة بفاصلة)</span>
          <input className={field} value={form.tagsText} onChange={(e) => set({ tagsText: e.target.value })} placeholder="warm, veined" dir="ltr" />
        </label>
      </div>

      <div className="grid grid-cols-[1fr_auto] items-end gap-3">
        <label className="text-sm">
          <span className="mb-1 block text-xs text-muted-foreground">سقف مفرّغ (لمجموعة السقف فقط)</span>
          <select className={field} value={form.ceilingPattern} onChange={(e) => set({ ceilingPattern: e.target.value })} dir="ltr">
            <option value="">—</option>
            {CEILING_PATTERN_IDS.map((id) => (
              <option key={id} value={id}>
                {id}
              </option>
            ))}
          </select>
        </label>
        <label className="flex h-10 items-center gap-2 text-sm">
          <input type="checkbox" checked={!!form.ceilingLit} onChange={(e) => set({ ceilingLit: e.target.checked })} disabled={!form.ceilingPattern} />
          مضاء من الخلف
        </label>
      </div>

      <div className="space-y-1.5">
        <span className="block text-xs text-muted-foreground">صورة حقيقية للخامة (تحل محل المولّدة)</span>
        <div className="flex flex-wrap items-center gap-2">
          <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-md border px-3 py-1.5 text-xs font-medium hover:bg-muted">
            {uploading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Upload className="h-3.5 w-3.5" />}
            رفع صورة
            <input type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" onChange={(e) => upload(e.target.files?.[0])} />
          </label>
          {form.textureUrl && (
            <>
              <span className="h-8 w-8 rounded border bg-cover bg-center" style={{ backgroundImage: `url(${form.textureUrl})` }} aria-hidden />
              <button type="button" className="text-xs text-destructive hover:underline" onClick={() => set({ textureUrl: "" })}>
                إزالة الصورة
              </button>
            </>
          )}
        </div>
      </div>

      {previewHref ? (
        <a href={previewHref} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 text-xs font-medium text-primary hover:underline">
          <ExternalLink className="h-3.5 w-3.5" />
          معاينة الخامة في الاستوديو
        </a>
      ) : (
        <p className="text-xs text-destructive">{specs as string}</p>
      )}
    </fieldset>
  );
}

// ───────────────────────── standard models ─────────────────────────

/**
 * Presets a customer can start from instead of a blank configurator. A model has
 * no price of its own — it is priced from the options it selects, like any design.
 */
function StandardModels() {
  const [models, setModels] = useState<any[] | null>(null);
  const [groups, setGroups] = useState<OptionGroup[] | null>(null);
  const [editing, setEditing] = useState<any | "new" | null>(null);
  const [fromShare, setFromShare] = useState(false);

  const load = () => {
    apiClient
      .getCabinModels()
      .then(setModels)
      .catch(() => toast.error("تعذر تحميل النماذج"));
    apiClient.getCabinOptionGroups().then(setGroups).catch(() => setGroups([]));
  };

  useEffect(load, []);

  const remove = async (model: any) => {
    if (!confirm(`حذف «${model.name}»؟`)) return;
    try {
      await apiClient.deleteCabinModel(model.id);
      toast.success("تم حذف النموذج");
      load();
    } catch (e: any) {
      toast.error(e?.response?.data?.message ?? "تعذر حذف هذا النموذج");
    }
  };

  if (!models) return <p className="mt-4 text-sm text-muted-foreground">جارٍ التحميل…</p>;

  return (
    <div className="mt-4 space-y-4">
      <div className="flex justify-end gap-2">
        <Button size="sm" variant="outline" onClick={() => setFromShare(true)}>
          <Link2 className="h-4 w-4" />
          من رابط مشاركة الاستوديو
        </Button>
        <Button size="sm" onClick={() => setEditing("new")} disabled={!groups?.length}>
          <Plus className="h-4 w-4" />
          إضافة نموذج
        </Button>
      </div>

      {models.length === 0 && (
        <Card className="p-10 text-center">
          <p className="text-sm font-medium">لا توجد نماذج قياسية بعد</p>
          <p className="mt-1 text-sm text-muted-foreground">
            يمنح النموذج العميل تصميم كابينة جاهزًا يمكنه تعديله حسب احتياجاته.
          </p>
        </Card>
      )}

      <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
        {models.map((model) => (
          <Card key={model.id} className="overflow-hidden p-0">
            <div
              className="h-32 bg-cover bg-center"
              style={
                model.heroImage
                  ? { backgroundImage: `url(${model.heroImage})` }
                  : { backgroundColor: swatchColor(model.name) }
              }
              aria-hidden
            />
            <div className="space-y-2 p-4">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="truncate font-semibold">{model.name}</p>
                  {model.nameAr && (
                    <p className="truncate text-sm text-muted-foreground" dir="rtl">
                      {model.nameAr}
                    </p>
                  )}
                </div>
                {!model.isActive && <Badge variant="outline">مخفي</Badge>}
              </div>

              <div className="flex flex-wrap gap-1.5">
                <Badge variant="secondary">
                  {ELEVATOR_TYPE_AR[model.elevatorType] ?? ELEVATOR_TYPE_AR.PASSENGER}
                </Badge>
                {model.styleCode && (
                  <Badge variant="outline">{CABIN_STYLE_AR[model.styleCode] ?? model.styleCode}</Badge>
                )}
                {model.isFeatured && <Badge>مميز</Badge>}
              </div>

              <p className="text-xs text-muted-foreground" dir="ltr">
                {model.widthMm}×{model.depthMm}×{model.heightMm} مم
                {model.capacityKg ? ` · ${model.capacityKg} كجم` : ""}
                {model.ratedLoadKg ? ` · حمولة ${model.ratedLoadKg} كجم` : ""}
              </p>
              <p className="text-xs text-muted-foreground">
                {model.modelOptions?.length ?? 0} خيار
                 محدد مسبقًا
              </p>

              <div className="flex justify-end gap-1 pt-1">
                <button
                  onClick={() => setEditing(model)}
                  className="rounded p-1.5 hover:bg-muted"
                  aria-label={`تعديل ${model.name}`}
                >
                  <Pencil className="h-4 w-4" />
                </button>
                <button
                  onClick={() => remove(model)}
                  className="rounded p-1.5 text-destructive hover:bg-destructive/10"
                  aria-label={`حذف ${model.name}`}
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            </div>
          </Card>
        ))}
      </div>

      {fromShare && (
        <FromShareForm
          onClose={() => setFromShare(false)}
          onSaved={() => {
            setFromShare(false);
            load();
          }}
        />
      )}

      {editing && groups && (
        <ModelForm
          model={editing === "new" ? null : editing}
          groups={groups}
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

function ModelForm({
  model,
  groups,
  onClose,
  onSaved,
}: {
  model: any | null;
  groups: OptionGroup[];
  onClose: () => void;
  onSaved: () => void;
}) {
  const [form, setForm] = useState<any>(
    model
      ? {
          ...model,
          optionIds: (model.modelOptions ?? []).map((m: any) => m.optionId),
        }
      : {
          code: "",
          name: "",
          nameAr: "",
          heroImage: "",
          widthMm: 1000,
          depthMm: 1300,
          heightMm: 2200,
          capacityKg: 630,
          personCount: 8,
          elevatorType: "PASSENGER",
          styleCode: "",
          isFeatured: false,
          ratedLoadKg: "",
          optionIds: [] as string[],
          sortOrder: 0,
          isActive: true,
        },
  );
  const [saving, setSaving] = useState(false);
  const set = (patch: any) => setForm((f: any) => ({ ...f, ...patch }));

  const pick = (groupId: string, optionId: string, multi: boolean) => {
    const groupOptionIds = new Set(
      groups.find((g) => g.id === groupId)?.options.map((o) => o.id) ?? [],
    );
    setForm((f: any) => {
      const kept = multi
        ? f.optionIds
        : f.optionIds.filter((id: string) => !groupOptionIds.has(id));
      return {
        ...f,
        optionIds: kept.includes(optionId)
          ? kept.filter((id: string) => id !== optionId)
          : [...kept, optionId],
      };
    });
  };

  const submit = async () => {
    if (!form.name.trim()) {
      toast.error("الاسم مطلوب");
      return;
    }
    setSaving(true);
    const payload: any = {
      code: (form.code || form.name).trim().toUpperCase().replace(/\s+/g, "_"),
      name: form.name.trim(),
      nameAr: form.nameAr || undefined,
      heroImage: form.heroImage || undefined,
      widthMm: Number(form.widthMm),
      depthMm: Number(form.depthMm),
      heightMm: Number(form.heightMm),
      capacityKg: Number(form.capacityKg) || undefined,
      personCount: Number(form.personCount) || undefined,
      // A model needs at least one door, same as any real cabin.
      defaultDoorPlacements: model?.defaultDoorPlacements ?? [
        { wall: "FRONT", offsetMm: Math.round(Number(form.widthMm) / 2) - 400, widthMm: 800 },
      ],
      optionIds: form.optionIds,
      sortOrder: Number(form.sortOrder) || 0,
      isActive: !!form.isActive,
      elevatorType: form.elevatorType || "PASSENGER",
      // On update, an emptied field must be sent as `null` to actually clear the
      // stored value — `undefined` is dropped by JSON.stringify, so a PATCH with
      // it omitted leaves the old value in place. On create, omitting is fine
      // (both columns are nullable and simply start unset).
      styleCode: form.styleCode || (model ? null : undefined),
      isFeatured: !!form.isFeatured,
      ratedLoadKg:
        form.ratedLoadKg === "" || form.ratedLoadKg == null
          ? model
            ? null
            : undefined
          : Number(form.ratedLoadKg),
    };
    try {
      if (model) await apiClient.updateCabinModel(model.id, payload);
      else await apiClient.createCabinModel(payload);
      toast.success("تم حفظ النموذج");
      onSaved();
    } catch (e: any) {
      toast.error(e?.response?.data?.message ?? "تعذر حفظ هذا النموذج");
      setSaving(false);
    }
  };

  return (
    <FormDialog title={model ? "تعديل النموذج" : "إضافة نموذج"} onClose={onClose}>
      <div className="max-h-[70vh] space-y-3 overflow-y-auto pe-1">
        <div className="grid grid-cols-2 gap-3">
          <label className="text-sm">
            <span className="mb-1 block text-xs text-muted-foreground">الاسم</span>
            <input className={field} value={form.name} onChange={(e) => set({ name: e.target.value })} />
          </label>
          <label className="text-sm">
            <span className="mb-1 block text-xs text-muted-foreground">الاسم بالعربية</span>
            <input
              className={field}
              value={form.nameAr ?? ""}
              onChange={(e) => set({ nameAr: e.target.value })}
              dir="rtl"
            />
          </label>
        </div>

        <label className="text-sm">
          <span className="mb-1 block text-xs text-muted-foreground">رابط الصورة</span>
          <input
            className={field}
            value={form.heroImage ?? ""}
            onChange={(e) => set({ heroImage: e.target.value })}
            dir="ltr"
          />
        </label>

        <div className="grid grid-cols-3 gap-3">
          {[
            ["العرض (مم)", "widthMm"],
            ["العمق (مم)", "depthMm"],
            ["الارتفاع (مم)", "heightMm"],
          ].map(([label, key]) => (
            <label key={key} className="text-sm">
              <span className="mb-1 block text-xs text-muted-foreground">{label}</span>
              <input
                type="number"
                className={field}
                value={form[key]}
                onChange={(e) => set({ [key]: Number(e.target.value) })}
                dir="ltr"
              />
            </label>
          ))}
        </div>

        <div className="grid grid-cols-2 gap-3">
          <label className="text-sm">
            <span className="mb-1 block text-xs text-muted-foreground">الحمولة (كجم)</span>
            <input
              type="number"
              className={field}
              value={form.capacityKg}
              onChange={(e) => set({ capacityKg: Number(e.target.value) })}
              dir="ltr"
            />
          </label>
          <label className="text-sm">
            <span className="mb-1 block text-xs text-muted-foreground">عدد الأشخاص</span>
            <input
              type="number"
              className={field}
              value={form.personCount}
              onChange={(e) => set({ personCount: Number(e.target.value) })}
              dir="ltr"
            />
          </label>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <label className="text-sm">
            <span className="mb-1 block text-xs text-muted-foreground">نوع المصعد — elevator type</span>
            <select
              className={field}
              value={form.elevatorType ?? "PASSENGER"}
              onChange={(e) => set({ elevatorType: e.target.value })}
            >
              {ELEVATOR_TYPES.map((t) => (
                <option key={t.code} value={t.code}>
                  {t.ar} — {t.en}
                </option>
              ))}
            </select>
          </label>
          <label className="text-sm">
            <span className="mb-1 block text-xs text-muted-foreground">الطراز — style</span>
            <select
              className={field}
              value={form.styleCode ?? ""}
              onChange={(e) => set({ styleCode: e.target.value })}
            >
              <option value="">بدون تحديد</option>
              {CABIN_STYLES.map((s) => (
                <option key={s.code} value={s.code}>
                  {s.ar} — {s.en}
                </option>
              ))}
            </select>
          </label>
        </div>

        <label className="text-sm">
          <span className="mb-1 block text-xs text-muted-foreground">
            الحمولة المقننة (كجم) — rated load
          </span>
          <input
            type="number"
            className={field}
            value={form.ratedLoadKg ?? ""}
            min={50}
            max={10000}
            onChange={(e) => set({ ratedLoadKg: e.target.value })}
            dir="ltr"
          />
        </label>

        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={!!form.isFeatured}
            onChange={(e) => set({ isFeatured: e.target.checked })}
          />
          إبراز هذا النموذج في أداة اختيار العميل
        </label>

        <div className="space-y-3 rounded-md border p-3">
          <p className="text-sm font-medium">الخيارات المحددة مسبقًا</p>
          {groups.map((group) => (
            <div key={group.id}>
              <p className="mb-1.5 text-xs text-muted-foreground">
                {group.name}
                {group.selectionMode === "MULTI" && " — pick any"}
              </p>
              <div className="flex flex-wrap gap-1.5">
                {group.options.map((option) => {
                  const on = form.optionIds.includes(option.id);
                  return (
                    <button
                      key={option.id}
                      type="button"
                      onClick={() => pick(group.id, option.id, group.selectionMode === "MULTI")}
                      className={`rounded-full border px-3 py-1 text-xs transition-colors ${
                        on
                          ? "border-primary bg-primary/10 text-primary"
                          : "border-border text-muted-foreground hover:bg-muted"
                      }`}
                    >
                      {option.name}
                    </button>
                  );
                })}
                {group.options.length === 0 && (
                  <span className="text-xs text-muted-foreground">لا توجد خيارات في هذه المجموعة بعد</span>
                )}
              </div>
            </div>
          ))}
        </div>

        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={!!form.isActive}
            onChange={(e) => set({ isActive: e.target.checked })}
          />
          إظهار للعملاء
        </label>

        <div className="flex justify-end gap-2 pt-2">
          <Button variant="outline" onClick={onClose}>
            إلغاء
          </Button>
          <Button onClick={submit} disabled={saving}>
            {saving && <Loader2 className="h-4 w-4 animate-spin" />}
            حفظ النموذج
          </Button>
        </div>
      </div>
    </FormDialog>
  );
}

/**
 * The quickest way to add a reference design: design it in the studio, press
 * Share, and paste the link here. The cabin (type, size, doors, load, finishes)
 * is copied; only the catalogue name, code and style are asked for.
 */
function FromShareForm({ onClose, onSaved }: { onClose: () => void; onSaved: () => void }) {
  const [form, setForm] = useState({ link: "", code: "", name: "", nameAr: "", styleCode: "", isFeatured: false });
  const [saving, setSaving] = useState(false);
  const set = (patch: Partial<typeof form>) => setForm((f) => ({ ...f, ...patch }));

  const submit = async () => {
    const token = form.link.trim().match(/([A-Za-z0-9_-]{22})\/?$/)?.[1];
    if (!token) {
      toast.error("الصق رابط مشاركة من الاستوديو (…/studio/shared/…)");
      return;
    }
    if (!form.name.trim() || !/^[A-Z0-9_]{3,64}$/.test(form.code)) {
      toast.error("الاسم مطلوب، والكود من 3 حروف على الأقل (A-Z و 0-9 و _)");
      return;
    }
    setSaving(true);
    try {
      await apiClient.createCabinModelFromShared(token, {
        code: form.code,
        name: form.name.trim(),
        nameAr: form.nameAr.trim() || undefined,
        styleCode: form.styleCode || undefined,
        isFeatured: form.isFeatured,
      });
      toast.success("تمت إضافة التصميم الجاهز");
      onSaved();
    } catch (e: any) {
      toast.error(e?.response?.data?.message ?? "تعذر إنشاء التصميم من الرابط");
      setSaving(false);
    }
  };

  return (
    <FormDialog title="تصميم جاهز من رابط مشاركة" onClose={onClose}>
      <div className="space-y-3">
        <p className="text-xs text-muted-foreground">
          صمّم الكابينة في الاستوديو، اضغط «مشاركة»، والصق الرابط هنا. تُنقل المقاسات والأبواب والحمولة والتشطيبات كما هي.
        </p>
        <label className="block text-sm">
          <span className="mb-1 block text-xs text-muted-foreground">رابط المشاركة</span>
          <input className={field} value={form.link} onChange={(e) => set({ link: e.target.value })} placeholder="https://montralift.com/studio/shared/…" dir="ltr" />
        </label>
        <div className="grid grid-cols-2 gap-3">
          <label className="text-sm">
            <span className="mb-1 block text-xs text-muted-foreground">الكود</span>
            <input className={`${field} font-mono`} value={form.code} onChange={(e) => set({ code: e.target.value.toUpperCase().replace(/[^A-Z0-9_]/g, "_") })} placeholder="PAX_NIGHT_GOLD" dir="ltr" />
          </label>
          <label className="text-sm">
            <span className="mb-1 block text-xs text-muted-foreground">الستايل</span>
            <select className={field} value={form.styleCode} onChange={(e) => set({ styleCode: e.target.value })}>
              <option value="">بدون</option>
              {CABIN_STYLES.map((s) => (
                <option key={s.code} value={s.code}>
                  {s.ar} — {s.en}
                </option>
              ))}
            </select>
          </label>
          <label className="text-sm">
            <span className="mb-1 block text-xs text-muted-foreground">الاسم</span>
            <input className={field} value={form.name} onChange={(e) => set({ name: e.target.value })} />
          </label>
          <label className="text-sm">
            <span className="mb-1 block text-xs text-muted-foreground">الاسم بالعربية</span>
            <input className={field} value={form.nameAr} onChange={(e) => set({ nameAr: e.target.value })} dir="rtl" />
          </label>
        </div>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={form.isFeatured} onChange={(e) => set({ isFeatured: e.target.checked })} />
          مميّز (يظهر أولاً)
        </label>
        <div className="flex justify-end gap-2 pt-2">
          <Button variant="outline" onClick={onClose}>
            إلغاء
          </Button>
          <Button onClick={submit} disabled={saving}>
            {saving && <Loader2 className="h-4 w-4 animate-spin" />}
            إنشاء التصميم
          </Button>
        </div>
      </div>
    </FormDialog>
  );
}
