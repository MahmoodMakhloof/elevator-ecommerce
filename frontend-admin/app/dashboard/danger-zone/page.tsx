"use client";

import { useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import {
  apiClient,
  PurgeAudit,
  PurgeKind,
  PurgeMode,
  PurgePreview,
  PurgeResult,
  PurgeTargetOption,
} from "@/lib/api/client";
import { useAuthStore } from "@/lib/store/auth.store";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { AlertTriangle, Download, Loader2, ShieldX, Search, X } from "lucide-react";
import { toast } from "react-hot-toast";
import { apiErrorText } from "@/lib/i18n";
import { formatNumber } from "@/lib/format/format";
import { PageHeader, ResponsiveTable, EmptyState, DateText } from "@/components/admin";

const KIND_LABELS: Record<PurgeKind, string> = {
  TRADER: "تاجر / مصنّع كبائن",
  USER: "مستخدم (عميل أو موظف)",
  ORDER: "طلب واحد",
};

const KIND_HINTS: Record<PurgeKind, string> = {
  TRADER: "يشمل عروضه وطلباته وفواتيره وعمولاته ودفتر حسابه وبيانات الكبائن الخاصة به.",
  USER: "يشمل طلباته وفواتيره ومحفظته ومشاريعه وتصميماته وعناوينه ومحادثاته.",
  ORDER: "يشمل أصناف الطلب والطلبات الفرعية والفاتورة وسجلات العمولة وإذن التسليم.",
};

/** Arabic names for the row-count keys the API returns. */
const COUNT_LABELS: Record<string, string> = {
  traderProfiles: "ملفات التجار",
  users: "المستخدمون",
  orders: "الطلبات",
  ordersDetached: "طلبات تم فصلها (لم تُحذف)",
  orderItems: "أصناف الطلبات",
  subOrders: "الطلبات الفرعية",
  invoices: "الفواتير",
  commissionRecords: "سجلات العمولة",
  commissionInvoices: "فواتير العمولة",
  commissionLedgerEntries: "قيود دفتر العمولات",
  traderLedgers: "فترات دفتر التاجر",
  returnRequests: "طلبات المرتجع",
  deliveryNotes: "أذون التسليم",
  supplierListings: "عروض التوريد",
  supplierOffers: "عروض المشاريع",
  projectOrders: "طلبات المشاريع",
  cabinOrders: "طلبات الكبائن",
  cabinDesigns: "تصميمات الكبائن",
  itemRequests: "طلبات إضافة أصناف",
  traderSections: "مناطق التاجر",
  reviews: "التقييمات",
  projectsDetached: "مشاريع تم فصلها (لم تُحذف)",
  wallets: "المحافظ",
  walletTransactions: "حركات المحفظة",
  projects: "المشاريع",
  foreignCommissionRecords: "سجلات عمولة تخص تجارًا آخرين",
  addresses: "العناوين",
  favorites: "المفضلة",
  supportTickets: "تذاكر الدعم",
  chatConversations: "المحادثات",
  notifications: "الإشعارات",
  paymentTransactions: "حركات الدفع",
};

const countLabel = (key: string) => COUNT_LABELS[key] ?? key;

const PAGE_TITLE = "منطقة الخطر";
const PAGE_DESCRIPTION =
  "حذف نهائي لا يمكن التراجع عنه. راجع أثر العملية قبل التنفيذ، واستخدم «إخفاء الهوية» إذا كان السجل المالي مطلوبًا للمحاسبة.";

/** Row-count grid shared by the preview and the result. */
function CountGrid({ counts }: { counts: Record<string, number> }) {
  return (
    <div className="grid gap-2 sm:grid-cols-2">
      {Object.entries(counts).map(([key, value]) => (
        <div
          key={key}
          className="flex items-center justify-between rounded-md border border-border px-3 py-2 text-sm"
        >
          <span className="text-muted-foreground">{countLabel(key)}</span>
          <span className="font-semibold tabular-nums">{formatNumber(value)}</span>
        </div>
      ))}
    </div>
  );
}

const SEARCH_PLACEHOLDERS: Record<PurgeKind, string> = {
  TRADER: "اسم الشركة أو البريد أو الهاتف",
  USER: "البريد أو الاسم أو الهاتف",
  ORDER: "رقم الطلب أو بريد العميل أو اسمه",
};

export default function DangerZonePage() {
  const { isSuperAdmin } = useAuthStore();
  const params = useSearchParams();

  const [kind, setKind] = useState<PurgeKind>((params.get("kind") as PurgeKind) || "TRADER");
  const initialId = params.get("id");
  const [selected, setSelected] = useState<PurgeTargetOption | null>(
    initialId ? { id: initialId, label: initialId, detail: "", tag: "", inactive: false } : null,
  );
  const targetId = selected?.id ?? "";
  const [query, setQuery] = useState("");
  const [options, setOptions] = useState<PurgeTargetOption[]>([]);
  const [searching, setSearching] = useState(false);
  const [mode, setMode] = useState<PurgeMode>("ANONYMIZE");
  const [preview, setPreview] = useState<PurgePreview | null>(null);
  const [confirmation, setConfirmation] = useState("");
  const [force, setForce] = useState(false);
  const [previewing, setPreviewing] = useState(false);
  const [executing, setExecuting] = useState(false);
  const [result, setResult] = useState<PurgeResult | null>(null);
  const [audits, setAudits] = useState<PurgeAudit[]>([]);

  useEffect(() => {
    if (isSuperAdmin()) void loadAudits();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Debounced lookup; an empty query lists the most recent targets so the
  // operator can usually just click instead of typing.
  useEffect(() => {
    if (!isSuperAdmin() || selected) return;
    let cancelled = false;
    setSearching(true);
    const timer = setTimeout(async () => {
      try {
        const found = await apiClient.purgeTargets({ kind, q: query.trim() || undefined });
        if (!cancelled) setOptions(found);
      } catch {
        if (!cancelled) setOptions([]);
      } finally {
        if (!cancelled) setSearching(false);
      }
    }, 300);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [kind, query, selected]);

  const loadAudits = async () => {
    try {
      setAudits(await apiClient.purgeAudits({ limit: 25 }));
    } catch {
      // The audit list is context, not the task — a failure here must not
      // block the operator from doing the thing they came to do.
    }
  };

  if (!isSuperAdmin()) {
    return (
      <div className="mx-auto max-w-2xl">
        <PageHeader title={PAGE_TITLE} />
        <Card className="border-destructive/40">
          <CardContent className="flex items-start gap-3 p-6">
            <ShieldX className="mt-0.5 h-5 w-5 shrink-0 text-destructive" />
            <div>
              <p className="font-semibold">هذه الصفحة مخصّصة للمدير العام فقط.</p>
              <p className="mt-1 text-sm text-muted-foreground">
                صلاحية المدير العام تُمنَح من خادم النظام مباشرة، ولا يمكن منحها من لوحة الإدارة.
              </p>
            </div>
          </CardContent>
        </Card>
      </div>
    );
  }

  const resetPreview = () => {
    setPreview(null);
    setConfirmation("");
    setForce(false);
    setResult(null);
  };

  const handlePreview = async () => {
    if (!targetId.trim()) {
      toast.error("ابحث عن العنصر واختره أولًا");
      return;
    }
    setPreviewing(true);
    resetPreview();
    try {
      setPreview(await apiClient.purgePreview({ kind, id: targetId.trim(), mode }));
    } catch (error) {
      toast.error(`تعذّر حساب أثر الحذف: ${apiErrorText(error)}`);
    } finally {
      setPreviewing(false);
    }
  };

  const handleExecute = async () => {
    // The typed-phrase (and force) checks are re-applied here, not only on the
    // button, and a second click while the request runs is ignored.
    if (!preview || !canExecute) return;
    setExecuting(true);
    try {
      const res = await apiClient.purgeExecute({
        kind,
        id: targetId.trim(),
        mode,
        force,
        confirmationText: confirmation,
      });
      setResult(res);
      setPreview(null);
      setSelected(null);
      setQuery("");
      setConfirmation("");
      toast.success(mode === "PURGE" ? "تم الحذف نهائيًا" : "تم إخفاء الهوية");
      void loadAudits();
    } catch (error) {
      toast.error(`تعذّر تنفيذ العملية: ${apiErrorText(error)}`);
    } finally {
      setExecuting(false);
    }
  };

  const downloadArchive = async (auditId: string, label: string) => {
    try {
      const data = await apiClient.purgeArchive(auditId);
      const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `purge-${label}-${auditId.slice(0, 8)}.json`;
      a.click();
      URL.revokeObjectURL(url);
    } catch (error) {
      toast.error(`تعذّر تنزيل النسخة المحفوظة: ${apiErrorText(error)}`);
    }
  };

  const blocking = preview?.blockers.filter((b) => b.severity === "BLOCK") ?? [];
  const warnings = preview?.blockers.filter((b) => b.severity === "WARN") ?? [];
  const confirmationMatches = preview !== null && confirmation === preview.targetLabel;
  const canExecute = confirmationMatches && (!preview?.requiresForce || force) && !executing;

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <PageHeader title={PAGE_TITLE} description={PAGE_DESCRIPTION} className="mb-0" />

      <Card>
        <CardHeader>
          <CardTitle className="text-base">1. اختر العنصر</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <Label>النوع</Label>
              <Select
                value={kind}
                onValueChange={(v) => {
                  setKind(v as PurgeKind);
                  setSelected(null);
                  setQuery("");
                  resetPreview();
                }}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {(Object.keys(KIND_LABELS) as PurgeKind[]).map((k) => (
                    <SelectItem key={k} value={k}>
                      {KIND_LABELS[k]}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label>العنصر</Label>
              {selected ? (
                <div className="flex items-center gap-2 rounded-md border border-border bg-muted px-3 py-2">
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold">{selected.label}</p>
                    {selected.detail && (
                      <p className="truncate text-xs text-muted-foreground">{selected.detail}</p>
                    )}
                  </div>
                  <Button
                    size="sm"
                    variant="ghost"
                    aria-label="تغيير العنصر"
                    onClick={() => {
                      setSelected(null);
                      resetPreview();
                    }}
                  >
                    <X className="h-4 w-4" />
                  </Button>
                </div>
              ) : (
                <div className="relative">
                  <Search className="pointer-events-none absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                  <Input
                    className="ps-9"
                    placeholder={SEARCH_PLACEHOLDERS[kind]}
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                  />
                </div>
              )}
            </div>
          </div>

          {!selected && (
            <div className="max-h-72 overflow-y-auto rounded-md border border-border">
              {searching && options.length === 0 ? (
                <p className="flex items-center gap-2 p-3 text-sm text-muted-foreground">
                  <Loader2 className="h-4 w-4 animate-spin" /> جارٍ البحث…
                </p>
              ) : options.length === 0 ? (
                <p className="p-3 text-sm text-muted-foreground">لا توجد نتائج.</p>
              ) : (
                <ul className="divide-y divide-border">
                  {options.map((o) => (
                    <li key={o.id}>
                      <Button
                        type="button"
                        variant="ghost"
                        className="h-auto w-full justify-start gap-3 rounded-none px-3 py-2 text-start font-normal"
                        onClick={() => {
                          setSelected(o);
                          resetPreview();
                        }}
                      >
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-sm font-medium">{o.label}</p>
                          <p className="truncate text-xs text-muted-foreground">{o.detail}</p>
                        </div>
                        {o.inactive && <Badge variant="outline">موقوف</Badge>}
                        <Badge variant="neutral">{o.tag}</Badge>
                      </Button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}
          <p className="text-xs text-muted-foreground">{KIND_HINTS[kind]}</p>

          <div className="space-y-2">
            <Label>طريقة الحذف</Label>
            <Select
              value={mode}
              onValueChange={(v) => {
                setMode(v as PurgeMode);
                resetPreview();
              }}
            >
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="ANONYMIZE">
                  إخفاء الهوية — يبقى السجل المالي كاملًا
                </SelectItem>
                <SelectItem value="PURGE">حذف نهائي — لا يبقى أي أثر</SelectItem>
              </SelectContent>
            </Select>
            <p className="text-xs text-muted-foreground">
              {mode === "ANONYMIZE"
                ? "تُمسَح البيانات الشخصية ويُغلَق الحساب، وتبقى الفواتير والعمولات ودفتر الحساب كما هي."
                : "يُحذف كل شيء نهائيًا. تُحفَظ نسخة JSON كاملة قبل الحذف يمكن تنزيلها بعدها."}
            </p>
          </div>

          <Button onClick={handlePreview} disabled={previewing} variant="outline">
            {previewing ? (
              <Loader2 className="me-2 h-4 w-4 animate-spin" />
            ) : (
              <Search className="me-2 h-4 w-4" />
            )}
            احسب أثر العملية
          </Button>
        </CardContent>
      </Card>

      {preview && (
        <Card className="border-destructive/40">
          <CardHeader>
            <CardTitle className="text-base">
              2. أثر العملية على «{preview.targetLabel}»
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-5">
            {Object.keys(preview.counts).length === 0 ? (
              <p className="text-sm text-muted-foreground">لا توجد بيانات مرتبطة.</p>
            ) : (
              <CountGrid counts={preview.counts} />
            )}

            {blocking.length > 0 && (
              <div className="space-y-2 rounded-md border border-destructive/50 bg-destructive-soft p-3">
                <p className="flex items-center gap-2 text-sm font-semibold text-destructive">
                  <AlertTriangle className="h-4 w-4" />
                  أسباب تمنع الحذف
                </p>
                <ul className="space-y-1 text-sm">
                  {blocking.map((b) => (
                    <li key={b.code}>• {b.messageAr}</li>
                  ))}
                </ul>
                <p className="text-xs text-muted-foreground">
                  الأفضل تسوية هذه النقاط من شاشاتها أولًا. التجاوز يحذف البيانات دون أي تسوية
                  مالية أو إرجاع للمخزون.
                </p>
                <label className="flex items-center gap-2 pt-1 text-sm">
                  <Checkbox checked={force} onCheckedChange={(v) => setForce(v === true)} />
                  أفهم ذلك، ونفّذ العملية رغم هذه الأسباب
                </label>
              </div>
            )}

            {warnings.length > 0 && (
              <ul className="space-y-1 rounded-md border border-warning/40 bg-warning-soft p-3 text-sm">
                {warnings.map((b) => (
                  <li key={b.code}>• {b.messageAr}</li>
                ))}
              </ul>
            )}

            <div className="space-y-2">
              <Label>
                للتأكيد، اكتب <span className="font-mono font-semibold">{preview.targetLabel}</span>
              </Label>
              <Input
                value={confirmation}
                onChange={(e) => setConfirmation(e.target.value)}
                placeholder={preview.targetLabel}
              />
            </div>

            <Button
              variant={mode === "PURGE" ? "destructive" : "default"}
              disabled={!canExecute}
              onClick={handleExecute}
            >
              {executing && <Loader2 className="me-2 h-4 w-4 animate-spin" />}
              {mode === "PURGE" ? "احذف نهائيًا" : "أخفِ الهوية"}
            </Button>
          </CardContent>
        </Card>
      )}

      {result && (
        <Card className="border-success/40">
          <CardHeader>
            <CardTitle className="text-base">تمت العملية على «{result.targetLabel}»</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <CountGrid counts={result.counts} />
            {result.archiveAvailable && (
              <Button
                variant="outline"
                onClick={() => downloadArchive(result.auditId, result.targetLabel)}
              >
                <Download className="me-2 h-4 w-4" />
                نزّل النسخة المحفوظة (JSON)
              </Button>
            )}
          </CardContent>
        </Card>
      )}

      <Card>
        <CardHeader>
          <CardTitle className="text-base">سجل العمليات</CardTitle>
        </CardHeader>
        <CardContent>
          <ResponsiveTable
            data={audits}
            getRowKey={(a) => a.id}
            empty={<EmptyState compact icon={<ShieldX />} title="لم تُنفَّذ أي عملية حذف بعد" />}
            columns={[
              {
                key: "target",
                header: "العنصر",
                cell: (a) => <span className="font-medium">{a.targetLabel}</span>,
                mobile: "title",
              },
              {
                key: "mode",
                header: "العملية",
                cell: (a) => (
                  <span className="inline-flex flex-wrap gap-1">
                    <Badge variant={a.mode === "PURGE" ? "danger" : "neutral"}>
                      {a.mode === "PURGE" ? "حذف نهائي" : "إخفاء هوية"}
                    </Badge>
                    {a.forced && <Badge variant="outline">تم التجاوز</Badge>}
                  </span>
                ),
                mobile: "badge",
              },
              { key: "kind", header: "النوع", cell: (a) => KIND_LABELS[a.targetKind], mobile: "subtitle" },
              {
                key: "by",
                header: "بواسطة",
                cell: (a) => <bdi dir="ltr">{a.performedByEmail}</bdi>,
              },
              { key: "date", header: "التاريخ", cell: (a) => <DateText value={a.createdAt} withTime /> },
              {
                key: "archive",
                header: <span className="sr-only">النسخة المحفوظة</span>,
                className: "text-end",
                cell: (a) =>
                  a.mode === "PURGE" ? (
                    <Button
                      size="sm"
                      variant="ghost"
                      aria-label={`تنزيل النسخة المحفوظة لـ ${a.targetLabel}`}
                      onClick={() => downloadArchive(a.id, a.targetLabel)}
                    >
                      <Download className="h-4 w-4" />
                    </Button>
                  ) : null,
              },
            ]}
          />
        </CardContent>
      </Card>
    </div>
  );
}
