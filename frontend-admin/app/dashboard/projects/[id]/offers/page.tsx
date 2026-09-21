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
// first-paint fallback before that fetch resolves.
const DEFAULT_MIN_MARGIN_PERCENT = 10;
const MIN_MARGIN_SETTING_KEY = "project_quote_min_margin_percent";

function getErrorMessage(err: unknown, fallback: string): string {
  if (
    err &&
    typeof err === "object" &&
    "message" in err &&
    typeof (err as { message?: unknown }).message === "string"
  ) {
    return (err as { message: string }).message;
  }
  return fallback;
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

  const [selectedOfferId, setSelectedOfferId] = useState<string | null>(null);
  const [expandedOfferId, setExpandedOfferId] = useState<string | null>(null);
  const [customerPrice, setCustomerPrice] = useState<number>(0);
  const [deliveryDays, setDeliveryDays] = useState<number>(0);
  const [note, setNote] = useState("");
  const [confirmLowMargin, setConfirmLowMargin] = useState(false);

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
      const [offersRes, projectRes, settingsRes] = await Promise.all([
        apiClient.getProjectOffers(projectId),
        apiClient.get(`/admin/projects/${projectId}`),
        apiClient.getSystemSettings().catch(() => null),
      ]);
      setOffers(offersRes);
      setProjectName(projectRes.name);
      setProjectStatus(projectRes.status);
      setQuotes(projectRes.quotes ?? []);

      if (settingsRes) {
        const flat = Object.values(settingsRes).flat() as Array<{ key: string; value: string }>;
        const floorSetting = flat.find((s) => s.key === MIN_MARGIN_SETTING_KEY);
        if (floorSetting) {
          const parsed = parseFloat(floorSetting.value);
          if (Number.isFinite(parsed)) setMarginFloor(parsed);
        }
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
    // Intentionally keyed on the offer id only: re-priming must fire once per
    // selection, not on every render of the (new) selectedOffer object.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedOffer?.id]);

  const cost = selectedOffer ? Number(selectedOffer.supplierTotalPrice) : 0;
  const marginPercent = cost > 0 ? ((customerPrice - cost) / cost) * 100 : 0;
  const belowCost = selectedOffer != null && customerPrice < cost;
  const belowFloor = !belowCost && selectedOffer != null && marginPercent < marginFloor;

  const blockedReason = belowCost
    ? "سعر العميل أقل من تكلفة المورد"
    : belowFloor && !confirmLowMargin
      ? `الهامش ${marginPercent.toFixed(1)}% أقل من الحد الأدنى ${marginFloor}%`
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
      toast.success("تم نشر عرض السعر للعميل");
      await load();
    } catch (err: unknown) {
      toast.error(getErrorMessage(err, "تعذر نشر عرض السعر"));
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
            <h1 className="text-2xl font-bold">مراجعة العروض ونشر عرض السعر</h1>
            {projectName && (
              <p className="text-sm text-muted-foreground">{projectName}</p>
            )}
          </div>
        </div>
        <Button
          variant="outline"
          size="sm"
          onClick={handleRegenerate}
          disabled={regenerating}
        >
          {regenerating ? <ButtonLoading /> : <Sparkles className="h-4 w-4 me-2" />}
          إعادة توليد العروض
        </Button>
      </div>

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
                تأكد من تأكيد قائمة المكونات، ثم أعد توليد العروض.
              </p>
            </div>
            <Button onClick={handleRegenerate} disabled={regenerating}>
              {regenerating ? <ButtonLoading /> : <Sparkles className="h-4 w-4 me-2" />}
              إعادة توليد العروض
            </Button>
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

      {selectedOffer && (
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
              <div className="rounded-lg border border-green-300 bg-green-50 dark:bg-green-950 p-4 space-y-3">
                <div className="flex items-center gap-2 text-green-700 dark:text-green-300 font-semibold">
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
                      value={customerPrice}
                      onChange={(e) => setCustomerPrice(Number(e.target.value))}
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="deliveryDays">مدة التوريد (أيام)</Label>
                    <Input
                      id="deliveryDays"
                      type="number"
                      min={0}
                      value={deliveryDays}
                      onChange={(e) => setDeliveryDays(Number(e.target.value))}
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

                <div className="flex items-center gap-2 text-sm">
                  <span className="text-muted-foreground">الهامش الحالي:</span>
                  <Badge variant={belowCost || belowFloor ? "destructive" : "outline"}>
                    {marginPercent.toFixed(1)}%
                  </Badge>
                  <span className="text-xs text-muted-foreground">
                    (الحد الأدنى {marginFloor}%)
                  </span>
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

      {projectStatus === "ORDERED" && (
        <p className="text-sm text-muted-foreground">
          هذا المشروع تم ترسيته بالفعل — لا يمكن نشر عرض سعر جديد.
        </p>
      )}
    </div>
  );
}
