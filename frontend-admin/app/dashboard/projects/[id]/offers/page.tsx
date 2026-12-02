"use client";

import { Fragment, useEffect, useMemo, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import Link from "next/link";
import { toast } from "react-hot-toast";
import {
  ArrowLeft,
  Building2,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  FileText,
  Package,
  Sparkles,
  Truck,
} from "lucide-react";

import { apiClient } from "@/lib/api/client";
import { formatCurrency, formatDate } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";
import { ButtonLoading } from "@/components/ui/loading";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import type { AdminProjectOffer, AdminProjectQuote } from "@/lib/types";

// Mirrors project_quote_min_margin_percent's default — overwritten below by
// GET /admin/settings the moment it loads, so this only matters as the
// first-paint fallback before that fetch resolves, or if that fetch fails.
const DEFAULT_MIN_MARGIN_PERCENT = 10;
const MIN_MARGIN_SETTING_KEY = "project_quote_min_margin_percent";

// Machine-readable codes ProjectQuotesService.publish() puts on its 400s
// (backend/src/projects/project-quotes.service.ts) — key UI behaviour on
// these, never on the Arabic sentence, which can change wording freely.
const QUOTE_MARGIN_BELOW_FLOOR_CODE = "QUOTE_MARGIN_BELOW_FLOOR";
const QUOTE_OFFER_STALE_CODE = "QUOTE_OFFER_STALE";

/** Same [0, 100] clamp project-quotes.service.ts applies server-side. */
function clampMarginFloor(value: number): number {
  return Math.min(100, Math.max(0, value));
}

interface AdminApiError {
  message?: string;
  response?: {
    data?: {
      code?: string;
      floor?: number;
      margin?: number;
      message?: string;
    };
  };
}

function asAdminApiError(err: unknown): AdminApiError {
  return err && typeof err === "object" ? (err as AdminApiError) : {};
}

function getErrorMessage(err: unknown, fallback: string): string {
  const message = asAdminApiError(err).message;
  return typeof message === "string" && message ? message : fallback;
}

/** The server's machine-readable error code, when the response carries one. */
function getErrorCode(err: unknown): string | undefined {
  return asAdminApiError(err).response?.data?.code;
}

function offerLabel(offer: AdminProjectOffer) {
  if (offer.supplier?.companyName) return offer.supplier.companyName;
  if (offer.type === "COMPOSITE") {
    return `عرض مركّب (${offer.supplierCount} موردين)`;
  }
  return "مورد غير معروف";
}

const statusLabel: Record<string, string> = {
  PUBLISHED: "منشور",
  ACCEPTED: "مقبول من العميل",
  REJECTED: "مرفوض من العميل",
  SUPERSEDED: "تم استبداله",
};

const statusVariant: Record<string, "default" | "secondary" | "destructive" | "outline"> = {
  PUBLISHED: "default",
  ACCEPTED: "default",
  REJECTED: "destructive",
  SUPERSEDED: "secondary",
};

/**
 * Montra-managed awarding is retired (backend/src/projects/managed-awarding.ts,
 * docs/BOM_TOOL.md): regenerating offers and publishing a quotation answer
 * 410. This page stays as a read-only history view of earlier offers/quotes.
 */
const MANAGED_AWARDING_RETIRED = true;

export default function AdminProjectOffersPage() {
  const params = useParams();
  const router = useRouter();
  const projectId = params.id as string;

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [offers, setOffers] = useState<AdminProjectOffer[]>([]);
  const [projectName, setProjectName] = useState<string>("");
  const [projectStatus, setProjectStatus] = useState<string>("");
  const [quotes, setQuotes] = useState<AdminProjectQuote[]>([]);
  const [marginFloor, setMarginFloor] = useState<number>(DEFAULT_MIN_MARGIN_PERCENT);
  // True only when GET /admin/settings itself failed (network/permission) —
  // never when the setting simply hasn't been configured yet (that's a
  // legitimate state; the default mirrors the server's own fallback).
  const [marginFloorLoadFailed, setMarginFloorLoadFailed] = useState(false);

  const [selectedOfferId, setSelectedOfferId] = useState<string | null>(null);
  const [expandedOfferId, setExpandedOfferId] = useState<string | null>(null);
  const [customerPrice, setCustomerPrice] = useState<number>(0);
  const [deliveryDays, setDeliveryDays] = useState<number>(0);
  const [note, setNote] = useState("");
  const [confirmLowMargin, setConfirmLowMargin] = useState(false);
  // Forced true once the server itself has refused a publish for a
  // below-floor margin (QUOTE_MARGIN_BELOW_FLOOR) — keeps the confirmation
  // checkbox visible even if the client's own (possibly stale) floor
  // disagrees, so the admin always has a path to confirm and resubmit.
  const [lowMarginConfirmRequired, setLowMarginConfirmRequired] = useState(false);
  const [serverMarginMessage, setServerMarginMessage] = useState<string | null>(null);

  const [regenerating, setRegenerating] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [publishedQuote, setPublishedQuote] = useState<AdminProjectQuote | null>(null);

  const selectedOffer = useMemo(
    () => offers.find((o) => o.id === selectedOfferId) ?? null,
    [offers, selectedOfferId]
  );

  const load = async () => {
    setLoading(true);
    setError(null);
    try {
      const [offersRes, projectRes, settingsResult] = await Promise.all([
        apiClient.getProjectOffers(projectId),
        apiClient.get(`/admin/projects/${projectId}`),
        // Settled separately: the offers screen must still work if the
        // settings fetch fails — it just can't trust its own floor then.
        apiClient.getSystemSettings().then(
          (data) => ({ ok: true as const, data }),
          () => ({ ok: false as const })
        ),
      ]);
      setOffers(offersRes);
      setProjectName(projectRes.name);
      setProjectStatus(projectRes.status);
      setQuotes(projectRes.quotes ?? []);

      if (settingsResult.ok) {
        setMarginFloorLoadFailed(false);
        const flat = Object.values(settingsResult.data).flat() as Array<{ key: string; value: string }>;
        const floorSetting = flat.find((s) => s.key === MIN_MARGIN_SETTING_KEY);
        if (floorSetting) {
          const parsed = parseFloat(floorSetting.value);
          // Mirrors ProjectQuotesService.minMarginPercent(): an invalid value
          // silently falls back to the default rather than blocking the
          // screen, and a valid one is clamped to [0, 100].
          if (Number.isFinite(parsed)) setMarginFloor(clampMarginFloor(parsed));
        }
      } else {
        // Fetch itself failed (network/permission) — keep the last known
        // floor (or the default) but say so, instead of presenting it as
        // trustworthy. The server re-checks the real floor on publish
        // regardless.
        setMarginFloorLoadFailed(true);
      }
    } catch (err: unknown) {
      console.error("Failed to load project offers:", err);
      setError(getErrorMessage(err, "تعذر تحميل العروض"));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (projectId) load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [projectId]);

  // Re-prime the form whenever the admin selects a different offer.
  useEffect(() => {
    if (!selectedOffer) return;
    setCustomerPrice(Number(selectedOffer.totalPrice));
    setDeliveryDays(selectedOffer.deliveryEstimateDays);
    setConfirmLowMargin(false);
    setPublishedQuote(null);
    setLowMarginConfirmRequired(false);
    setServerMarginMessage(null);
    // Intentionally keyed on the offer id only: re-priming must fire once per
    // selection, not on every render of the (new) selectedOffer object.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedOffer?.id]);

  const cost = selectedOffer ? Number(selectedOffer.supplierTotalPrice) : 0;
  // Mirrors ProjectQuotesService.publish() exactly: a zero-cost offer reads
  // as a 100% margin (never divides by zero, never reads as "0%").
  const marginPercent = cost > 0 ? ((customerPrice - cost) / cost) * 100 : 100;
  const belowCost = selectedOffer != null && customerPrice < cost;
  // Once the server itself has refused this offer/price for a below-floor
  // margin, treat it as below-floor even if the client's own (possibly
  // stale or unloaded) floor disagrees — lowMarginConfirmRequired is reset
  // the moment the admin picks a different offer or edits the price.
  const belowFloor =
    !belowCost && selectedOffer != null && (marginPercent < marginFloor || lowMarginConfirmRequired);

  const blockedReason = belowCost
    ? "سعر العميل أقل من تكلفة المورد"
    : belowFloor && !confirmLowMargin
      ? (serverMarginMessage ?? `الهامش ${marginPercent.toFixed(1)}% أقل من الحد الأدنى ${marginFloor}%`)
      : null;

  const canPublish =
    selectedOffer != null && deliveryDays >= 0 && customerPrice > 0 && blockedReason === null;

  const handleRegenerate = async () => {
    setRegenerating(true);
    try {
      await apiClient.regenerateProjectOffers(projectId);
      toast.success("تم إعادة توليد العروض");
      setSelectedOfferId(null);
      await load();
    } catch (err: unknown) {
      toast.error(getErrorMessage(err, "تعذر إعادة توليد العروض"));
    } finally {
      setRegenerating(false);
    }
  };

  const handlePublish = async () => {
    if (!selectedOffer) return;
    setPublishing(true);
    try {
      const quote = await apiClient.publishProjectQuote(projectId, {
        offerId: selectedOffer.id,
        customerPrice,
        deliveryDays,
        note: note.trim() ? note.trim() : undefined,
        // Only ever sent when the admin has explicitly ticked the box.
        ...(belowFloor && confirmLowMargin ? { confirmLowMargin: true } : {}),
      });
      setPublishedQuote(quote);
      // The acknowledgement was for the price/margin just published — it
      // must not silently carry forward to whatever the admin does next.
      setConfirmLowMargin(false);
      setLowMarginConfirmRequired(false);
      setServerMarginMessage(null);
      toast.success("تم نشر عرض السعر للعميل");
      await load();
    } catch (err: unknown) {
      const code = getErrorCode(err);
      if (code === QUOTE_MARGIN_BELOW_FLOOR_CODE) {
        // The server is authoritative and just refused: adopt its floor,
        // force the confirmation checkbox into view (even if our own floor
        // said this price was fine), and let the admin explicitly confirm
        // and resubmit — the message shown is the server's own sentence,
        // not a re-derivation of it.
        const data = asAdminApiError(err).response?.data;
        if (typeof data?.floor === "number") setMarginFloor(clampMarginFloor(data.floor));
        setLowMarginConfirmRequired(true);
        setServerMarginMessage(getErrorMessage(err, "الهامش أقل من الحد الأدنى — أكّد النشر"));
        toast.error(getErrorMessage(err, "الهامش أقل من الحد الأدنى — أكّد النشر ثم أعد النشر"));
      } else if (code === QUOTE_OFFER_STALE_CODE) {
        // The offer list moved under us (regenerated elsewhere) — refresh
        // and drop the stale selection instead of leaving a dead form up.
        toast.error(getErrorMessage(err, "العرض ده قديم — جارٍ تحديث القائمة"));
        setSelectedOfferId(null);
        await load();
      } else {
        toast.error(getErrorMessage(err, "تعذر نشر عرض السعر"));
      }
    } finally {
      setPublishing(false);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-[400px]">
        <div className="text-center">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary mx-auto"></div>
          <p className="mt-4 text-muted-foreground">جاري التحميل...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="container mx-auto p-6 space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-4">
          <Button
            variant="outline"
            size="sm"
            onClick={() => router.push(`/dashboard/projects/${projectId}`)}
          >
            <ArrowLeft className="h-4 w-4 me-2 rtl:rotate-180" />
            رجوع للمشروع
          </Button>
          <div>
            <h1 className="text-2xl font-bold">
              {MANAGED_AWARDING_RETIRED ? "سجل العروض (للاطلاع فقط)" : "مراجعة العروض ونشر عرض السعر"}
            </h1>
            {projectName && (
              <p className="text-sm text-muted-foreground">{projectName}</p>
            )}
          </div>
        </div>
        {!MANAGED_AWARDING_RETIRED && (
        <Button
          variant="outline"
          size="sm"
          onClick={handleRegenerate}
          disabled={regenerating}
        >
          {regenerating ? <ButtonLoading /> : <Sparkles className="h-4 w-4 me-2" />}
          إعادة توليد العروض
        </Button>
        )}
      </div>

      {MANAGED_AWARDING_RETIRED && (
        <Card className="border-muted-foreground/20 bg-muted/40">
          <CardContent className="py-4 text-sm text-muted-foreground">
            أُوقفت ترسية المشاريع عبر مونترا: لم تعد العروض تُولَّد ولا تُنشر عروض الأسعار. أصبحت المشاريع
            أداة مجانية لقوائم المواد يحوّلها العميل إلى مناقصة. تبقى العروض والعروض المنشورة السابقة هنا
            للاطلاع فقط.
          </CardContent>
        </Card>
      )}

      {projectStatus === "ORDERED" && (
        <Card className="border-muted-foreground/20 bg-muted/40">
          <CardContent className="py-4 text-sm text-muted-foreground">
            هذا المشروع تم ترسيته بالفعل — لا يمكن نشر عرض سعر جديد. العروض ما زالت معروضة
            للاطلاع فقط.
          </CardContent>
        </Card>
      )}

      {error && (
        <Card className="border-destructive/40">
          <CardContent className="py-8 text-center space-y-3">
            <p className="text-destructive font-medium">{error}</p>
            <Button variant="outline" onClick={load}>
              إعادة المحاولة
            </Button>
          </CardContent>
        </Card>
      )}

      {!error && offers.length === 0 && (
        <Card className="border-dashed">
          <CardContent className="py-12 text-center space-y-4">
            <Package className="h-12 w-12 mx-auto text-muted-foreground" />
            <div>
              <p className="text-lg font-medium mb-1">لا توجد عروض حالية لهذا المشروع</p>
              <p className="text-sm text-muted-foreground">
                {MANAGED_AWARDING_RETIRED
                  ? "لم تُولَّد عروض لهذا المشروع قبل إيقاف الترسية عبر مونترا."
                  : "تأكد من تأكيد قائمة المكونات، ثم أعد توليد العروض."}
              </p>
            </div>
            {!MANAGED_AWARDING_RETIRED && (
            <Button onClick={handleRegenerate} disabled={regenerating}>
              {regenerating ? <ButtonLoading /> : <Sparkles className="h-4 w-4 me-2" />}
              إعادة توليد العروض
            </Button>
            )}
          </CardContent>
        </Card>
      )}

      {!error && offers.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <FileText className="h-5 w-5" />
              العروض الداخلية ({offers.length})
            </CardTitle>
            <CardDescription>
              اختر عرض المورد الأنسب، ثم اضبط سعر العميل ومدة التوريد قبل النشر.
            </CardDescription>
          </CardHeader>
          <CardContent className="p-0">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="w-10"></TableHead>
                  <TableHead>الترتيب</TableHead>
                  <TableHead>المورد</TableHead>
                  <TableHead>التغطية</TableHead>
                  <TableHead>مدة التوريد</TableHead>
                  <TableHead>تكلفة المورد</TableHead>
                  <TableHead>سعر العميل المقترح</TableHead>
                  <TableHead>الهامش المقترح</TableHead>
                  <TableHead></TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {offers.map((offer) => {
                  const isSelected = offer.id === selectedOfferId;
                  const isExpanded = offer.id === expandedOfferId;
                  return (
                    <Fragment key={offer.id}>
                      <TableRow
                        className={isSelected ? "bg-primary/5" : "cursor-pointer"}
                        onClick={() => setSelectedOfferId(offer.id)}
                      >
                        <TableCell>
                          <input
                            type="radio"
                            name="selected-offer"
                            checked={isSelected}
                            onChange={() => setSelectedOfferId(offer.id)}
                            className="size-4 accent-primary"
                            aria-label={`اختيار عرض ${offerLabel(offer)}`}
                          />
                        </TableCell>
                        <TableCell>
                          <Badge variant={offer.rank === 1 ? "default" : "secondary"}>
                            #{offer.rank}
                          </Badge>
                        </TableCell>
                        <TableCell>
                          <div className="flex items-center gap-2">
                            {offer.type === "COMPOSITE" && (
                              <Building2 className="h-4 w-4 text-muted-foreground" />
                            )}
                            <span className="font-medium">{offerLabel(offer)}</span>
                          </div>
                        </TableCell>
                        <TableCell>{(offer.coverageRatio * 100).toFixed(0)}%</TableCell>
                        <TableCell>
                          <span className="flex items-center gap-1">
                            <Truck className="h-3.5 w-3.5 text-muted-foreground" />
                            {offer.deliveryEstimateDays} يوم
                          </span>
                        </TableCell>
                        <TableCell>{formatCurrency(Number(offer.supplierTotalPrice))}</TableCell>
                        <TableCell className="font-semibold">
                          {formatCurrency(Number(offer.totalPrice))}
                        </TableCell>
                        <TableCell>
                          <Badge variant={offer.suggestedMarginPercent < marginFloor ? "destructive" : "outline"}>
                            {offer.suggestedMarginPercent.toFixed(1)}%
                          </Badge>
                        </TableCell>
                        <TableCell>
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={(e) => {
                              e.stopPropagation();
                              setExpandedOfferId(isExpanded ? null : offer.id);
                            }}
                          >
                            {isExpanded ? (
                              <ChevronUp className="h-4 w-4" />
                            ) : (
                              <ChevronDown className="h-4 w-4" />
                            )}
                          </Button>
                        </TableCell>
                      </TableRow>
                      {isExpanded && (
                        <TableRow>
                          <TableCell colSpan={9} className="bg-muted/30 p-0">
                            <div className="p-4">
                              <table className="w-full text-sm">
                                <thead className="text-xs uppercase tracking-wide text-muted-foreground">
                                  <tr>
                                    <th className="px-3 py-2 text-start font-medium">المنتج</th>
                                    <th className="px-3 py-2 text-start font-medium">الفئة</th>
                                    {offer.type === "COMPOSITE" && (
                                      <th className="px-3 py-2 text-start font-medium">المورد</th>
                                    )}
                                    <th className="px-3 py-2 text-end font-medium">الكمية</th>
                                    <th className="px-3 py-2 text-end font-medium">تكلفة الوحدة</th>
                                    <th className="px-3 py-2 text-end font-medium">سعر الوحدة للعميل</th>
                                    <th className="px-3 py-2 text-end font-medium">إجمالي التكلفة</th>
                                    <th className="px-3 py-2 text-end font-medium">إجمالي سعر العميل</th>
                                  </tr>
                                </thead>
                                <tbody className="divide-y divide-border">
                                  {offer.items.map((item) => (
                                    <tr key={item.id}>
                                      <td className="px-3 py-2">
                                        {item.item?.name || item.bomItem?.productRole || "منتج"}
                                      </td>
                                      <td className="px-3 py-2 text-muted-foreground">
                                        {item.item?.category?.name || item.bomItem?.category || "-"}
                                      </td>
                                      {offer.type === "COMPOSITE" && (
                                        <td className="px-3 py-2">
                                          {item.supplier?.companyName || "-"}
                                        </td>
                                      )}
                                      <td className="px-3 py-2 text-end">
                                        {item.quantity} {item.bomItem?.unit || "PCS"}
                                      </td>
                                      <td className="px-3 py-2 text-end">
                                        {formatCurrency(Number(item.supplierUnitPrice))}
                                      </td>
                                      <td className="px-3 py-2 text-end">
                                        {formatCurrency(Number(item.unitPrice))}
                                      </td>
                                      <td className="px-3 py-2 text-end">
                                        {formatCurrency(Number(item.supplierTotalPrice))}
                                      </td>
                                      <td className="px-3 py-2 text-end font-semibold">
                                        {formatCurrency(Number(item.totalPrice))}
                                      </td>
                                    </tr>
                                  ))}
                                </tbody>
                              </table>
                            </div>
                          </TableCell>
                        </TableRow>
                      )}
                    </Fragment>
                  );
                })}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      )}

      {!MANAGED_AWARDING_RETIRED && selectedOffer && projectStatus !== "ORDERED" && (
        <Card className="border-primary/30">
          <CardHeader>
            <CardTitle>نشر عرض السعر</CardTitle>
            <CardDescription>
              العرض المختار: {offerLabel(selectedOffer)} — تكلفة المورد{" "}
              {formatCurrency(cost)}
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-5">
            {publishedQuote ? (
              <div className="rounded-lg border border-primary/30 bg-primary/5 p-4 space-y-3">
                <div className="flex items-center gap-2 text-primary font-semibold">
                  <CheckCircle2 className="h-5 w-5" />
                  تم نشر عرض السعر بنجاح
                </div>
                <div className="text-sm text-muted-foreground">
                  سعر العميل: {formatCurrency(Number(publishedQuote.customerPrice))} — مدة
                  التوريد: {publishedQuote.deliveryDays} يوم
                </div>
                <Link href={`/dashboard/projects/${projectId}`}>
                  <Button variant="outline" size="sm">
                    العودة إلى المشروع
                  </Button>
                </Link>
              </div>
            ) : (
              <>
                <div className="grid gap-4 md:grid-cols-2">
                  <div className="space-y-2">
                    <Label htmlFor="customerPrice">سعر العميل (ج.م)</Label>
                    <Input
                      id="customerPrice"
                      type="number"
                      min={0}
                      step="0.01"
                      value={customerPrice}
                      onChange={(e) => {
                        setCustomerPrice(Number(e.target.value));
                        // The old refusal — and any tick in the confirm box —
                        // applied to the old price. A fresh edit means a
                        // fresh margin, so it needs a fresh acknowledgement:
                        // clear the confirmation along with the stale server
                        // refusal state, and only a fresh publish attempt
                        // gets to ask the server again.
                        setConfirmLowMargin(false);
                        setLowMarginConfirmRequired(false);
                        setServerMarginMessage(null);
                      }}
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="deliveryDays">مدة التوريد (أيام)</Label>
                    <Input
                      id="deliveryDays"
                      type="number"
                      min={0}
                      step={1}
                      value={deliveryDays}
                      onChange={(e) => {
                        const rounded = Math.round(Number(e.target.value));
                        setDeliveryDays(Number.isFinite(rounded) ? Math.max(0, rounded) : 0);
                      }}
                    />
                  </div>
                </div>

                <div className="space-y-2">
                  <Label htmlFor="note">ملاحظة داخلية (اختياري)</Label>
                  <Textarea
                    id="note"
                    value={note}
                    onChange={(e) => setNote(e.target.value)}
                    placeholder="ملاحظة تظهر للإدارة فقط، ولا تُعرض للعميل"
                  />
                </div>

                <div className="flex flex-wrap items-center gap-2 text-sm">
                  <span className="text-muted-foreground">الهامش الحالي:</span>
                  <Badge variant={belowCost || belowFloor ? "destructive" : "outline"}>
                    {marginPercent.toFixed(1)}%
                  </Badge>
                  <span className="text-xs text-muted-foreground">
                    (الحد الأدنى {marginFloor}%)
                  </span>
                  {marginFloorLoadFailed && (
                    <span className="text-xs text-amber-600">
                      تعذر تحميل الحد الأدنى من الإعدادات — هذه قيمة افتراضية، والخادم هو
                      الفيصل عند النشر
                    </span>
                  )}
                </div>

                {blockedReason && (
                  <p className="text-sm text-destructive font-medium">{blockedReason}</p>
                )}

                {belowFloor && (
                  <div className="flex items-center gap-2">
                    <Checkbox
                      id="confirmLowMargin"
                      checked={confirmLowMargin}
                      onCheckedChange={(checked) => setConfirmLowMargin(checked === true)}
                    />
                    <Label htmlFor="confirmLowMargin" className="text-sm font-normal">
                      الهامش أقل من الحد الأدنى — أكّد النشر
                    </Label>
                  </div>
                )}

                <Button
                  onClick={handlePublish}
                  disabled={!canPublish || publishing}
                  className="min-w-[200px]"
                >
                  {publishing ? <ButtonLoading /> : null}
                  نشر عرض السعر للعميل
                </Button>
              </>
            )}
          </CardContent>
        </Card>
      )}

      {quotes.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Clock className="h-5 w-5" />
              سجل عروض الأسعار السابقة
            </CardTitle>
            <CardDescription>الأحدث أولًا — يفيد عند إعادة التسعير بعد رفض العميل.</CardDescription>
          </CardHeader>
          <CardContent>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>الحالة</TableHead>
                  <TableHead>سعر العميل</TableHead>
                  <TableHead>تكلفة المورد</TableHead>
                  <TableHead>مدة التوريد</TableHead>
                  <TableHead>سبب الرفض</TableHead>
                  <TableHead>ملاحظة</TableHead>
                  <TableHead>نُشر بواسطة</TableHead>
                  <TableHead>التاريخ</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {quotes.map((q) => (
                  <TableRow key={q.id}>
                    <TableCell>
                      <Badge variant={statusVariant[q.status] ?? "outline"}>
                        {statusLabel[q.status] ?? q.status}
                      </Badge>
                    </TableCell>
                    <TableCell>{formatCurrency(Number(q.customerPrice))}</TableCell>
                    <TableCell>{formatCurrency(Number(q.supplierCost))}</TableCell>
                    <TableCell>{q.deliveryDays} يوم</TableCell>
                    <TableCell className="max-w-[200px] truncate text-destructive">
                      {q.rejectionReason || "-"}
                    </TableCell>
                    <TableCell className="max-w-[200px] truncate text-muted-foreground">
                      {q.note || "-"}
                    </TableCell>
                    <TableCell>{q.publishedBy?.name || "-"}</TableCell>
                    <TableCell className="whitespace-nowrap">{formatDate(q.publishedAt)}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
