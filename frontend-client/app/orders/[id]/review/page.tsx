"use client";

import { useState, useEffect } from "react";
import { useParams, useRouter } from "next/navigation";
import { apiClient } from "@/lib/api/client";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Star } from "lucide-react";
import { toast } from "react-hot-toast";

export default function ReviewOrderPage() {
  const params = useParams();
  const router = useRouter();
  const orderId = params.id as string;

  const [order, setOrder] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [rating, setRating] = useState(0);
  const [hoveredRating, setHoveredRating] = useState(0);
  const [comment, setComment] = useState("");
  const [selectedTrader, setSelectedTrader] = useState<any>(null);

  useEffect(() => {
    loadOrder();
  }, [orderId]);

  const loadOrder = async () => {
    try {
      setLoading(true);
      const data = await apiClient.getOrder(orderId);
      
      if (data.status !== "DELIVERED") {
        toast.error("يمكنك فقط تقييم الطلبات المكتملة");
        router.push(`/orders/${orderId}`);
        return;
      }

      setOrder(data);
      
      // Set first trader as default
      if (data.subOrders && data.subOrders.length > 0) {
        setSelectedTrader(data.subOrders[0].trader);
      }
    } catch (error: any) {
      console.error("Error loading order:", error);
      toast.error(error.response?.data?.message || "فشل تحميل الطلب");
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (rating === 0) {
      toast.error("الرجاء اختيار التقييم");
      return;
    }

    if (!selectedTrader) {
      toast.error("الرجاء اختيار التاجر");
      return;
    }

    try {
      setSubmitting(true);
      await apiClient.createReview({
        orderId,
        traderId: selectedTrader.id,
        rating,
        comment: comment.trim() || undefined,
      });

      toast.success("تم إرسال التقييم بنجاح");
      router.push(`/orders/${orderId}`);
    } catch (error: any) {
      console.error("Error submitting review:", error);
      toast.error(error.response?.data?.message || "فشل إرسال التقييم");
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="container mx-auto px-4 py-8">
        <div className="text-center">جاري التحميل...</div>
      </div>
    );
  }

  if (!order) {
    return (
      <div className="container mx-auto px-4 py-8">
        <div className="text-center">الطلب غير موجود</div>
      </div>
    );
  }

  return (
    <div className="container mx-auto px-4 py-8 max-w-2xl">
      <div className="bg-white rounded-lg shadow-md p-6">
        <h1 className="text-2xl font-bold mb-6">تقييم الطلب</h1>

        <div className="mb-6">
          <p className="text-gray-600 mb-2">رقم الطلب</p>
          <p className="font-semibold">{order.orderNumber}</p>
        </div>

        {order.subOrders && order.subOrders.length > 1 && (
          <div className="mb-6">
            <label className="block text-sm font-medium mb-2">
              اختر التاجر للتقييم
            </label>
            <select
              value={selectedTrader?.id || ""}
              onChange={(e) => {
                const trader = order.subOrders.find(
                  (so: any) => so.trader.id === e.target.value
                )?.trader;
                setSelectedTrader(trader);
              }}
              className="w-full border rounded-md px-3 py-2"
            >
              {order.subOrders.map((subOrder: any) => (
                <option key={subOrder.trader.id} value={subOrder.trader.id}>
                  {subOrder.trader.user.name}
                </option>
              ))}
            </select>
          </div>
        )}

        {selectedTrader && (
          <div className="mb-6 p-4 bg-gray-50 rounded-md">
            <p className="font-medium">{selectedTrader.user.name}</p>
            {selectedTrader.companyName && (
              <p className="text-sm text-gray-600">{selectedTrader.companyName}</p>
            )}
          </div>
        )}

        <form onSubmit={handleSubmit}>
          <div className="mb-6">
            <label className="block text-sm font-medium mb-3">التقييم</label>
            <div className="flex gap-2">
              {[1, 2, 3, 4, 5].map((star) => (
                <button
                  key={star}
                  type="button"
                  onClick={() => setRating(star)}
                  onMouseEnter={() => setHoveredRating(star)}
                  onMouseLeave={() => setHoveredRating(0)}
                  className="focus:outline-none transition-transform hover:scale-110"
                >
                  <Star
                    className={`w-10 h-10 ${
                      star <= (hoveredRating || rating)
                        ? "fill-yellow-400 text-yellow-400"
                        : "text-gray-300"
                    }`}
                  />
                </button>
              ))}
            </div>
            {rating > 0 && (
              <p className="text-sm text-gray-600 mt-2">
                {rating === 1 && "سيء جداً"}
                {rating === 2 && "سيء"}
                {rating === 3 && "مقبول"}
                {rating === 4 && "جيد"}
                {rating === 5 && "ممتاز"}
              </p>
            )}
          </div>

          <div className="mb-6">
            <label className="block text-sm font-medium mb-2">
              التعليق (اختياري)
            </label>
            <Textarea
              value={comment}
              onChange={(e) => setComment(e.target.value)}
              placeholder="شارك تجربتك مع هذا التاجر..."
              rows={4}
              className="w-full"
            />
          </div>

          <div className="flex gap-3">
            <Button
              type="submit"
              disabled={submitting || rating === 0}
              className="flex-1"
            >
              {submitting ? "جاري الإرسال..." : "إرسال التقييم"}
            </Button>
            <Button
              type="button"
              variant="outline"
              onClick={() => router.push(`/orders/${orderId}`)}
              disabled={submitting}
            >
              إلغاء
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}
