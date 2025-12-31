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
    // Aggregate statuses
    PARTIALLY_APPROVED: { label: "موافق عليه جزئياً", className: "bg-green-400 hover:bg-green-500 text-white" },
    PARTIALLY_REJECTED: { label: "مرفوض جزئياً", className: "bg-red-400 hover:bg-red-500 text-white" },
    PARTIALLY_COMPLETED: { label: "مكتمل جزئياً", className: "bg-green-500 hover:bg-green-600 text-white" },
  };
  return statusConfig[status] || { label: status, className: "bg-gray-500 text-white" };
};

export default function ReturnsPage() {
  const router = useRouter();
  const { user, token, fetchUser } = useAuthStore();
  const [returns, setReturns] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    // Wait for hydration from localStorage
    if (!mounted) return;
    
    // If no token, user is definitely not logged in
    if (!token) {
      router.push("/login?redirect=/returns");
      return;
    }

    // If token exists but no user, try to fetch user
    if (token && !user) {
      fetchUser().catch(() => {
        // If fetch fails, token is invalid, redirect to login
        router.push("/login?redirect=/returns");
      });
      return;
    }

    // User is logged in, load returns
    if (user) {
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
    }
  }, [mounted, user, token, router, fetchUser]);

  if (!mounted) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center">
        <div className="text-muted-foreground">Loading...</div>
      </div>
    );
  }

  if (!token) {
    return null; // Will redirect to login
  }

  if (!user) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center">
        <div className="text-muted-foreground">Loading user...</div>
      </div>
    );
  }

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
            // Use aggregateStatus if available, otherwise use status
            const displayStatus = returnRequest.aggregateStatus || returnRequest.status;
            const statusBadge = getStatusBadge(displayStatus);
            const isSplit = returnRequest.splitCount && returnRequest.splitCount > 1;
            
            return (
              <Card key={returnRequest.id} className="transition hover:border-primary/50">
                <CardHeader className="flex flex-row items-center justify-between">
                  <div className="flex items-center gap-2">
                    <CardTitle>مرتجع #{returnRequest.returnNumber}</CardTitle>
                    {isSplit && (
                      <Badge variant="outline" className="text-xs">
                        {returnRequest.splitCount} طلب فرعي
                      </Badge>
                    )}
                  </div>
                  <Badge className={statusBadge.className}>
                    {statusBadge.label}
                  </Badge>
                </CardHeader>
                <CardContent className="space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-3 text-sm text-muted-foreground">
                    <div className="space-y-1">
                      <p>
                        طلب:{" "}
                        <Link
                          href={`/orders/${returnRequest.orderId}`}
                          className="text-primary hover:underline"
                        >
                          {returnRequest.order?.orderNumber || returnRequest.orderId.slice(-6)}
                        </Link>
                      </p>
                      <p>تاريخ الطلب: {formatDate(returnRequest.requestedAt)}</p>
                      <p className="text-xs">
                        {returnRequest.returnType === "EXCHANGE" ? "استبدال" : "إرجاع"}
                        {returnRequest.isShippingError && " - شحن خاطئ"}
                      </p>
                      {isSplit && returnRequest.splitReturns && (
                        <div className="mt-2 space-y-1">
                          <p className="text-xs font-medium">حالة الطلبات الفرعية:</p>
                          {returnRequest.splitReturns.map((split: any, index: number) => (
                            <p key={split.id} className="text-xs">
                              • طلب فرعي #{index + 1} ({split.returnNumber}): {getStatusBadge(split.status).label}
                            </p>
                          ))}
                        </div>
                      )}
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

