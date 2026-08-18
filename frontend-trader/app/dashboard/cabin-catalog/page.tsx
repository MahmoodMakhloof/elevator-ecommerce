"use client";

import { useEffect, useMemo, useState } from "react";
import { toast } from "react-hot-toast";
import { Loader2, Boxes, AlertTriangle, Check } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { useI18n } from "@/lib/i18n";
import { apiClient } from "@/lib/api/client";
import { RoleGate } from "@/components/RoleGate";

/**
 * The manufacturer's price book.
 *
 * The catalog itself belongs to the platform — every manufacturer prices the same
 * standard options, which is what lets the system compare quotes and pick a
 * factory automatically. So this page is not a catalog editor. Its job is to show
 * what you charge, and where a missing price is quietly costing you orders.
 */

type PricingBasis =
  | "FLAT"
  | "PER_SQM_WALL"
  | "PER_SQM_CEILING"
  | "PER_SQM_FLOOR"
  | "PER_DOOR"
  | "PER_CBM";

interface PriceBookOption {
  optionId: string;
  name: string;
  nameAr?: string | null;
  image?: string | null;
  price: number | null;
  isOffered: boolean;
  leadTimeDaysDelta: number;
}

interface PriceBookGroup {
  groupId: string;
  code: string;
  name: string;
  nameAr?: string | null;
  pricingBasis: PricingBasis;
  isRequired: boolean;
  options: PriceBookOption[];
  pricedCount: number;
  totalCount: number;
}

/** Deterministic placeholder swatch, so an option without a photo still reads as itself. */
function swatchColor(name: string): string {
  let h = 0;
  for (let i = 0; i < name.length; i++) h = (h * 31 + name.charCodeAt(i)) % 360;
  return `hsl(${h}, 20%, 60%)`;
}

export default function CabinPriceBookPage() {
  return (
    <RoleGate allow={["CABIN_MANUFACTURER"]}>
      <PriceBookInner />
    </RoleGate>
  );
}

function PriceBookInner() {
  const { locale } = useI18n();
  const L = (ar: string, en: string) => (locale === "ar" ? ar : en);

  const [groups, setGroups] = useState<PriceBookGroup[] | null>(null);
  const [failed, setFailed] = useState(false);

  const load = () => {
    setFailed(false);
    apiClient
      .getCabinPriceBook()
      .then((data: { groups: PriceBookGroup[] }) => setGroups(data.groups))
      .catch(() => setFailed(true));
  };

  useEffect(load, []); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div className="space-y-6">
      <header className="space-y-2">
        <div className="flex items-center gap-2">
          <Boxes className="h-6 w-6 text-primary" />
          <h1 className="text-2xl font-bold">{L("أسعارك", "Your pricing")}</h1>
        </div>
        <p className="max-w-3xl text-sm text-muted-foreground">
          {L(
            "الخامات والتشطيبات موحّدة على المنصة، وانت بتحط سعرك على كل واحدة. لما عميل يصمّم كابينة، النظام بيقارن أسعار المصانع ويسند الطلب — والخيار اللي مالوش سعر عندك بيخرجك من المقارنة.",
            "The platform defines the materials and finishes; you set your price for each one. When a customer designs a cabin, the system compares every factory's prices and assigns the job — and any option you have not priced takes you out of that comparison.",
          )}
        </p>
      </header>

      {failed && (
        <Card className="flex items-center justify-between gap-4 border-destructive/30 p-5">
          <span className="text-sm text-destructive">
            {L("تعذّر تحميل الأسعار.", "Could not load your pricing.")}
          </span>
          <Button variant="outline" size="sm" onClick={load}>
            {L("إعادة المحاولة", "Try again")}
          </Button>
        </Card>
      )}

      {!groups && !failed && (
        <p className="text-sm text-muted-foreground">{L("جارٍ التحميل…", "Loading…")}</p>
      )}

      {groups && groups.length === 0 && (
        <Card className="p-8 text-center text-sm text-muted-foreground">
          {L(
            "المنصة لسه محطّتش كتالوج قياسي. هيظهر هنا أول ما يتضاف.",
            "The platform has not published a standard catalog yet. It will appear here once it does.",
          )}
        </Card>
      )}

      {groups && groups.length > 0 && (
        <>
          <CoverageSummary groups={groups} />

          <Tabs defaultValue={groups[0].groupId}>
            <TabsList className="flex-wrap">
              {groups.map((group) => {
                const gaps = group.totalCount - group.pricedCount;
                return (
                  <TabsTrigger key={group.groupId} value={group.groupId}>
                    {locale === "ar" && group.nameAr ? group.nameAr : group.name}
                    {gaps > 0 && (
                      <span className="ms-1.5 rounded-full bg-amber-500/15 px-1.5 text-[11px] font-semibold text-amber-600 dark:text-amber-400">
                        {gaps}
                      </span>
                    )}
                  </TabsTrigger>
                );
              })}
            </TabsList>

            {groups.map((group) => (
              <TabsContent key={group.groupId} value={group.groupId}>
                <GroupPriceSheet group={group} onSaved={load} />
              </TabsContent>
            ))}
          </Tabs>

          <DimensionsAndBase />
        </>
      )}
    </div>
  );
}

