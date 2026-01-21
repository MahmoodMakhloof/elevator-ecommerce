"use client";

import { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { apiClient } from "@/lib/api/client";
import { ArrowLeft, Package, User, DollarSign, FileText } from "lucide-react";

export default function TraderProjectDetailsPage() {
  const params = useParams();
  const router = useRouter();
  const [project, setProject] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (params.id) {
      loadProject();
    }
  }, [params.id]);

  const loadProject = async () => {
    try {
      setLoading(true);
      const response = await apiClient.get(
        `/traders/projects/my-projects/${params.id}`
      );
      setProject(response);
    } catch (error) {
      console.error("Failed to load project:", error);
    } finally {
      setLoading(false);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <div className="text-center">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary mx-auto"></div>
          <p className="mt-4 text-muted-foreground">جاري التحميل...</p>
        </div>
      </div>
    );
  }

  if (!project) {
    return (
      <div className="container mx-auto p-6">
        <Card>
          <CardContent className="py-12 text-center">
            <p className="text-lg font-medium">المشروع غير موجود</p>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="container mx-auto p-6 space-y-6">
      {/* Header */}
      <div className="flex items-center gap-4">
        <Button
          variant="outline"
          size="sm"
          onClick={() => router.push("/dashboard/projects")}
        >
          <ArrowLeft className="h-4 w-4 mr-2" />
          رجوع
        </Button>
        <div className="flex-1">
          <h1 className="text-3xl font-bold">{project.name}</h1>
          <p className="text-muted-foreground">{project.description}</p>
        </div>
        <Badge
          className={
            project.status === "ORDERED"
              ? "bg-green-500"
              : project.status === "QUOTED"
              ? "bg-blue-500"
              : "bg-gray-500"
          }
        >
          {project.status}
        </Badge>
      </div>

      {/* Project Info */}
      <div className="grid md:grid-cols-3 gap-4">
        <Card>
          <CardHeader>
            <CardTitle className="text-sm">المباني</CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-2xl font-bold">{project.buildingsCount}</p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle className="text-sm">الأدوار لكل مبنى</CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-2xl font-bold">{project.floorsPerBuilding}</p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle className="text-sm">عدد المصاعد</CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-2xl font-bold">{project.elevatorsCount}</p>
          </CardContent>
        </Card>
      </div>

      {/* Customer Info */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <User className="h-5 w-5" />
            معلومات العميل
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="grid md:grid-cols-2 gap-4">
            <div>
              <p className="text-sm text-muted-foreground">الاسم</p>
              <p className="font-medium">{project.customer.name}</p>
            </div>
            <div>
              <p className="text-sm text-muted-foreground">البريد الإلكتروني</p>
              <p className="font-medium">{project.customer.email}</p>
            </div>
            {project.customer.phone && (
              <div>
                <p className="text-sm text-muted-foreground">الهاتف</p>
                <p className="font-medium">{project.customer.phone}</p>
              </div>
            )}
          </div>
        </CardContent>
      </Card>

      {/* Order Info */}
      {project.order && (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <DollarSign className="h-5 w-5" />
                معلومات الطلب
              </div>
              <Button
                onClick={() => router.push(`/dashboard/project-orders/${project.order.id}`)}
                variant="outline"
                size="sm"
              >
                <Package className="h-4 w-4 ml-2" />
                عرض تفاصيل الطلب
              </Button>
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="grid md:grid-cols-2 gap-4 mb-4">
              <div>
                <p className="text-sm text-muted-foreground">رقم الطلب</p>
                <p className="font-medium">{project.order.orderNumber}</p>
              </div>
              <div>
                <p className="text-sm text-muted-foreground">الإجمالي</p>
                <p className="font-medium text-lg">
                  {project.order.total.toFixed(2)} {project.order.currency}
                </p>
              </div>
              <div>
                <p className="text-sm text-muted-foreground">حالة الطلب</p>
                <Badge variant="outline">{project.order.status}</Badge>
              </div>
              <div>
                <p className="text-sm text-muted-foreground">حالة الدفع</p>
                <Badge variant="outline">{project.order.paymentStatus}</Badge>
              </div>
            </div>

            {/* Order Items */}
            <div className="mt-6">
              <h4 className="font-semibold mb-3">المنتجات</h4>
              <div className="space-y-2">
                {project.order.items.map((item: any) => (
                  <div
                    key={item.id}
                    className="flex items-center justify-between p-3 bg-muted rounded-lg"
                  >
                    <div className="flex-1">
                      <p className="font-medium">{item.item.name}</p>
                      <p className="text-sm text-muted-foreground">
                        الكمية: {item.quantity}
                      </p>
                    </div>
                    <div className="text-right">
                      <p className="font-medium">
                        {item.totalPrice.toFixed(2)} {project.order.currency}
                      </p>
                      <p className="text-sm text-muted-foreground">
                        {item.unitPrice.toFixed(2)} / وحدة
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </CardContent>
        </Card>
      )}

      {/* BOM Items */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <FileText className="h-5 w-5" />
            قائمة المواد (BOM)
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="space-y-2">
            {project.bomItems.map((bomItem: any) => (
              <div
                key={bomItem.id}
                className="flex items-center justify-between p-3 bg-muted rounded-lg"
              >
                <div className="flex-1">
                  <p className="font-medium">
                    {bomItem.item?.name || bomItem.productRole}
                  </p>
                  <p className="text-sm text-muted-foreground">
                    {bomItem.category}
                  </p>
                </div>
                <div className="text-right">
                  <p className="font-medium">
                    {bomItem.quantity} {bomItem.unit}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </CardContent>
      </Card>

      {/* Specifications */}
      {project.specifications && project.specifications.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle>المواصفات الفنية</CardTitle>
          </CardHeader>
          <CardContent>
            {project.specifications.map((spec: any) => (
              <div key={spec.id} className="grid md:grid-cols-2 gap-4">
                <div>
                  <p className="text-sm text-muted-foreground">الحمولة</p>
                  <p className="font-medium">{spec.capacityKg} كجم</p>
                </div>
                <div>
                  <p className="text-sm text-muted-foreground">السرعة</p>
                  <p className="font-medium">{spec.speedMps} م/ث</p>
                </div>
                <div>
                  <p className="text-sm text-muted-foreground">عدد الوقفات</p>
                  <p className="font-medium">{spec.stops}</p>
                </div>
                <div>
                  <p className="text-sm text-muted-foreground">نوع الباب</p>
                  <p className="font-medium">{spec.doorType}</p>
                </div>
                <div>
                  <p className="text-sm text-muted-foreground">نوع الماكينة</p>
                  <p className="font-medium">{spec.machineType}</p>
                </div>
                <div>
                  <p className="text-sm text-muted-foreground">نوع التحكم</p>
                  <p className="font-medium">{spec.controlType}</p>
                </div>
              </div>
            ))}
          </CardContent>
        </Card>
      )}
    </div>
  );
}
