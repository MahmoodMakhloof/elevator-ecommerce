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
          <Skeleton className="h-8 w-56" />
          <div className="grid gap-6 lg:grid-cols-[1fr,340px]">
            <Skeleton className="h-96 rounded-xl" />
            <Skeleton className="h-64 rounded-xl" />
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
        <Card className="border-destructive/30 bg-destructive-soft">
          <CardContent className="flex items-start gap-3 p-6">
            <AlertCircle className="mt-0.5 size-5 shrink-0 text-destructive" />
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
            <ChevronRight className="size-4 ltr:rotate-180 rtl:rotate-0" />
            {locale === "ar" ? "العودة للطلب" : "Back to order"}
          </Link>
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

        <div className="grid gap-6 lg:grid-cols-[1fr,340px] lg:items-start">
          {/* Left: items + reason */}
          <div className="space-y-6">
            {/* Items */}
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Package className="size-5 text-muted-foreground" />
                  {locale === "ar" ? "اختر المنتجات المراد استبدالها" : "Select items to exchange"}
                </CardTitle>
                <p className="text-sm text-muted-foreground">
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
                    <div
                      key={item.id}
                      className={cn(
                        "rounded-lg border p-4 transition-colors",
                        isSelected
                          ? "border-primary/40 bg-accent/40"
                          : "border-border bg-card"
                      )}
                    >
                      <div className="flex items-start gap-4">
                        <Checkbox
                          checked={isSelected}
                          onCheckedChange={(checked) =>
                            handleItemToggle(item.id, checked as boolean)
                          }
                          className="mt-1"
                        />
                        <div className="flex-1">
                          <div className="flex items-start justify-between gap-3">
                            <div>
                              <p className="font-medium">
                                {item.item?.name ||
                                  item.item?.nameAr ||
                                  (locale === "ar" ? "منتج" : "Item")}
                              </p>
                              <p className="text-sm text-muted-foreground">
                                {locale === "ar" ? "الكمية المشتراة: " : "Purchased qty: "}
                                {item.quantity}
                              </p>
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
                    </div>
                  );
                })}
              </CardContent>
            </Card>

            {/* Reason */}
            <Card>
              <CardHeader>
                <CardTitle>{locale === "ar" ? "سبب الاستبدال" : "Reason for exchange"}</CardTitle>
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
          <div className="space-y-6 lg:sticky lg:top-24">
            <Card>
              <CardHeader>
                <CardTitle>{locale === "ar" ? "معلومات الطلب" : "Order details"}</CardTitle>
              </CardHeader>
              <CardContent className="space-y-3 text-sm">
                <div className="flex justify-between">
                  <span className="text-muted-foreground">{t.orders.orderNumber}</span>
                  <span className="font-medium">
                    {order.orderNumber || `#${String(order.id).slice(-6).toUpperCase()}`}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">{t.orders.orderDate}</span>
                  <span className="font-medium">{formatDate(order.createdAt)}</span>
                </div>
                <div className="flex justify-between border-t border-border pt-3">
                  <span className="text-muted-foreground">{t.orders.orderTotal}</span>
                  <span className="font-semibold tabular-nums">
                    {formatCurrency(order.total)}
                  </span>
                </div>
                <div className="flex items-center justify-between rounded-md bg-surface px-3 py-2">
                  <span className="text-muted-foreground">
                    {locale === "ar" ? "منتجات مختارة" : "Items selected"}
                  </span>
                  <span className="font-semibold tabular-nums">{selectedCount}</span>
                </div>
              </CardContent>
            </Card>

            <div className="flex items-start gap-2 rounded-lg border border-border bg-info-soft px-4 py-3 text-xs text-info">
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
          </div>
        </div>
      </div>
    </PageContainer>
  );
}
