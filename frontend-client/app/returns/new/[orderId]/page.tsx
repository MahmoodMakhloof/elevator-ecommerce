"use client";

import { useEffect, useMemo, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import Link from "next/link";
import { apiClient } from "@/lib/api/client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { formatCurrency, formatDate, cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";
import { PageContainer } from "@/components/layout/PageContainer";
import { useI18n } from "@/lib/i18n";
import { toast } from "sonner";
import {
  ChevronRight,
  Loader2,
  AlertCircle,
  Package,
  RotateCcw,
  Info,
  CheckCircle2,
  ShieldCheck,
  Repeat,
  Wallet,
  Search,
  X,
} from "lucide-react";

type ReturnKind = "REFUND_ONLY" | "EXCHANGE";

type LineState = {
  quantity: number;
  /** Which replacement the customer picked for an exchange. Empty until chosen. */
  replacementMode?: "same" | "other";
  exchangeItemId?: string;
  exchangeItemName?: string;
};

type CatalogItem = {
  id: string;
  name?: string | null;
  nameAr?: string | null;
};

/**
 * Turns a backend rejection into plain Egyptian Arabic. The API answers in
 * English (and sometimes with an array of validation strings), which is not
 * something a storefront customer should ever read.
 */
function friendlyError(error: any, locale: string): string {
  const raw = error?.response?.data?.message;
  const message = Array.isArray(raw) ? raw.join(" • ") : typeof raw === "string" ? raw : "";
  const ar = (text: string, fallback: string) => (locale === "ar" ? text : fallback);

  if (/delivered orders/i.test(message))
    return ar("لا يمكن طلب الإرجاع إلا بعد تسليم الطلب.", "Returns are only possible after the order is delivered.");
  if (/paid orders/i.test(message))
    return ar("لا يمكن طلب الإرجاع إلا للطلبات المدفوعة.", "Returns are only possible for paid orders.");
  if (/Return window has expired/i.test(message))
    return ar("انتهت مهلة الإرجاع المسموح بها لهذا الطلب.", "The return window for this order has expired.");
  if (/exceeds remaining returnable quantity/i.test(message))
    return ar(
      "الكمية التي اخترتها أكبر من الكمية المتاحة للإرجاع (ربما يوجد طلب إرجاع سابق على نفس الصنف).",
      "The quantity you chose is more than what is still returnable (an earlier request may already cover it)."
    );
  if (/does not belong to you/i.test(message))
    return ar("هذا الطلب غير مسجّل باسمك.", "This order is not yours.");
  if (/Exchange quantity is required/i.test(message))
    return ar("لازم تحدد كمية الصنف البديل.", "A replacement quantity is required.");
  if (/no subOrders|not associated with any SubOrder/i.test(message))
    return ar(
      "لا نستطيع إكمال طلب الإرجاع لهذا المنتج الآن — تواصل معنا وسنحلّها معك.",
      "We can't process this item right now — contact us and we'll sort it out."
    );
  if (/Replacement item .* not found|not available/i.test(message))
    return ar("الصنف البديل الذي اخترته غير متاح الآن.", "The replacement you picked is not available.");
  return ar("حدثت مشكلة أثناء إرسال الطلب. حاول مرة أخرى من فضلك.", "Something went wrong while submitting. Please try again.");
}

export default function CreateReturnPage() {
  const params = useParams<{ orderId: string }>();
  const router = useRouter();
  const { t, locale } = useI18n();
  const L = (ar: string, en: string) => (locale === "ar" ? ar : en);

  const [order, setOrder] = useState<any>(null);
  const [items, setItems] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [reason, setReason] = useState("");
  const [returnKind, setReturnKind] = useState<ReturnKind | "">("");
  const [selectedItems, setSelectedItems] = useState<Record<string, LineState>>({});

  useEffect(() => {
    const loadOrder = async () => {
      setLoading(true);
      try {
        const orderData = await apiClient.getOrder(params.orderId);
        setOrder(orderData);

        const orderItems = orderData.items || orderData.orderItems || [];
        setItems(orderItems);

        // Initialize selected items
        const initial: Record<string, LineState> = {};
        orderItems.forEach((item: any) => {
          initial[item.id] = { quantity: item.quantity };
        });
        setSelectedItems(initial);
      } catch (error) {
        console.error("Error loading order:", error);
        toast.error(L("فشل تحميل الطلب", "Failed to load order"));
        router.push("/orders");
      } finally {
        setLoading(false);
      }
    };
    loadOrder();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [params.orderId, router]);

  const handleItemToggle = (itemId: string, checked: boolean) => {
    if (checked) {
      const item = items.find((i) => i.id === itemId);
      setSelectedItems((prev) => ({
        ...prev,
        [itemId]: { quantity: item?.quantity || 1 },
      }));
    } else {
      setSelectedItems((prev) => {
        const next = { ...prev };
        delete next[itemId];
        return next;
      });
    }
  };

  const handleQuantityChange = (itemId: string, quantity: number) => {
    const item = items.find((i) => i.id === itemId);
    const maxQuantity = item?.quantity || 1;
    const validQuantity = Math.max(1, Math.min(quantity, maxQuantity));
    setSelectedItems((prev) => ({
      ...prev,
      [itemId]: { ...prev[itemId], quantity: validQuantity },
    }));
  };

  const setReplacement = (orderItemId: string, patch: Partial<LineState>) => {
    setSelectedItems((prev) => ({
      ...prev,
      [orderItemId]: { ...prev[orderItemId], ...patch },
    }));
  };

  const selectedEntries = useMemo(() => Object.entries(selectedItems), [selectedItems]);
  const selectedCount = selectedEntries.length;

  /** An exchange line is only complete once a replacement has actually been picked. */
  const resolveExchangeItemId = (orderItemId: string, line: LineState): string | undefined => {
    if (line.replacementMode === "other") return line.exchangeItemId;
    if (line.replacementMode === "same") {
      const orderItem = items.find((i: any) => i.id === orderItemId);
      return orderItem?.item?.id || orderItem?.itemId;
    }
    return undefined;
  };

  const missingReplacement =
    returnKind === "EXCHANGE" &&
    selectedEntries.some(([orderItemId, line]) => !resolveExchangeItemId(orderItemId, line));

  const canSubmit =
    !!returnKind && !!reason.trim() && selectedCount > 0 && !missingReplacement && !submitting;

  const handleSubmit = async () => {
    if (!returnKind) {
      toast.error(L("اختر نوع الطلب أولًا: استرداد المبلغ أو استبدال.", "Pick a request type first: refund or exchange."));
      return;
    }
    if (!reason.trim()) {
      toast.error(
        returnKind === "REFUND_ONLY"
          ? L("اكتب سبب الاسترداد من فضلك.", "Please tell us why you want a refund.")
          : L("اكتب سبب الاستبدال من فضلك.", "Please tell us why you want an exchange.")
      );
      return;
    }
    if (selectedCount === 0) {
      toast.error(L("اختر صنفًا واحدًا على الأقل.", "Please select at least one item."));
      return;
    }
    if (missingReplacement) {
      toast.error(L("لازم تختار الصنف البديل لكل صنف في الاستبدال.", "Pick a replacement for every item you're exchanging."));
      return;
    }

    const selectedItemsList = selectedEntries
      .filter(([, data]) => data.quantity > 0)
      .map(([orderItemId, data]) => {
        if (returnKind === "REFUND_ONLY") {
          // Money back: no exchange line at all, so the backend types the
          // request REFUND_ONLY and reverses the commission on completion.
          return { orderItemId, quantity: data.quantity };
        }
        return {
          orderItemId,
          quantity: data.quantity,
          exchangeItemId: resolveExchangeItemId(orderItemId, data),
          exchangeQuantity: data.quantity,
        };
      });

    setSubmitting(true);
    try {
      await apiClient.createReturnRequest({
        orderId: params.orderId,
        reason,
        isShippingError: false,
        items: selectedItemsList,
      });
      toast.success(
        returnKind === "REFUND_ONLY"
          ? L("تم إرسال طلب استرداد المبلغ.", "Refund request submitted.")
          : L("تم إرسال طلب الاستبدال.", "Exchange request submitted.")
      );
      router.push("/returns");
    } catch (error: any) {
      console.error("Error creating return:", error);
      toast.error(friendlyError(error, locale));
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <PageContainer>
        <div className="space-y-4">
          <Skeleton className="h-4 w-40" />
          <Skeleton className="h-9 w-64" />
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-[1fr_340px]">
            <div className="space-y-4">
              <Skeleton className="h-40 rounded-md" />
              <Skeleton className="h-96 rounded-md" />
              <Skeleton className="h-48 rounded-md" />
            </div>
            <Skeleton className="h-64 rounded-md" />
          </div>
        </div>
      </PageContainer>
    );
  }

  if (!order) return null;

  // Check if order is delivered
  if (order.status !== "DELIVERED") {
    return (
      <PageContainer>
        <Link
          href={`/orders/${order.id}`}
          className="mb-6 inline-flex items-center gap-1.5 text-sm text-muted-foreground transition-colors hover:text-foreground"
        >
          <ChevronRight className="size-4 ltr:rotate-180" />
          {L("العودة للطلب", "Back to order")}
        </Link>
        <Card className="border-destructive/40 bg-destructive-soft">
          <CardContent className="flex items-start gap-3 p-4">
            <div className="flex size-10 shrink-0 items-center justify-center rounded-full bg-destructive/10 text-destructive">
              <AlertCircle className="size-5" />
            </div>
            <div>
              <h3 className="font-semibold text-foreground">
                {L("لا يمكن طلب إرجاع", "Returns not available")}
              </h3>
              <p className="mt-1 text-sm text-muted-foreground">
                {locale === "ar"
                  ? `الإرجاع والاستبدال متاحين فقط بعد تسليم الطلب. حالة الطلب الحالية: ${order.status}`
                  : `Returns and exchanges are only available after delivery. Current status: ${order.status}`}
              </p>
              <Button variant="outline" className="mt-4" asChild>
                <Link href={`/orders/${order.id}`}>{L("العودة للطلب", "Back to order")}</Link>
              </Button>
            </div>
          </CardContent>
        </Card>
      </PageContainer>
    );
  }

  const isExchange = returnKind === "EXCHANGE";

  return (
    <PageContainer>
      <div className="space-y-4">
        {/* Header */}
        <div className="space-y-3">
          <Link
            href={`/orders/${order.id}`}
            className="inline-flex items-center gap-1.5 text-sm text-muted-foreground transition-colors hover:text-foreground"
          >
            <ChevronRight className="size-4 ltr:rotate-180" />
            {L("العودة للطلب", "Back to order")}
          </Link>
          <div className="flex items-start gap-3">
            <div className="flex size-11 shrink-0 items-center justify-center rounded-md bg-accent text-accent-foreground">
              <RotateCcw className="size-5" />
            </div>
            <div>
              <h1 className="text-2xl font-semibold tracking-tight md:text-3xl">
                {L("طلب إرجاع جديد", "New return request")}
              </h1>
              <p className="mt-1 text-sm text-muted-foreground">
                {L(
                  "اختر بين استرداد المبلغ أو استبدال الصنف، وحدد الأصناف والسبب.",
                  "Choose your money back or a replacement, then pick the items and tell us why."
                )}
              </p>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 lg:grid-cols-[1fr_340px] lg:items-start">
          {/* Left: kind + items + reason */}
          <div className="space-y-4">
            {/* Step 1 — What do you want? */}
            <Card>
              <CardHeader>
                <div className="flex items-center gap-2">
                  <span className="flex size-6 items-center justify-center rounded-full bg-primary text-xs font-semibold text-primary-foreground tabular-nums">
                    1
                  </span>
                  <CardTitle>{L("ماذا تريد بالضبط؟", "What would you like?")}</CardTitle>
                </div>
                <p className="ps-8 text-sm text-muted-foreground">
                  {L(
                    "اختر أحد الخيارين — يمكنك تغيير اختيارك قبل الإرسال.",
                    "Pick one — you can change it before you submit."
                  )}
                </p>
              </CardHeader>
              <CardContent className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <KindOption
                  selected={returnKind === "REFUND_ONLY"}
                  onSelect={() => setReturnKind("REFUND_ONLY")}
                  icon={<Wallet className="size-5" />}
                  title={L("استرداد المبلغ", "Get my money back")}
                  body={L(
                    "ترجع الصنف وتستردّ قيمته. بعد أن نستلم المرتجع وتعتمده الإدارة، يُقيَّد المبلغ رصيدًا في محفظتك على المنصة مباشرة ويمكنك استخدامه في أي طلب. وإن فضّلت تحويلًا بنكيًا أو إنستاباي بدل الرصيد، يمكن للإدارة تنفيذه ويظهر رقم التحويل في صفحة المرتجع.",
                    "You send the item back and get its value. Once we receive it and an admin approves, the amount is credited to your Montra wallet straight away and you can spend it on any order. If you'd rather have a bank or InstaPay transfer, an admin can do that instead and the transfer reference shows on the return page."
                  )}
                  testId="return-kind-refund"
                />
                <KindOption
                  selected={returnKind === "EXCHANGE"}
                  onSelect={() => setReturnKind("EXCHANGE")}
                  icon={<Repeat className="size-5" />}
                  title={L("استبدال بصنف آخر", "Exchange for another item")}
                  body={L(
                    "ترجع الصنف ويصلك البديل الذي تختاره. لا يُرد أي مبلغ في هذه الحالة — يبقى الطلب كما هو ويُشحن لك البديل.",
                    "You send the item back and the replacement you choose is shipped to you. No money is returned here — the order stands and the replacement is delivered."
                  )}
                  testId="return-kind-exchange"
                />
              </CardContent>
            </Card>

            {/* Step 2 — Items */}
            <Card>
              <CardHeader>
                <div className="flex items-center gap-2">
                  <span className="flex size-6 items-center justify-center rounded-full bg-primary text-xs font-semibold text-primary-foreground tabular-nums">
                    2
                  </span>
                  <CardTitle className="flex items-center gap-2">
                    <Package className="size-5 text-muted-foreground" />
                    {isExchange
                      ? L("اختر الأصناف التي تريد استبدالها", "Select the items to exchange")
                      : L("اختر الأصناف التي تريد إرجاعها", "Select the items to return")}
                  </CardTitle>
                </div>
                <p className="ps-8 text-sm text-muted-foreground">
                  {isExchange
                    ? L(
                        "لكل صنف، حدد هل تريد نفس الصنف جديدًا أم صنفًا آخر من الكتالوج.",
                        "For each item, say whether you want the same product again or a different one from the catalogue."
                      )
                    : L(
                        "المبلغ الذي سيُرَدّ هو قيمة الأصناف التي ستختارها في الطلب.",
                        "The refund equals the value of the items you pick, as charged on the order."
                      )}
                </p>
              </CardHeader>
              <CardContent className="space-y-3">
                {items.map((item) => {
                  const line = selectedItems[item.id];
                  const isSelected = !!line;
                  const sameItemId = item?.item?.id || item?.itemId;
                  return (
                    <div
                      key={item.id}
                      className={cn(
                        "rounded-md border p-4 transition-colors",
                        isSelected
                          ? "border-primary/50 bg-accent/40 ring-1 ring-primary/20"
                          : "border-border bg-card hover:border-border-strong hover:bg-surface/50"
                      )}
                    >
                      <div className="flex items-start gap-4">
                        <Checkbox
                          id={`select-${item.id}`}
                          checked={isSelected}
                          onCheckedChange={(checked) => handleItemToggle(item.id, checked as boolean)}
                          className="mt-1"
                        />
                        <div className="flex-1">
                          <label
                            htmlFor={`select-${item.id}`}
                            className="flex cursor-pointer items-start justify-between gap-3"
                          >
                            <div className="flex min-w-0 items-start gap-3">
                              <div className="flex size-10 shrink-0 items-center justify-center rounded-md bg-surface text-muted-foreground">
                                <Package className="size-4" />
                              </div>
                              <div className="min-w-0">
                                <p className="font-medium">
                                  {item.item?.name || item.item?.nameAr || L("منتج", "Item")}
                                </p>
                                <p className="text-sm text-muted-foreground">
                                  {L("الكمية المشتراة: ", "Purchased qty: ")}
                                  <span className="font-medium text-foreground tabular-nums">
                                    {item.quantity}
                                  </span>
                                </p>
                              </div>
                            </div>
                            <p className="shrink-0 font-semibold tabular-nums">
                              {formatCurrency(item.price * item.quantity, locale)}
                            </p>
                          </label>

                          {isSelected && (
                            <div className="mt-3 space-y-4">
                              <div className="max-w-[200px] space-y-1">
                                <Label htmlFor={`qty-${item.id}`} className="text-xs">
                                  {isExchange
                                    ? L("الكمية المراد استبدالها", "Quantity to exchange")
                                    : L("الكمية المراد إرجاعها", "Quantity to return")}
                                </Label>
                                <Input
                                  id={`qty-${item.id}`}
                                  type="number"
                                  min={1}
                                  max={item.quantity}
                                  value={line?.quantity || 1}
                                  onChange={(e) =>
                                    handleQuantityChange(item.id, parseInt(e.target.value) || 1)
                                  }
                                />
                                {returnKind === "REFUND_ONLY" && (
                                  <p className="text-xs text-muted-foreground">
                                    {L("قيمة الاسترداد: ", "Refund value: ")}
                                    <span className="font-medium text-foreground tabular-nums">
                                      {formatCurrency(item.price * (line?.quantity || 1), locale)}
                                    </span>
                                  </p>
                                )}
                              </div>

                              {isExchange && (
                                <ReplacementPicker
                                  line={line}
                                  sameItemId={sameItemId}
                                  sameItemLabel={
                                    item.item?.name || item.item?.nameAr || L("نفس الصنف", "the same item")
                                  }
                                  locale={locale}
                                  onChange={(patch) => setReplacement(item.id, patch)}
                                />
                              )}
                            </div>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </CardContent>
            </Card>

            {/* Step 3 — Reason */}
            <Card>
              <CardHeader>
                <div className="flex items-center gap-2">
                  <span className="flex size-6 items-center justify-center rounded-full bg-primary text-xs font-semibold text-primary-foreground tabular-nums">
                    3
                  </span>
                  <CardTitle>
                    {isExchange ? L("سبب الاستبدال", "Reason for the exchange") : L("سبب الإرجاع", "Reason for the return")}
                  </CardTitle>
                </div>
              </CardHeader>
              <CardContent className="space-y-2">
                <Label htmlFor="reason">
                  {L("السبب", "Reason")} <span className="text-destructive">*</span>
                </Label>
                <Textarea
                  id="reason"
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  placeholder={L(
                    "اكتب السبب (مثلاً: الصنف وصل تالف، أو غير مطابق للمواصفات)...",
                    "Describe the reason (e.g. arrived damaged, or doesn't match the spec)..."
                  )}
                  rows={4}
                />
              </CardContent>
            </Card>
          </div>

          {/* Right: sticky order summary + submit */}
          <div className="space-y-4 lg:sticky lg:top-24">
            <Card>
              <CardHeader>
                <CardTitle>{L("ملخص الطلب", "Order summary")}</CardTitle>
              </CardHeader>
              <CardContent className="space-y-3 text-sm">
                <div className="flex justify-between gap-3">
                  <span className="text-muted-foreground">{t.orders.orderNumber}</span>
                  <span className="font-medium">
                    {order.orderNumber || `#${String(order.id).slice(-6).toUpperCase()}`}
                  </span>
                </div>
                <div className="flex justify-between gap-3">
                  <span className="text-muted-foreground">{t.orders.orderDate}</span>
                  <span className="font-medium">{formatDate(order.createdAt, locale)}</span>
                </div>
                <div className="flex justify-between gap-3 border-t border-border pt-3">
                  <span className="text-muted-foreground">{t.orders.orderTotal}</span>
                  <span className="font-semibold tabular-nums">
                    {formatCurrency(order.total, locale)}
                  </span>
                </div>
                <div className="flex justify-between gap-3">
                  <span className="text-muted-foreground">{L("نوع الطلب", "Request type")}</span>
                  <span className="font-medium">
                    {returnKind === "REFUND_ONLY"
                      ? L("استرداد المبلغ", "Refund")
                      : returnKind === "EXCHANGE"
                        ? L("استبدال", "Exchange")
                        : L("لم يُحدد بعد", "Not chosen yet")}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-3 rounded-md bg-accent/50 px-3 py-2.5">
                  <span className="inline-flex items-center gap-1.5 font-medium text-accent-foreground">
                    <CheckCircle2 className="size-4" />
                    {L("أصناف مختارة", "Items selected")}
                  </span>
                  <span className="font-semibold text-accent-foreground tabular-nums">
                    {selectedCount}
                  </span>
                </div>
                {returnKind === "REFUND_ONLY" && selectedCount > 0 && (
                  <div className="flex items-center justify-between gap-3 rounded-md border border-success/25 bg-success-soft px-3 py-2.5">
                    <span className="inline-flex items-center gap-1.5 font-medium text-success">
                      <Wallet className="size-4" />
                      {L("المبلغ المتوقع رده", "Expected refund")}
                    </span>
                    <span className="font-semibold text-success tabular-nums">
                      {formatCurrency(
                        selectedEntries.reduce((sum, [orderItemId, line]) => {
                          const oi = items.find((i: any) => i.id === orderItemId);
                          return sum + Number(oi?.price || 0) * (line.quantity || 0);
                        }, 0),
                        locale
                      )}
                    </span>
                  </div>
                )}
              </CardContent>
            </Card>

            <div className="flex items-start gap-2.5 rounded-md border border-info/20 bg-info-soft px-4 py-3 text-xs leading-relaxed text-info">
              <Info className="mt-0.5 size-4 shrink-0" />
              <span>
                {returnKind === "REFUND_ONLY"
                  ? L(
                      "نراجع الطلب ونستلم المرتجع، وبعدها الإدارة تعتمد رد المبلغ. ستجد المبلغ وطريقة الرد في صفحة المرتجع.",
                      "We review the request and receive the item, then an admin approves the refund. The amount and method appear on the return page."
                    )
                  : L(
                      "نراجع طلبك ونرسل لك البديل، وسيتم إعلامك بكل خطوة.",
                      "We review your request and send you the replacement; you'll be notified at every step."
                    )}
              </span>
            </div>

            {missingReplacement && (
              <div className="flex items-start gap-2.5 rounded-md border border-warning/25 bg-warning-soft px-4 py-3 text-xs leading-relaxed text-warning">
                <AlertCircle className="mt-0.5 size-4 shrink-0" />
                <span>
                  {L(
                    "ما زال عليك اختيار الصنف البديل لكل صنف اخترته.",
                    "You still need to pick a replacement for every selected item."
                  )}
                </span>
              </div>
            )}

            <Button
              onClick={handleSubmit}
              disabled={!canSubmit}
              className="w-full"
              size="lg"
              variant="electric"
              data-testid="submit-return"
            >
              {submitting ? (
                <>
                  <Loader2 className="size-4 animate-spin" />
                  {L("جاري الإرسال...", "Submitting...")}
                </>
              ) : (
                <>
                  {returnKind === "EXCHANGE" ? <Repeat className="size-4" /> : <RotateCcw className="size-4" />}
                  {returnKind === "EXCHANGE"
                    ? L("إرسال طلب الاستبدال", "Submit exchange request")
                    : L("إرسال طلب الاسترداد", "Submit refund request")}
                </>
              )}
            </Button>
            <Button variant="outline" asChild className="w-full">
              <Link href={`/orders/${order.id}`}>{t.common.cancel}</Link>
            </Button>

            <p className="flex items-center justify-center gap-1.5 text-xs text-muted-foreground">
              <ShieldCheck className="size-3.5" />
              {L("طلب آمن وموثّق", "Secure, tracked request")}
            </p>
          </div>
        </div>
      </div>
    </PageContainer>
  );
}

/** Big, obvious card radio for the refund-vs-exchange decision. */
function KindOption({
  selected,
  onSelect,
  icon,
  title,
  body,
  testId,
}: {
  selected: boolean;
  onSelect: () => void;
  icon: React.ReactNode;
  title: string;
  body: string;
  testId: string;
}) {
  return (
    <button
      type="button"
      role="radio"
      aria-checked={selected}
      onClick={onSelect}
      data-testid={testId}
      className={cn(
        "flex h-full flex-col gap-2 rounded-md border p-4 text-start transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background",
        selected
          ? "border-primary bg-accent/50 ring-1 ring-primary/25"
          : "border-border bg-card hover:border-border-strong hover:bg-surface/50"
      )}
    >
      <span className="flex items-center gap-2.5">
        <span
          className={cn(
            "flex size-9 shrink-0 items-center justify-center rounded-md",
            selected ? "bg-primary text-primary-foreground" : "bg-surface text-muted-foreground"
          )}
        >
          {icon}
        </span>
        <span className="font-semibold">{title}</span>
        {selected && <CheckCircle2 className="size-4 text-primary ms-auto" />}
      </span>
      <span className="text-xs leading-relaxed text-muted-foreground">{body}</span>
    </button>
  );
}

/**
 * Exchange lines must name the replacement the supplier will ship. Nothing is
 * preselected on purpose: the customer decides between the same product again
 * or a different one, and submission stays blocked until they do.
 */
function ReplacementPicker({
  line,
  sameItemId,
  sameItemLabel,
  locale,
  onChange,
}: {
  line: LineState;
  sameItemId?: string;
  sameItemLabel: string;
  locale: string;
  onChange: (patch: Partial<LineState>) => void;
}) {
  const L = (ar: string, en: string) => (locale === "ar" ? ar : en);
  const [search, setSearch] = useState("");
  const [results, setResults] = useState<CatalogItem[]>([]);
  const [searching, setSearching] = useState(false);

  useEffect(() => {
    if (line.replacementMode !== "other") return;
    const term = search.trim();
    if (term.length < 2) {
      setResults([]);
      return;
    }
    let cancelled = false;
    setSearching(true);
    const timer = setTimeout(async () => {
      try {
        const response: any = await apiClient.getItems({ search: term, limit: 8 });
        const list: CatalogItem[] = Array.isArray(response)
          ? response
          : Array.isArray(response?.items)
            ? response.items
            : Array.isArray(response?.data)
              ? response.data
              : [];
        if (!cancelled) setResults(list);
      } catch {
        if (!cancelled) setResults([]);
      } finally {
        if (!cancelled) setSearching(false);
      }
    }, 300);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [search, line.replacementMode]);

  const itemName = (item: CatalogItem) =>
    (locale === "ar" ? item.nameAr || item.name : item.name || item.nameAr) || L("منتج", "Item");

  return (
    <div className="space-y-2 rounded-md border border-border bg-card p-3">
      <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
        {L("الصنف البديل", "Replacement item")} <span className="text-destructive">*</span>
      </p>
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
        <button
          type="button"
          onClick={() => onChange({ replacementMode: "same", exchangeItemId: sameItemId, exchangeItemName: sameItemLabel })}
          disabled={!sameItemId}
          className={cn(
            "rounded-md border px-3 py-2 text-start text-xs transition-colors disabled:opacity-50",
            line.replacementMode === "same"
              ? "border-primary bg-accent/50 font-medium"
              : "border-border hover:border-border-strong hover:bg-surface/50"
          )}
        >
          {L("نفس الصنف (وحدة جديدة)", "Same item (a new unit)")}
        </button>
        <button
          type="button"
          onClick={() => onChange({ replacementMode: "other", exchangeItemId: undefined, exchangeItemName: undefined })}
          className={cn(
            "rounded-md border px-3 py-2 text-start text-xs transition-colors",
            line.replacementMode === "other"
              ? "border-primary bg-accent/50 font-medium"
              : "border-border hover:border-border-strong hover:bg-surface/50"
          )}
        >
          {L("صنف آخر من الكتالوج", "A different item from the catalogue")}
        </button>
      </div>

      {line.replacementMode === "other" && (
        <div className="space-y-2">
          {line.exchangeItemId ? (
            <div className="flex items-center justify-between gap-2 rounded-md bg-accent/60 px-3 py-2">
              <span className="truncate text-xs font-medium text-accent-foreground">
                {line.exchangeItemName}
              </span>
              <button
                type="button"
                aria-label={L("إلغاء اختيار البديل", "Clear replacement")}
                onClick={() => onChange({ exchangeItemId: undefined, exchangeItemName: undefined })}
                className="shrink-0 rounded p-0.5 text-accent-foreground/70 transition-colors hover:text-accent-foreground"
              >
                <X className="size-3.5" />
              </button>
            </div>
          ) : (
            <>
              <div className="relative">
                <Search className="pointer-events-none absolute start-2.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                <Input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder={L("دوّر على الصنف البديل...", "Search for the replacement...")}
                  className="h-9 ps-8"
                />
              </div>
              {searching && (
                <p className="text-xs text-muted-foreground">{L("جاري البحث...", "Searching...")}</p>
              )}
              {!searching && search.trim().length >= 2 && results.length === 0 && (
                <p className="text-xs text-muted-foreground">
                  {L("لا توجد نتائج مطابقة.", "No matching items.")}
                </p>
              )}
              <div className="max-h-44 space-y-1 overflow-y-auto">
                {results.map((result) => (
                  <button
                    key={result.id}
                    type="button"
                    onClick={() =>
                      onChange({ exchangeItemId: result.id, exchangeItemName: itemName(result) })
                    }
                    className="block w-full truncate rounded-md border border-transparent px-3 py-2 text-start text-xs transition-colors hover:border-border hover:bg-surface/60"
                  >
                    {itemName(result)}
                  </button>
                ))}
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
}