/**
 * The one number a manufacturer actually needs from this page: how much of the
 * catalog they can quote on. Anything unpriced is lost work they never see.
 */
function CoverageSummary({ groups }: { groups: PriceBookGroup[] }) {
  const { locale } = useI18n();
  const L = (ar: string, en: string) => (locale === "ar" ? ar : en);

  const priced = groups.reduce((sum, g) => sum + g.pricedCount, 0);
  const total = groups.reduce((sum, g) => sum + g.totalCount, 0);
  const pct = total ? Math.round((priced / total) * 100) : 0;

  // A gap in a required group is disqualifying far more often than one in an
  // optional group, so it is called out separately rather than averaged away.
  const blockingGroups = groups.filter((g) => g.isRequired && g.pricedCount === 0);

  return (
    <Card className="space-y-4 p-5">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <div className="flex items-baseline gap-2">
          <span className="text-3xl font-bold tabular-nums" dir="ltr">
            {priced}/{total}
          </span>
          <span className="text-sm text-muted-foreground">
            {L("خيار مسعّر", "options priced")}
          </span>
        </div>
        <span className="text-sm font-medium tabular-nums text-muted-foreground" dir="ltr">
          {pct}%
        </span>
      </div>

      <div
        className="h-2 w-full overflow-hidden rounded-full bg-muted"
        role="progressbar"
        aria-valuenow={pct}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-label={L("نسبة التغطية", "Catalog coverage")}
      >
        <div
          className="h-full rounded-full bg-primary transition-[width] duration-500 motion-reduce:transition-none"
          style={{ width: `${pct}%` }}
        />
      </div>

      {blockingGroups.length > 0 ? (
        <p className="flex items-start gap-2 text-sm text-amber-600 dark:text-amber-400">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>
            {L(
              "مفيش عندك أي سعر في: ",
              "You have no prices at all in: ",
            )}
            <strong>
              {blockingGroups
                .map((g) => (locale === "ar" && g.nameAr ? g.nameAr : g.name))
                .join("، ")}
            </strong>
            {L(
              " — ودي أقسام مطلوبة في كل تصميم، يعني انت خارج المنافسة على كل الطلبات دلوقتي.",
              " — these are required in every design, so you are currently out of the running on every order.",
            )}
          </span>
        </p>
      ) : priced < total ? (
        <p className="text-sm text-muted-foreground">
          {L(
            "كل خيار من غير سعر بيخرجك من أي طلب بيستخدمه.",
            "Each unpriced option takes you out of any order that uses it.",
          )}
        </p>
      ) : (
        <p className="flex items-center gap-2 text-sm text-emerald-600 dark:text-emerald-400">
          <Check className="h-4 w-4 shrink-0" />
          {L(
            "سعّرت الكتالوج كله — انت داخل المنافسة على أي تصميم.",
            "You have priced the whole catalog — you are in the running for any design.",
          )}
        </p>
      )}
    </Card>
  );
}

/**
 * The unit is the most important label on this page. The same number means a
 * completely different amount of money depending on the group, so it is attached
 * to the input rather than explained in a footnote.
 */
function unitLabel(basis: PricingBasis, locale: string): string {
  const ar = locale === "ar";
  switch (basis) {
    case "PER_SQM_WALL":
      return ar ? "ج/م² حوائط" : "EGP/m² wall";
    case "PER_SQM_CEILING":
      return ar ? "ج/م² سقف" : "EGP/m² ceiling";
    case "PER_SQM_FLOOR":
      return ar ? "ج/م² أرضية" : "EGP/m² floor";
    case "PER_DOOR":
      return ar ? "ج/باب" : "EGP/door";
    case "PER_CBM":
      return ar ? "ج/م³" : "EGP/m³";
    case "FLAT":
    default:
      return ar ? "ج (ثابت)" : "EGP flat";
  }
}

function unitHint(basis: PricingBasis, locale: string): string {
  const ar = locale === "ar";
  switch (basis) {
    case "PER_SQM_WALL":
      return ar
        ? "بيتضرب في مساحة حوائط الكابينة."
        : "Multiplied by the cabin's wall area.";
    case "PER_SQM_CEILING":
      return ar ? "بيتضرب في مساحة السقف." : "Multiplied by the ceiling area.";
    case "PER_SQM_FLOOR":
      return ar ? "بيتضرب في مساحة الأرضية." : "Multiplied by the floor area.";
    case "PER_DOOR":
      return ar ? "بيتضرب في عدد الأبواب." : "Multiplied by the number of doors.";
    case "PER_CBM":
      return ar ? "بيتضرب في حجم الكابينة." : "Multiplied by the cabin's volume.";
    case "FLAT":
    default:
      return ar ? "بيتحسب مرة واحدة." : "Charged once.";
  }
}

