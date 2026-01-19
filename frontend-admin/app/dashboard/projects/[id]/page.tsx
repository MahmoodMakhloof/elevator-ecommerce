"use client";

import { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { apiClient } from "@/lib/api/client";
import {
  ArrowLeft,
  Package,
  User,
  DollarSign,
  FileText,
  Building,
} from "lucide-react";

export default function AdminProjectDetailsPage() {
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
      const response = await apiClient.get(`/admin/projects/${params.id}`);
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
      <div className="grid md:grid-cols-4 gap-4">
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm flex items-center gap-2">
              <Building className="h-4 w-4" />
              المباني
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-2xl font-bold">{project.buildingsCount}</p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm flex items-center gap-2">
              <Building className="h-4 w-4" />
              الأدوار
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-2xl font-bold">{project.floorsPerBuilding}</p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm flex items-center gap-2">
              <Package className="h-4 w-4" />
              المصاعد
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-2xl font-bold">{project.elevatorsCount}</p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm flex items-center gap-2">
              <FileText className="h-4 w-4" />
              العروض
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-2xl font-bold">{project.offers?.length || 0}</p>
          </CardContent>
        </Card>
      </div>

      <div className="grid md:grid-cols-2 gap-6">
        {/* Customer Info */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <User className="h-5 w-5" />
              معلومات العميل
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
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
          </CardContent>
        </Card>

        {/* Assigned Trader */}
        {project.assignedTrader && (
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Package className="h-5 w-5" />
                المورد المعين
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              <div>
                <p className="text-sm text-muted-foreground">اسم الشركة</p>
                <p className="font-medium">
                  {project.assignedTrader.companyName}
                </p>
              </div>
              {project.assignedTrader.phone && (
                <div>
                  <p className="text-sm text-muted-foreground">الهاتف</p>
                  <p className="font-medium">{project.assignedTrader.phone}</p>
                </div>
              )}
              {project.assignedTrader.user && (
                <div>
                  <p className="text-sm text-muted-foreground">
                    البريد الإلكتروني
                  </p>
                  <p className="font-medium">
                    {project.assignedTrader.user.email}
                  </p>
                </div>
              )}
            </CardContent>
          </Card>
        )}
      </div>

      {/* Order Info */}
      {project.order && (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <DollarSign className="h-5 w-5" />
              معلومات الطلب
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="grid md:grid-cols-2 gap-4 mb-6">
              <div>
                <p className="text-sm text-muted-foreground">رقم الطلب</p>
                <p className="font-medium text-lg">{project.order.orderNumber}</p>
              </div>
              <div>
                <p className="text-sm text-muted-foreground">الإجمالي</p>
                <p className="font-medium text-lg text-green-600">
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
            <div>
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
                        {item.item.category?.name} • الكمية: {item.quantity}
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

      {/* Offers */}
      {project.offers && project.offers.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle>العروض المقدمة</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-3">
              {project.offers.map((offer: any) => (
                <div
                  key={offer.id}
                  className="flex items-center justify-between p-4 border rounded-lg"
                >
                  <div className="flex-1">
                    <div className="flex items-center gap-2 mb-1">
                      <p className="font-medium">
                        {offer.supplier.companyName}
                      </p>
                      <Badge variant="outline" className="text-xs">
                        #{offer.rank}
                      </Badge>
                    </div>
                    <p className="text-sm text-muted-foreground">
                      التوصيل: {offer.deliveryEstimateDays} يوم • التغطية:{" "}
                      {(offer.coverageRatio * 100).toFixed(0)}%
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="font-bold text-lg">
                      {offer.totalPrice.toFixed(2)} {offer.currency}
                    </p>
                    <p className="text-sm text-muted-foreground">
                      {offer.items.length} منتج
                    </p>
                  </div>
                </div>
              ))}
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
                    {bomItem.item?.category?.name || bomItem.category}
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
              <div key={spec.id} className="grid md:grid-cols-3 gap-4">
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
                {spec.cabinType && (
                  <div>
                    <p className="text-sm text-muted-foreground">نوع الكابينة</p>
                    <p className="font-medium">{spec.cabinType}</p>
                  </div>
                )}
              </div>
            ))}
          </CardContent>
        </Card>
      )}
    </div>
  );
}
