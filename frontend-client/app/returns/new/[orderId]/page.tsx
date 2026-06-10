"use client";

import { useEffect, useState } from "react";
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
} from "lucide-react";

export default function CreateReturnPage() {
  const params = useParams<{ orderId: string }>();
  const router = useRouter();
  const { t, locale } = useI18n();
  const [order, setOrder] = useState<any>(null);
  const [items, setItems] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [reason, setReason] = useState("");
  const [selectedItems, setSelectedItems] = useState<
    Record<string, { quantity: number; reason?: string }>
  >({});

  useEffect(() => {
    const loadOrder = async () => {
      setLoading(true);
      try {
        const orderData = await apiClient.getOrder(params.orderId);
        setOrder(orderData);

        const orderItems = orderData.items || orderData.orderItems || [];
        setItems(orderItems);

        // Initialize selected items
        const initial: Record<string, { quantity: number; reason?: string }> = {};
        orderItems.forEach((item: any) => {
          initial[item.id] = { quantity: item.quantity };
        });
        setSelectedItems(initial);
      } catch (error) {
        console.error("Error loading order:", error);
        toast.error(locale === "ar" ? "فشل تحميل الطلب" : "Failed to load order");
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

  const handleSubmit = async () => {
    if (!reason.trim()) {
      toast.error(locale === "ar" ? "يرجى إدخال سبب الاستبدال" : "Please enter a reason for the exchange");
      return;
    }

    const selectedItemsList = Object.entries(selectedItems)
      .filter(([_, data]) => data.quantity > 0)
      .map(([orderItemId, data]) => {
        // Find the original order item to get the item ID
        const orderItem = items.find((item: any) => item.id === orderItemId);
        const itemId = orderItem?.item?.id || orderItem?.itemId;

        return {
          orderItemId,
          quantity: data.quantity,
          reason: data.reason,
          // Exchange with the same item (same product)
          exchangeItemId: itemId,
          exchangeQuantity: data.quantity, // Same quantity
        };
      });

    if (selectedItemsList.length === 0) {
      toast.error(locale === "ar" ? "يرجى اختيار منتج واحد على الأقل" : "Please select at least one item");
      return;
    }

    setSubmitting(true);
    try {
      await apiClient.createReturnRequest({
        orderId: params.orderId,
        reason,
        isShippingError: false, // Always false - only exchanges allowed
        items: selectedItemsList,
      });
      toast.success(locale === "ar" ? "تم إنشاء طلب الاستبدال بنجاح" : "Exchange request created successfully");
      router.push("/returns");
    } catch (error: any) {
      console.error("Error creating return:", error);
      toast.error(
        error?.response?.data?.message ||
          (locale === "ar" ? "فشل إنشاء طلب الاستبدال" : "Failed to create exchange request")
      );
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <PageContainer>
        <div className="space-y-6">
          <Skeleton className="h-4 w-40" />
          <Skeleton className="h-9 w-64" />
          <div className="grid gap-6 lg:grid-cols-[1fr,340px]">
            <div className="space-y-6">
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
          <ChevronRight className="size-4 rtl:rotate-180" />
          {locale === "ar" ? "العودة للطلب" : "Back to order"}
        </Link>
        <Card className="border-destructive/40 bg-destructive-soft">
          <CardContent className="flex items-start gap-3 p-6">
            <div className="flex size-10 shrink-0 items-center justify-center rounded-full bg-destructive/10 text-destructive">
              <AlertCircle className="size-5" />
            </div>
            <div>
              <h3 className="font-semibold text-foreground">
                {locale === "ar" ? "لا يمكن طلب استبدال" : "Exchange not available"}
              </h3>
              <p className="mt-1 text-sm text-muted-foreground">
                {locale === "ar"
                  ? `يمكن طلب الاستبدال فقط للطلبات التي تم تسليمها. حالة الطلب الحالية: ${order.status}`
                  : `Exchanges can only be requested for delivered orders. Current status: ${order.status}`}
              </p>
              <Button variant="outline" className="mt-4" asChild>
                <Link href={`/orders/${order.id}`}>
                  {locale === "ar" ? "العودة للطلب" : "Back to order"}
                </Link>
              </Button>
            </div>
          </CardContent>
        </Card>
      </PageContainer>
    );
  }

  const selectedCount = Object.keys(selectedItems).length;

  return (
    <PageContainer>
      <div className="space-y-6">
        {/* Header */}
        <div className="space-y-3">
          <Link
            href={`/orders/${order.id}`}
            className="inline-flex items-center gap-1.5 text-sm text-muted-foreground transition-colors hover:text-foreground"
          >
            <ChevronRight className="size-4 rtl:rotate-180" />
            {locale === "ar" ? "العودة للطلب" : "Back to order"}
          </Link>
          <div className="flex items-start gap-3">
            <div className="flex size-11 shrink-0 items-center justify-center rounded-md bg-accent text-accent-foreground">
              <RotateCcw className="size-5" />
            </div>
            <div>
              <h1 className="text-2xl font-semibold tracking-tight md:text-3xl">
                {locale === "ar" ? "طلب استبدال جديد" : "New exchange request"}
              </h1>
              <p className="mt-1 text-sm text-muted-foreground">
                {locale === "ar"
                  ? "اختر المنتجات وحدد سبب الاستبدال."
                  : "Select the items and tell us why you'd like an exchange."}
              </p>
            </div>
          </div>
        </div>

        <div className="grid gap-6 lg:grid-cols-[1fr,340px] lg:items-start">
          {/* Left: items + reason */}
          <div className="space-y-6">
            {/* Step 1 — Items */}
            <Card>
              <CardHeader>
                <div className="flex items-center gap-2">
                  <span className="flex size-6 items-center justify-center rounded-full bg-primary text-xs font-semibold text-primary-foreground tabular-nums">
                    1
                  </span>
                  <CardTitle className="flex items-center gap-2">
                    <Package className="size-5 text-muted-foreground" />
                    {locale === "ar" ? "اختر المنتجات المراد استبدالها" : "Select items to exchange"}
                  </CardTitle>
                </div>
                <p className="ps-8 text-sm text-muted-foreground">
                  {locale === "ar"
                    ? "يمكنك استبدال المنتج بنفس المنتج فقط (مثلاً منتج تالف بنفس المنتج جديد)."
                    : "You can only exchange an item for the same product (e.g. a damaged unit for a new one)."}
                </p>
              </CardHeader>
              <CardContent className="space-y-3">
                {items.map((item) => {
                  const isSelected = !!selectedItems[item.id];
                  const itemData = isSelected ? selectedItems[item.id] : null;
                  return (
                    <label
                      key={item.id}
                      htmlFor={`select-${item.id}`}
                      className={cn(
                        "block cursor-pointer rounded-md border p-4 transition-colors",
                        isSelected
                          ? "border-primary/50 bg-accent/40 ring-1 ring-primary/20"
                          : "border-border bg-card hover:border-border-strong hover:bg-surface/50"
                      )}
                    >
                      <div className="flex items-start gap-4">
                        <Checkbox
                          id={`select-${item.id}`}
                          checked={isSelected}
                          onCheckedChange={(checked) =>
                            handleItemToggle(item.id, checked as boolean)
                          }
                          className="mt-1"
                        />
                        <div className="flex-1">
                          <div className="flex items-start justify-between gap-3">
                            <div className="flex min-w-0 items-start gap-3">
                              <div className="flex size-10 shrink-0 items-center justify-center rounded-md bg-surface text-muted-foreground">
                                <Package className="size-4" />
                              </div>
                              <div className="min-w-0">
                                <p className="font-medium">
                                  {item.item?.name ||
                                    item.item?.nameAr ||
                                    (locale === "ar" ? "منتج" : "Item")}
                                </p>
                                <p className="text-sm text-muted-foreground">
                                  {locale === "ar" ? "الكمية المشتراة: " : "Purchased qty: "}
                                  <span className="font-medium text-foreground tabular-nums">
                                    {item.quantity}
                                  </span>
                                </p>
                              </div>
                            </div>
                            <p className="shrink-0 font-semibold tabular-nums">
                              {formatCurrency(item.price * item.quantity)}
                            </p>
                          </div>
                          {isSelected && (
                            <div className="mt-3 max-w-[200px] space-y-1">
                              <Label htmlFor={`qty-${item.id}`} className="text-xs">
                                {locale === "ar" ? "الكمية المراد استبدالها" : "Quantity to exchange"}
                              </Label>
                              <Input
                                id={`qty-${item.id}`}
                                type="number"
                                min={1}
                                max={item.quantity}
                                value={itemData?.quantity || 1}
                                onChange={(e) =>
                                  handleQuantityChange(
                                    item.id,
                                    parseInt(e.target.value) || 1
                                  )
                                }
                                onClick={(e) => e.preventDefault()}
                              />
                              <p className="text-xs text-muted-foreground">
                                {locale === "ar"
                                  ? `سيتم استبدال ${itemData?.quantity || 1} قطعة بنفس المنتج`
                                  : `${itemData?.quantity || 1} unit(s) will be exchanged for the same product`}
                              </p>
                            </div>
                          )}
                        </div>
                      </div>
                    </label>
                  );
                })}
              </CardContent>
            </Card>

            {/* Step 2 — Reason */}
            <Card>
              <CardHeader>
                <div className="flex items-center gap-2">
                  <span className="flex size-6 items-center justify-center rounded-full bg-primary text-xs font-semibold text-primary-foreground tabular-nums">
                    2
                  </span>
                  <CardTitle>{locale === "ar" ? "سبب الاستبدال" : "Reason for exchange"}</CardTitle>
                </div>
              </CardHeader>
              <CardContent className="space-y-2">
                <Label htmlFor="reason">
                  {locale === "ar" ? "السبب" : "Reason"}{" "}
                  <span className="text-destructive">*</span>
                </Label>
                <Textarea
                  id="reason"
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  placeholder={
                    locale === "ar"
                      ? "يرجى وصف سبب الاستبدال (مثلاً: منتج تالف، منتج معيب، إلخ)..."
                      : "Please describe the reason (e.g. damaged item, defective product, etc.)..."
                  }
                  rows={4}
                />
              </CardContent>
            </Card>
          </div>

          {/* Right: sticky order summary + submit */}
          <div className="space-y-4 lg:sticky lg:top-24">
            <Card>
              <CardHeader>
                <CardTitle>{locale === "ar" ? "ملخص الطلب" : "Order summary"}</CardTitle>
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
                    {formatCurrency(order.total)}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-3 rounded-md bg-accent/50 px-3 py-2.5">
                  <span className="inline-flex items-center gap-1.5 font-medium text-accent-foreground">
                    <CheckCircle2 className="size-4" />
                    {locale === "ar" ? "منتجات مختارة" : "Items selected"}
                  </span>
                  <span className="font-semibold text-accent-foreground tabular-nums">
                    {selectedCount}
                  </span>
                </div>
              </CardContent>
            </Card>

            <div className="flex items-start gap-2.5 rounded-md border border-info/20 bg-info-soft px-4 py-3 text-xs leading-relaxed text-info">
              <Info className="mt-0.5 size-4 shrink-0" />
              <span>
                {locale === "ar"
                  ? "سيراجع التاجر طلبك ويتم إعلامك بالنتيجة."
                  : "The supplier will review your request and notify you of the outcome."}
              </span>
            </div>

            <Button
              onClick={handleSubmit}
              disabled={submitting || selectedCount === 0 || !reason.trim()}
              className="w-full"
              size="lg"
              variant="electric"
            >
              {submitting ? (
                <>
                  <Loader2 className="size-4 animate-spin" />
                  {locale === "ar" ? "جاري الإرسال..." : "Submitting..."}
                </>
              ) : (
                <>
                  <RotateCcw className="size-4" />
                  {locale === "ar" ? "إرسال طلب الاستبدال" : "Submit exchange request"}
                </>
              )}
            </Button>
            <Button variant="outline" asChild className="w-full">
              <Link href={`/orders/${order.id}`}>{t.common.cancel}</Link>
            </Button>

            <p className="flex items-center justify-center gap-1.5 text-xs text-muted-foreground">
              <ShieldCheck className="size-3.5" />
              {locale === "ar"
                ? "طلب آمن وموثّق"
                : "Secure, tracked request"}
            </p>
          </div>
        </div>
      </div>
    </PageContainer>
  );
}