interface RowDraft {
  price: string;
  isOffered: boolean;
  leadTimeDaysDelta: string;
}

/** One group's rate sheet. Saves the whole group at once, matching the API. */
function GroupPriceSheet({ group, onSaved }: { group: PriceBookGroup; onSaved: () => void }) {
  const { locale } = useI18n();
  const L = (ar: string, en: string) => (locale === "ar" ? ar : en);

  const initial = useMemo(() => {
    const draft: Record<string, RowDraft> = {};
    for (const option of group.options) {
      draft[option.optionId] = {
        price: option.price === null ? "" : String(option.price),
        isOffered: option.isOffered,
        leadTimeDaysDelta: String(option.leadTimeDaysDelta ?? 0),
      };
    }
    return draft;
  }, [group]);

  const [draft, setDraft] = useState<Record<string, RowDraft>>(initial);
  const [saving, setSaving] = useState(false);

  useEffect(() => setDraft(initial), [initial]);

  const dirty = useMemo(
    () => JSON.stringify(draft) !== JSON.stringify(initial),
    [draft, initial],
  );

  const set = (optionId: string, patch: Partial<RowDraft>) =>
    setDraft((d) => ({ ...d, [optionId]: { ...d[optionId], ...patch } }));

  const save = async () => {
    // Only offered rows are sent: an option you do not offer needs no price, and
    // sending a blank one as 0 would advertise it as free.
    const prices = group.options
      .filter((option) => draft[option.optionId]?.isOffered)
      .map((option) => ({
        optionId: option.optionId,
        price: Number(draft[option.optionId].price),
        isOffered: true,
        leadTimeDaysDelta: Number(draft[option.optionId].leadTimeDaysDelta) || 0,
      }));

    const invalid = prices.find((p) => !Number.isFinite(p.price) || p.price < 0);
    if (invalid) {
      const option = group.options.find((o) => o.optionId === invalid.optionId);
      toast.error(
        L(`حط سعر صحيح لـ ${option?.name}`, `Enter a valid price for ${option?.name}`),
      );
      return;
    }

    // Switching an option off still needs saving, so it is sent with its price kept.
    const turnedOff = group.options
      .filter((option) => !draft[option.optionId]?.isOffered && option.price !== null)
      .map((option) => ({
        optionId: option.optionId,
        price: option.price as number,
        isOffered: false,
        leadTimeDaysDelta: Number(draft[option.optionId].leadTimeDaysDelta) || 0,
      }));

    setSaving(true);
    try {
      await apiClient.saveCabinPrices([...prices, ...turnedOff]);
      toast.success(L("اتحفظت أسعارك", "Your prices are saved"));
      onSaved();
    } catch {
      toast.error(L("مانفعش نحفظ الأسعار", "Could not save your prices"));
    } finally {
      setSaving(false);
    }
  };

  const unit = unitLabel(group.pricingBasis, locale);

  return (
    <div className="mt-4 space-y-4">
      <p className="text-sm text-muted-foreground">{unitHint(group.pricingBasis, locale)}</p>

      <Card className="divide-y overflow-hidden p-0">
        {group.options.map((option) => {
          const row = draft[option.optionId];
          if (!row) return null;
          const isGap = !row.isOffered || row.price === "";

          return (
            <div
              key={option.optionId}
              className="flex flex-wrap items-center gap-3 p-3 sm:flex-nowrap"
            >
              <span
                className="h-10 w-10 shrink-0 rounded-md border bg-cover bg-center"
                style={
                  option.image
                    ? { backgroundImage: `url(${option.image})` }
                    : { backgroundColor: swatchColor(option.name) }
                }
                aria-hidden
              />

              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium">
                  {locale === "ar" && option.nameAr ? option.nameAr : option.name}
                </p>
                {isGap && (
                  <span className="text-xs text-amber-600 dark:text-amber-400">
                    {row.isOffered
                      ? L("محتاج سعر", "Needs a price")
                      : L("مش بتقدّمها", "Not offered")}
                  </span>
                )}
              </div>

              <label className="flex items-center gap-2 text-sm">
                <span className="sr-only">
                  {L(`سعر ${option.name}`, `Price for ${option.name}`)}
                </span>
                <input
                  type="number"
                  min={0}
                  step="0.01"
                  inputMode="decimal"
                  disabled={!row.isOffered}
                  value={row.price}
                  onChange={(e) => set(option.optionId, { price: e.target.value })}
                  placeholder="—"
                  dir="ltr"
                  className="h-10 w-28 rounded-md border bg-background px-3 text-sm tabular-nums disabled:opacity-40"
                />
                <span className="w-24 shrink-0 text-xs text-muted-foreground">{unit}</span>
              </label>

              <label className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={row.isOffered}
                  onChange={(e) => set(option.optionId, { isOffered: e.target.checked })}
                />
                {L("بقدّمها", "I offer this")}
              </label>
            </div>
          );
        })}
      </Card>

      <div className="flex items-center justify-between gap-3">
        <span className="text-sm text-muted-foreground">
          {group.pricedCount === group.totalCount ? (
            <Badge variant="secondary">{L("مكتمل", "Complete")}</Badge>
          ) : (
            L(
              `${group.pricedCount} من ${group.totalCount} مسعّر`,
              `${group.pricedCount} of ${group.totalCount} priced`,
            )
          )}
        </span>
        <Button onClick={save} disabled={!dirty || saving}>
          {saving && <Loader2 className="h-4 w-4 animate-spin" />}
          {L("احفظ الأسعار", "Save prices")}
        </Button>
      </div>
    </div>
  );
}

