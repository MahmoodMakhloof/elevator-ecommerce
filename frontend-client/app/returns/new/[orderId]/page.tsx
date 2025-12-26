"use client";

import { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import Link from "next/link";
import { apiClient } from "@/lib/api/client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { formatCurrency, formatDate } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";
import { useAuthStore } from "@/lib/store/auth.store";
import { toast } from "sonner";
import { ArrowLeft, Loader2, AlertCircle } from "lucide-react";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

export default function CreateReturnPage() {
  const params = useParams<{ orderId: string }>();
  const router = useRouter();
  const [order, setOrder] = useState<any>(null);
  const [items, setItems] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [reason, setReason] = useState("");
  const [isShippingError, setIsShippingError] = useState(false);
  const [selectedItems, setSelectedItems] = useState<Record<string, { quantity: number; reason?: string; exchangeItemId?: string; exchangeQuantity?: number }>>({});
  const [availableItems, setAvailableItems] = useState<any[]>([]);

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

        // Load available items for exchange
        try {
          const itemsRes = await apiClient.getItems({ limit: 100 });
          setAvailableItems(itemsRes.items || []);
        } catch (error) {
          console.error("Error loading items:", error);
        }
      } catch (error) {
        console.error("Error loading order:", error);
        toast.error("فشل تحميل الطلب");
        router.push("/orders");
      } finally {
        setLoading(false);
      }
    };
    loadOrder();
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
      toast.error("يرجى إدخال سبب المرتجع");
      return;
    }

    const selectedItemsList = Object.entries(selectedItems)
      .filter(([_, data]) => data.quantity > 0)
      .map(([orderItemId, data]) => ({
        orderItemId,
        quantity: data.quantity,
        reason: data.reason,
        exchangeItemId: data.exchangeItemId,
        exchangeQuantity: data.exchangeQuantity,
      }));

    if (selectedItemsList.length === 0) {
      toast.error("يرجى اختيار منتج واحد على الأقل");
      return;
    }

    setSubmitting(true);
    try {
      await apiClient.createReturnRequest({
        orderId: params.orderId,
        reason,
        isShippingError,
        items: selectedItemsList,
      });
      toast.success("تم إنشاء طلب المرتجع بنجاح");
      router.push("/returns");
    } catch (error: any) {
      console.error("Error creating return:", error);
      toast.error(error?.response?.data?.message || "فشل إنشاء طلب المرتجع");
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return <Skeleton className="h-64 rounded-3xl" />;
  }

  if (!order) return null;

  // Check if order is delivered
  if (order.status !== "DELIVERED") {
    return (
      <div className="space-y-6">
        <Card className="border-red-200">
          <CardContent className="pt-6">
            <div className="flex items-start gap-3">
              <AlertCircle className="h-5 w-5 text-red-600 mt-0.5" />
              <div>
                <h3 className="font-semibold text-red-900">لا يمكن طلب مرتجع</h3>
                <p className="text-sm text-red-700 mt-1">
                  يمكن طلب المرتجع فقط للطلبات التي تم تسليمها. حالة الطلب الحالية: {order.status}
                </p>
                <Button variant="outline" className="mt-4" asChild>
                  <Link href={`/orders/${order.id}`}>العودة للطلب</Link>
                </Button>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>
    );
  }

  const selectedCount = Object.keys(selectedItems).length;

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <p className="text-xs uppercase tracking-[0.3em] text-primary">
            Create Return
          </p>
          <h1 className="text-3xl font-semibold">طلب مرتجع جديد</h1>
        </div>
        <Button variant="outline" asChild>
          <Link href={`/orders/${order.id}`}>
            <ArrowLeft className="mr-2 h-4 w-4" />
            العودة للطلب
          </Link>
        </Button>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>معلومات الطلب</CardTitle>
        </CardHeader>
        <CardContent className="space-y-2 text-sm">
          <p>
            <span className="text-muted-foreground">رقم الطلب:</span>{" "}
            {order.orderNumber || order.id.slice(-6)}
          </p>
          <p>
            <span className="text-muted-foreground">تاريخ الطلب:</span>{" "}
            {formatDate(order.createdAt)}
          </p>
          <p>
            <span className="text-muted-foreground">الإجمالي:</span>{" "}
            {formatCurrency(order.total)}
          </p>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>اختر المنتجات المراد إرجاعها</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          {items.map((item) => {
            const isSelected = selectedItems[item.id];
            const itemData = isSelected ? selectedItems[item.id] : null;
            return (
              <div
                key={item.id}
                className="flex items-start gap-4 border rounded-lg p-4"
              >
                <Checkbox
                  checked={!!isSelected}
                  onCheckedChange={(checked) =>
                    handleItemToggle(item.id, checked as boolean)
                  }
                />
                <div className="flex-1">
                  <p className="font-medium">
                    {item.item?.name || item.item?.nameAr || "منتج"}
                  </p>
                  <p className="text-sm text-muted-foreground">
                    الكمية المشتراة: {item.quantity}
                  </p>
                  {isSelected && (
                    <div className="mt-3 space-y-3">
                      <div>
                        <Label className="text-xs">الكمية المراد إرجاعها</Label>
                        <Input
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
                          className="mt-1"
                        />
                      </div>
                      {!isShippingError && (
                        <div>
                          <Label className="text-xs">المنتج البديل (اختياري)</Label>
                          <Select
                            value={itemData?.exchangeItemId || ""}
                            onValueChange={(value) =>
                              setSelectedItems((prev) => ({
                                ...prev,
                                [item.id]: {
                                  ...prev[item.id],
                                  exchangeItemId: value,
                                  exchangeQuantity: prev[item.id]?.exchangeQuantity || 1,
                                },
                              }))
                            }
                          >
                            <SelectTrigger className="mt-1">
                              <SelectValue placeholder="اختر منتج بديل" />
                            </SelectTrigger>
                            <SelectContent>
                              {availableItems.map((avItem) => (
                                <SelectItem key={avItem.id} value={avItem.id}>
                                  {avItem.name || avItem.nameAr} - {formatCurrency(avItem.price || 0)}
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                          {itemData?.exchangeItemId && (
                            <Input
                              type="number"
                              min={1}
                              placeholder="الكمية"
                              value={itemData?.exchangeQuantity || 1}
                              onChange={(e) =>
                                setSelectedItems((prev) => ({
                                  ...prev,
                                  [item.id]: {
                                    ...prev[item.id],
                                    exchangeQuantity: parseInt(e.target.value) || 1,
                                  },
                                }))
                              }
                              className="mt-2"
                            />
                          )}
                        </div>
                      )}
                    </div>
                  )}
                </div>
                <div className="text-right">
                  <p className="font-semibold">
                    {formatCurrency(item.price * item.quantity)}
                  </p>
                </div>
              </div>
            );
          })}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>سبب المرتجع</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex items-center space-x-2">
            <Checkbox
              id="shipping-error"
              checked={isShippingError}
              onCheckedChange={(checked) => setIsShippingError(checked as boolean)}
            />
            <Label htmlFor="shipping-error" className="cursor-pointer">
              شحن خاطئ (يسمح بإرجاع بدون استبدال)
            </Label>
          </div>
          <div>
            <Label htmlFor="reason">السبب *</Label>
            <Textarea
              id="reason"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="يرجى وصف سبب المرتجع..."
              className="mt-1"
              rows={4}
            />
          </div>
        </CardContent>
      </Card>

      <div className="flex gap-4">
        <Button
          onClick={handleSubmit}
          disabled={submitting || selectedCount === 0 || !reason.trim()}
          className="flex-1"
          size="lg"
        >
          {submitting ? (
            <>
              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              جاري الإرسال...
            </>
          ) : (
            "إرسال طلب المرتجع"
          )}
        </Button>
        <Button variant="outline" asChild>
          <Link href={`/orders/${order.id}`}>إلغاء</Link>
        </Button>
      </div>
    </div>
  );
}

