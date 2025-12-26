"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { apiClient } from "@/lib/api/client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { formatDate } from "@/lib/utils";
import { useAuthStore } from "@/lib/store/auth.store";
import { PackageX, ArrowLeft } from "lucide-react";
import { Button } from "@/components/ui/button";

const getStatusBadge = (status: string) => {
  const statusConfig: Record<string, { label: string; className: string }> = {
    REQUESTED: { label: "مطلوب", className: "bg-orange-500 hover:bg-orange-600 text-white" },
    UNDER_REVIEW: { label: "قيد المراجعة", className: "bg-blue-500 hover:bg-blue-600 text-white" },
    APPROVED: { label: "موافق عليه", className: "bg-green-500 hover:bg-green-600 text-white" },
    REJECTED: { label: "مرفوض", className: "bg-red-500 hover:bg-red-600 text-white" },
    PROCESSING: { label: "قيد المعالجة", className: "bg-purple-500 hover:bg-purple-600 text-white" },
    COMPLETED: { label: "مكتمل", className: "bg-green-600 hover:bg-green-700 text-white" },
    CANCELLED: { label: "ملغي", className: "bg-gray-500 hover:bg-gray-600 text-white" },
  };
  return statusConfig[status] || { label: status, className: "bg-gray-500 text-white" };
};

export default function ReturnsPage() {
  const router = useRouter();
  const { user } = useAuthStore();
  const [returns, setReturns] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!user) {
      router.push("/login?redirect=/returns");
      return;
    }

    const loadReturns = async () => {
      setLoading(true);
      try {
        const data = await apiClient.getMyReturns();
        setReturns(Array.isArray(data) ? data : data.data || []);
      } catch (error) {
        console.error("Error loading returns:", error);
      } finally {
        setLoading(false);
      }
    };

    loadReturns();
  }, [user, router]);

  if (!user) return null;

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <p className="text-xs uppercase tracking-[0.3em] text-primary">
            Returns
          </p>
          <h1 className="text-3xl font-semibold">مرتجعاتي</h1>
        </div>
        <Button variant="outline" asChild>
          <Link href="/orders">
            <ArrowLeft className="mr-2 h-4 w-4" />
            العودة للطلبات
          </Link>
        </Button>
      </div>

      {loading ? (
        <div className="space-y-4">
          {Array.from({ length: 3 }).map((_, idx) => (
            <Skeleton key={idx} className="h-32 rounded-3xl" />
          ))}
        </div>
      ) : returns.length === 0 ? (
        <Card className="p-8 text-center text-muted-foreground">
          <PackageX className="mx-auto mb-4 h-12 w-12 text-muted-foreground" />
          <p>لا توجد مرتجعات حتى الآن.</p>
          <Link href="/orders" className="text-primary">
            عرض الطلبات →
          </Link>
        </Card>
      ) : (
        <div className="space-y-4">
          {returns.map((returnRequest) => {
            const statusBadge = getStatusBadge(returnRequest.status);
            return (
              <Card key={returnRequest.id} className="transition hover:border-primary/50">
                <CardHeader className="flex flex-row items-center justify-between">
                  <CardTitle>مرتجع #{returnRequest.returnNumber}</CardTitle>
                  <Badge className={statusBadge.className}>
                    {statusBadge.label}
                  </Badge>
                </CardHeader>
                <CardContent className="space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-3 text-sm text-muted-foreground">
                    <div className="space-y-1">
                      <p>طلب: {returnRequest.order?.orderNumber || returnRequest.orderId.slice(-6)}</p>
                      <p>تاريخ الطلب: {formatDate(returnRequest.requestedAt)}</p>
                      <p className="text-xs">
                        {returnRequest.returnType === "EXCHANGE" ? "استبدال" : "إرجاع"}
                        {returnRequest.isShippingError && " - شحن خاطئ"}
                      </p>
                    </div>
                    <Link href={`/returns/${returnRequest.id}`} className="text-primary">
                      عرض التفاصيل →
                    </Link>
                  </div>
                  {returnRequest.reason && (
                    <p className="text-sm text-muted-foreground line-clamp-2">
                      {returnRequest.reason}
                    </p>
                  )}
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}