/**
 * Rates that apply to every cabin regardless of which options are chosen, plus
 * the sizes this factory will build. Out-of-range dimensions exclude you from an
 * order just as surely as a missing price does.
 */
function DimensionsAndBase() {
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
            maxOpenOrders: 10,
            isActive: true,
          },
        ),
      )
      .catch(() => toast.error(L("مانفعش نحمّل الأساسيات", "Could not load your base rates")));
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  if (!form) return null;

  const set = (k: string, v: number) => setForm((f: any) => ({ ...f, [k]: v }));
  const field = "h-10 w-full rounded-md border bg-background px-3 text-sm tabular-nums";

  const save = async () => {
    setSaving(true);
    try {
      const { id, manufacturerId, createdAt, updatedAt, currency, ...rest } = form;
      await apiClient.upsertCabinPricing(rest);
      toast.success(L("اتحفظت", "Saved"));
    } catch {
      toast.error(L("مانفعش نحفظ", "Could not save"));
    } finally {
      setSaving(false);
    }
  };

  const num = (label: string, key: string, hint?: string) => (
    <label className="text-sm">
      <span className="mb-1 block text-xs text-muted-foreground">{label}</span>
      <input
        type="number"
        className={field}
        value={form[key]}
        onChange={(e) => set(key, Number(e.target.value))}
        dir="ltr"
      />
      {hint && <span className="mt-1 block text-[11px] text-muted-foreground">{hint}</span>}
    </label>
  );

  return (
    <Card className="space-y-5 p-5">
      <div>
        <h2 className="text-lg font-semibold">{L("الأساسيات والمقاسات", "Base rates and sizes")}</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          {L(
            "دي بتتحسب على كل كابينة مهما كانت الخامات. والمقاسات اللي بره مداك بتخرجك من الطلب زيها زي السعر الناقص.",
            "These apply to every cabin whatever the finishes. A size outside your range excludes you from an order just as a missing price does.",
          )}
        </p>
      </div>

      <div className="grid grid-cols-2 gap-3 md:grid-cols-3">
        {num(L("السعر الأساسي", "Base price"), "basePrice")}
        {num(L("سعر/م³", "Price /m³"), "pricePerCubicMeter")}
        {num(L("سعر باب إضافي", "Extra door"), "pricePerExtraDoor")}
        {num(L("أقل عرض (مم)", "Min width (mm)"), "minWidthMm")}
        {num(L("أقصى عرض (مم)", "Max width (mm)"), "maxWidthMm")}
        {num(L("أقل عمق (مم)", "Min depth (mm)"), "minDepthMm")}
        {num(L("أقصى عمق (مم)", "Max depth (mm)"), "maxDepthMm")}
        {num(L("أقل ارتفاع (مم)", "Min height (mm)"), "minHeightMm")}
        {num(L("أقصى ارتفاع (مم)", "Max height (mm)"), "maxHeightMm")}
        {num(L("مدة التنفيذ (يوم)", "Lead time (days)"), "leadTimeDays")}
        {num(
          L("أقصى طلبات مفتوحة", "Max open orders"),
          "maxOpenOrders",
          L("لما توصله بنوقف نعرض عليك شغل جديد.", "We stop offering you new work at this many."),
        )}
      </div>

      <div className="flex justify-end">
        <Button onClick={save} disabled={saving}>
          {saving && <Loader2 className="h-4 w-4 animate-spin" />}
          {L("احفظ", "Save")}
        </Button>
      </div>
    </Card>
  );
}
