"use client";

import { arabicLabel, arabicName } from "@/lib/i18n";
import { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import Link from "next/link";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import type { BomLineResolution } from "@/lib/types";
import { apiClient } from "@/lib/api/client";
import {
  ArrowLeft,
  Package,
  User,
  DollarSign,
  FileText,
  Building,
  Building2,
  Layers,
  Calendar,
  Mail,
  Phone,
  MapPin,
  CheckCircle2,
  Clock,
  TrendingUp,
  ShoppingCart,
  Truck,
  CreditCard,
  AlertCircle,
  RefreshCw,
  Download,
  Eye,
  FileSpreadsheet,
} from "lucide-react";

export default function AdminProjectDetailsPage() {
  const params = useParams();
  const router = useRouter();
  const [project, setProject] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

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

  const handleRefresh = async () => {
    setRefreshing(true);
    await loadProject();
    setRefreshing(false);
  };

  const getStatusColor = (status: string) => {
    const colors: Record<string, string> = {
      DRAFT: "bg-gray-500",
      PENDING_QUOTES: "bg-yellow-500",
      QUOTED: "bg-blue-500",
      ORDERED: "bg-green-500",
      CANCELLED: "bg-red-500",
    };
    return colors[status] || "bg-gray-500";
  };

  const getStatusLabel = (status: string) => {
    const labels: Record<string, string> = {
      DRAFT: "مسودة",
      PENDING_QUOTES: "في انتظار العروض",
      QUOTED: "تم تقديم العروض",
      ORDERED: "تم الطلب",
      CANCELLED: "ملغي",
    };
    return labels[status] || status;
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
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-4 flex-1">
          <Button
            variant="outline"
            size="sm"
            onClick={() => router.push("/dashboard/projects")}
          >
            <ArrowLeft className="h-4 w-4 me-2 rtl:rotate-180" />
            رجوع
          </Button>
          <div className="flex-1">
            <div className="flex items-center gap-3 mb-1">
              <h1 className="text-3xl font-bold">{project.name}</h1>
              <Badge className={getStatusColor(project.status)}>
                {getStatusLabel(project.status)}
              </Badge>
              {project.order?.commissionAccrued && (
                <Badge variant="outline" className="bg-green-50 text-green-700 border-green-300">
                  <CheckCircle2 className="h-3 w-3 me-1" />
                  عمولة مستحقة
                </Badge>
              )}
            </div>
            {project.description && (
              <p className="text-muted-foreground">{project.description}</p>
            )}
          </div>
        </div>
        <div className="flex gap-2">
          <Link href={`/dashboard/projects/${params.id}/offers`}>
            <Button size="sm">
              <FileSpreadsheet className="h-4 w-4 me-2" />
              مراجعة العروض ونشر عرض السعر
            </Button>
          </Link>
          <Button
            variant="outline"
            size="sm"
            onClick={handleRefresh}
            disabled={refreshing}
          >
            <RefreshCw className={`h-4 w-4 me-2 ${refreshing ? 'animate-spin' : ''}`} />
            تحديث
          </Button>
          <Button variant="outline" size="sm">
            <Download className="h-4 w-4 me-2" />
            تصدير
          </Button>
        </div>
      </div>

      {/* Project Info */}
      <div className="grid md:grid-cols-4 gap-4">
        <Card className="bg-gradient-to-br from-blue-50 to-blue-100 dark:from-blue-950 dark:to-blue-900 border-blue-200">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm flex items-center gap-2 text-blue-700 dark:text-blue-300">
              <Building2 className="h-4 w-4" />
              المباني
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-3xl font-bold text-blue-900 dark:text-blue-100">{project.buildingsCount}</p>
            <p className="text-xs text-blue-600 dark:text-blue-400 mt-1">عدد المباني</p>
          </CardContent>
        </Card>
        <Card className="bg-gradient-to-br from-purple-50 to-purple-100 dark:from-purple-950 dark:to-purple-900 border-purple-200">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm flex items-center gap-2 text-purple-700 dark:text-purple-300">
              <Layers className="h-4 w-4" />
              الأدوار
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-3xl font-bold text-purple-900 dark:text-purple-100">{project.floorsPerBuilding}</p>
            <p className="text-xs text-purple-600 dark:text-purple-400 mt-1">لكل مبنى</p>
          </CardContent>
        </Card>
        <Card className="bg-gradient-to-br from-green-50 to-green-100 dark:from-green-950 dark:to-green-900 border-green-200">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm flex items-center gap-2 text-green-700 dark:text-green-300">
              <Package className="h-4 w-4" />
              المصاعد
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-3xl font-bold text-green-900 dark:text-green-100">{project.elevatorsCount}</p>
            <p className="text-xs text-green-600 dark:text-green-400 mt-1">إجمالي المصاعد</p>
          </CardContent>
        </Card>
        <Card className="bg-gradient-to-br from-orange-50 to-orange-100 dark:from-orange-950 dark:to-orange-900 border-orange-200">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm flex items-center gap-2 text-orange-700 dark:text-orange-300">
              <FileText className="h-4 w-4" />
              العروض
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-3xl font-bold text-orange-900 dark:text-orange-100">{project.offers?.length || 0}</p>
            <p className="text-xs text-orange-600 dark:text-orange-400 mt-1">عروض مقدمة</p>
          </CardContent>
        </Card>
      </div>

      <div className="grid md:grid-cols-2 gap-6">
        {/* Customer Info */}
        <Card className="border-blue-200 dark:border-blue-800">
          <CardHeader className="bg-gradient-to-r from-blue-50 to-blue-100/50 dark:from-blue-950 dark:to-blue-900/50">
            <CardTitle className="flex items-center gap-2 text-blue-900 dark:text-blue-100">
              <div className="p-2 bg-blue-100 dark:bg-blue-900 rounded-full">
                <User className="h-5 w-5 text-blue-600 dark:text-blue-400" />
              </div>
              معلومات العميل
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4 pt-6">
            <div className="flex items-start gap-3">
              <User className="h-5 w-5 text-muted-foreground mt-0.5" />
              <div className="flex-1">
                <p className="text-xs text-muted-foreground mb-1">الاسم</p>
                <p className="font-semibold text-lg">{project.customer.name}</p>
              </div>
            </div>
            <div className="h-px bg-border my-3" />
            <div className="flex items-start gap-3">
              <Mail className="h-5 w-5 text-muted-foreground mt-0.5" />
              <div className="flex-1">
                <p className="text-xs text-muted-foreground mb-1">البريد الإلكتروني</p>
                <p className="font-medium text-blue-600 dark:text-blue-400">{project.customer.email}</p>
              </div>
            </div>
            {project.customer.phone && (
              <>
                <div className="h-px bg-border my-3" />
                <div className="flex items-start gap-3">
                  <Phone className="h-5 w-5 text-muted-foreground mt-0.5" />
                  <div className="flex-1">
                    <p className="text-xs text-muted-foreground mb-1">الهاتف</p>
                    <p className="font-medium" dir="ltr">{project.customer.phone}</p>
                  </div>
                </div>
              </>
            )}
            <div className="h-px bg-border my-3" />
            <div className="flex items-start gap-3">
              <Calendar className="h-5 w-5 text-muted-foreground mt-0.5" />
              <div className="flex-1">
                <p className="text-xs text-muted-foreground mb-1">تاريخ الإنشاء</p>
                <p className="font-medium">
                  {new Date(project.createdAt).toLocaleDateString("ar-EG", {
                    year: "numeric",
                    month: "long",
                    day: "numeric",
                  })}
                </p>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Assigned Trader */}
        {project.assignedTrader ? (
          <Card className="border-purple-200 dark:border-purple-800">
            <CardHeader className="bg-gradient-to-r from-purple-50 to-purple-100/50 dark:from-purple-950 dark:to-purple-900/50">
              <CardTitle className="flex items-center gap-2 text-purple-900 dark:text-purple-100">
                <div className="p-2 bg-purple-100 dark:bg-purple-900 rounded-full">
                  <Package className="h-5 w-5 text-purple-600 dark:text-purple-400" />
                </div>
                المورد المعين
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4 pt-6">
              <div className="flex items-start gap-3">
                <Building2 className="h-5 w-5 text-muted-foreground mt-0.5" />
                <div className="flex-1">
                  <p className="text-xs text-muted-foreground mb-1">اسم الشركة</p>
                  <p className="font-semibold text-lg">{project.assignedTrader.companyName}</p>
                </div>
              </div>
              {project.assignedTrader.phone && (
                <>
                  <div className="h-px bg-border my-3" />
                  <div className="flex items-start gap-3">
                    <Phone className="h-5 w-5 text-muted-foreground mt-0.5" />
                    <div className="flex-1">
                      <p className="text-xs text-muted-foreground mb-1">الهاتف</p>
                      <p className="font-medium" dir="ltr">{project.assignedTrader.phone}</p>
                    </div>
                  </div>
                </>
              )}
              {project.assignedTrader.user && (
                <>
                  <div className="h-px bg-border my-3" />
                  <div className="flex items-start gap-3">
                    <Mail className="h-5 w-5 text-muted-foreground mt-0.5" />
                    <div className="flex-1">
                      <p className="text-xs text-muted-foreground mb-1">البريد الإلكتروني</p>
                      <p className="font-medium text-purple-600 dark:text-purple-400">
                        {project.assignedTrader.user.email}
                      </p>
                    </div>
                  </div>
                </>
              )}
              {project.assignedTrader.address && (
                <>
                  <div className="h-px bg-border my-3" />
                  <div className="flex items-start gap-3">
                    <MapPin className="h-5 w-5 text-muted-foreground mt-0.5" />
                    <div className="flex-1">
                      <p className="text-xs text-muted-foreground mb-1">العنوان</p>
                      <p className="font-medium">{project.assignedTrader.address}</p>
                    </div>
                  </div>
                </>
              )}
            </CardContent>
          </Card>
        ) : (
          <Card className="border-dashed">
            <CardContent className="py-12 text-center">
              <Package className="h-12 w-12 mx-auto text-muted-foreground mb-4" />
              <p className="text-lg font-medium mb-2">لم يتم تعيين مورد بعد</p>
              <p className="text-sm text-muted-foreground">
                سيتم تعيين المورد بعد اختيار العرض المناسب
              </p>
            </CardContent>
          </Card>
        )}
      </div>

      {/* Order Info */}
      {(project.orders ?? (project.order ? [project.order] : [])).filter(Boolean).map((order: any) => (
        <Card key={order.id} className="border-green-200 dark:border-green-800">
          <CardHeader className="bg-gradient-to-r from-green-50 to-emerald-50 dark:from-green-950 dark:to-emerald-900">
            <div className="flex items-center justify-between">
              <CardTitle className="flex items-center gap-2 text-green-900 dark:text-green-100">
                <div className="p-2 bg-green-100 dark:bg-green-900 rounded-full">
                  <ShoppingCart className="h-5 w-5 text-green-600 dark:text-green-400" />
                </div>
                معلومات الطلب
              </CardTitle>
              <div className="flex items-center gap-2">
                {order.trader?.companyName && (
                  <Badge variant="secondary">{order.trader.companyName}</Badge>
                )}
                <Badge variant="outline" className="bg-white dark:bg-gray-900">
                  {order.orderNumber}
                </Badge>
              </div>
            </div>
          </CardHeader>
          <CardContent className="pt-6">
            <div className="grid md:grid-cols-3 gap-4 mb-6">
              <div className="p-4 bg-gradient-to-br from-green-50 to-green-100/50 dark:from-green-950 dark:to-green-900/50 rounded-lg border border-green-200 dark:border-green-800">
                <div className="flex items-center gap-2 mb-2">
                  <DollarSign className="h-4 w-4 text-green-600" />
                  <p className="text-xs text-green-700 dark:text-green-300 font-medium">الإجمالي</p>
                </div>
                <p className="text-2xl font-bold text-green-900 dark:text-green-100">
                  {order.total.toLocaleString("ar-EG")} <span className="text-sm">{arabicLabel(order.currency)}</span>
                </p>
              </div>
              <div className="p-4 bg-muted/50 rounded-lg border">
                <div className="flex items-center gap-2 mb-2">
                  <Package className="h-4 w-4 text-muted-foreground" />
                  <p className="text-xs text-muted-foreground font-medium">حالة الطلب</p>
                </div>
                <Badge variant="outline" className="text-sm">{arabicLabel(order.status)}</Badge>
              </div>
              <div className="p-4 bg-muted/50 rounded-lg border">
                <div className="flex items-center gap-2 mb-2">
                  <FileText className="h-4 w-4 text-muted-foreground" />
                  <p className="text-xs text-muted-foreground font-medium">عدد المنتجات</p>
                </div>
                <p className="text-2xl font-bold">{order.items.length}</p>
              </div>
            </div>

            {/* Commission Info */}
            {order.commissionAmount && (
              <div className="mb-6 p-4 bg-gradient-to-r from-amber-50 to-yellow-50 dark:from-amber-950 dark:to-yellow-950 rounded-lg border border-amber-200 dark:border-amber-800">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <div className="p-2 bg-amber-100 dark:bg-amber-900 rounded-full">
                      <TrendingUp className="h-5 w-5 text-amber-600 dark:text-amber-400" />
                    </div>
                    <div>
                      <p className="text-sm font-medium text-amber-900 dark:text-amber-100">عمولة المنصة</p>
                      <p className="text-xs text-amber-700 dark:text-amber-300">
                        نسبة العمولة: {order.commissionRate.toFixed(2)}%
                      </p>
                    </div>
                  </div>
                  <div className="text-end">
                    <p className="text-2xl font-bold text-amber-900 dark:text-amber-100">
                      {order.commissionAmount.toLocaleString("ar-EG")} ج.م
                    </p>
                    {order.commissionAccrued && (
                      <Badge variant="outline" className="mt-1 bg-green-50 text-green-700 border-green-300">
                        <CheckCircle2 className="h-3 w-3 me-1" />
                        مستحقة
                      </Badge>
                    )}
                  </div>
                </div>
              </div>
            )}

            {/* Delivery Status */}
            {(order.shippedAt || order.deliveredAt || order.deliveryFailedAt) && (
              <div className="mb-6 space-y-2">
                <h4 className="font-semibold flex items-center gap-2 mb-3">
                  <Truck className="h-4 w-4" />
                  حالة التوصيل
                </h4>
                <div className="space-y-2">
                  {order.shippedAt && (
                    <div className="flex items-center gap-3 p-3 bg-blue-50 dark:bg-blue-950 rounded-lg">
                      <CheckCircle2 className="h-5 w-5 text-blue-600" />
                      <div>
                        <p className="text-sm font-medium">تم الشحن</p>
                        <p className="text-xs text-muted-foreground">
                          {new Date(order.shippedAt).toLocaleDateString("ar-EG", {
                            year: "numeric",
                            month: "long",
                            day: "numeric",
                            hour: "2-digit",
                            minute: "2-digit",
                          })}
                        </p>
                      </div>
                    </div>
                  )}
                  {order.deliveredAt && (
                    <div className="flex items-center gap-3 p-3 bg-green-50 dark:bg-green-950 rounded-lg">
                      <CheckCircle2 className="h-5 w-5 text-green-600" />
                      <div>
                        <p className="text-sm font-medium">تم التوصيل</p>
                        <p className="text-xs text-muted-foreground">
                          {new Date(order.deliveredAt).toLocaleDateString("ar-EG", {
                            year: "numeric",
                            month: "long",
                            day: "numeric",
                            hour: "2-digit",
                            minute: "2-digit",
                          })}
                        </p>
                      </div>
                    </div>
                  )}
                  {order.deliveryFailedAt && (
                    <div className="flex items-center gap-3 p-3 bg-red-50 dark:bg-red-950 rounded-lg">
                      <AlertCircle className="h-5 w-5 text-red-600" />
                      <div className="flex-1">
                        <p className="text-sm font-medium">فشل التوصيل</p>
                        <p className="text-xs text-muted-foreground">
                          {new Date(order.deliveryFailedAt).toLocaleDateString("ar-EG", {
                            year: "numeric",
                            month: "long",
                            day: "numeric",
                          })}
                        </p>
                        {order.deliveryFailureReason && (
                          <p className="text-xs text-red-700 dark:text-red-300 mt-1">
                            السبب: {order.deliveryFailureReason}
                          </p>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* Order Items */}
            <div>
              <h4 className="font-semibold mb-3 flex items-center gap-2">
                <Package className="h-4 w-4" />
                المنتجات ({order.items.length})
              </h4>
              <div className="space-y-2">
                {order.items.map((item: any) => (
                  <div
                    key={item.id}
                    className="flex items-center justify-between p-4 bg-muted/50 rounded-lg border hover:border-primary/50 transition-colors"
                  >
                    <div className="flex-1">
                      <p className="font-semibold">{item.item.name}</p>
                      <div className="flex items-center gap-3 mt-1">
                        <p className="text-sm text-muted-foreground">
                          {arabicName(item.item.category)}
                        </p>
                        <span className="text-muted-foreground">•</span>
                        <p className="text-sm font-medium">
                          الكمية: {item.quantity}
                        </p>
                      </div>
                    </div>
                    <div className="text-end">
                      <p className="font-bold text-lg">
                        {item.totalPrice.toLocaleString("ar-EG")} {arabicLabel(order.currency)}
                      </p>
                      <p className="text-sm text-muted-foreground">
                        {item.unitPrice.toLocaleString("ar-EG")} / وحدة
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </CardContent>
        </Card>
      ))}

      {/* Offers */}
      {project.offers && project.offers.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <FileText className="h-5 w-5" />
              العروض المقدمة ({project.offers.length})
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-3">
              {project.offers.map((offer: any, index: number) => (
                <div
                  key={offer.id}
                  className={`p-4 border-2 rounded-lg transition-all ${
                    offer.rank === 1
                      ? "border-green-300 bg-green-50 dark:bg-green-950"
                      : "border-gray-200 dark:border-gray-800 hover:border-primary/50"
                  }`}
                >
                  <div className="flex items-start justify-between mb-3">
                    <div className="flex-1">
                      <div className="flex items-center gap-2 mb-2">
                        <p className="font-semibold text-lg">
                          {offer.supplier?.companyName ||
                            `عرض مركّب (${offer.supplierCount ?? '-'} موردين)`}
                        </p>
                        {offer.rank === 1 && (
                          <Badge className="bg-green-500">
                            <CheckCircle2 className="h-3 w-3 me-1" />
                            الأفضل
                          </Badge>
                        )}
                        <Badge variant="outline" className="text-xs">
                          الترتيب #{offer.rank}
                        </Badge>
                      </div>
                      <div className="flex items-center gap-4 text-sm text-muted-foreground">
                        <div className="flex items-center gap-1">
                          <Clock className="h-4 w-4" />
                          <span>التوصيل: {offer.deliveryEstimateDays} يوم</span>
                        </div>
                        <div className="flex items-center gap-1">
                          <Package className="h-4 w-4" />
                          <span>التغطية: {(offer.coverageRatio * 100).toFixed(0)}%</span>
                        </div>
                        <div className="flex items-center gap-1">
                          <FileText className="h-4 w-4" />
                          <span>{offer.items.length} منتج</span>
                        </div>
                      </div>
                    </div>
                    <div className="text-end">
                      <p className="text-2xl font-bold text-green-600">
                        {offer.totalPrice.toLocaleString("ar-EG")} {arabicLabel(offer.currency)}
                      </p>
                      <p className="text-xs text-muted-foreground mt-1">
                        السعر الإجمالي
                      </p>
                    </div>
                  </div>
                  
                  {/* Offer Items Preview */}
                  {offer.items.length > 0 && (
                    <div className="mt-3 pt-3 border-t">
                      <p className="text-xs text-muted-foreground mb-2">المنتجات المقدمة:</p>
                      <div className="grid grid-cols-2 md:grid-cols-4 gap-2">
                        {offer.items.slice(0, 4).map((item: any) => (
                          <div key={item.id} className="text-xs p-2 bg-muted/50 rounded">
                            <p className="font-medium truncate">{item.item?.name || item.bomItem?.productRole}</p>
                            <p className="text-muted-foreground">
                              {item.quantity} × {item.unitPrice.toLocaleString("ar-EG")}
                            </p>
                          </div>
                        ))}
                        {offer.items.length > 4 && (
                          <div className="text-xs p-2 bg-muted/50 rounded flex items-center justify-center">
                            <p className="text-muted-foreground">+{offer.items.length - 4} أخرى</p>
                          </div>
                        )}
                      </div>
                    </div>
                  )}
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
            قائمة المواد (BOM) - {project.bomItems.length} منتج
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="space-y-2">
            {project.bomItems.map((bomItem: any, index: number) => (
              <div
                key={bomItem.id}
                className="flex items-center justify-between p-4 bg-gradient-to-r from-muted/50 to-muted/30 rounded-lg border hover:border-primary/50 transition-colors"
              >
                <div className="flex items-center gap-4 flex-1">
                  <div className="flex items-center justify-center w-10 h-10 bg-primary/10 rounded-full">
                    <span className="font-bold text-primary">{index + 1}</span>
                  </div>
                  <div className="flex-1">
                    <p className="font-semibold text-lg">
                      {bomItem.item?.name || bomItem.productRole}
                    </p>
                    <div className="flex items-center gap-3 mt-1">
                      <p className="text-sm text-muted-foreground">
                        {bomItem.item?.category ? arabicName(bomItem.item.category) : bomItem.category}
                      </p>
                      {bomItem.item?.code && (
                        <>
                          <span className="text-muted-foreground">•</span>
                          <p className="text-sm text-muted-foreground">
                            كود: {bomItem.item.code}
                          </p>
                        </>
                      )}
                    </div>
                    {bomItem.resolution && (
                      <div className="mt-2 space-y-1">
                        <Badge
                          variant={bomItem.resolution.status === "AVAILABLE" ? "default" : bomItem.resolution.status === "NEEDS_FOLLOW_UP" ? "secondary" : "destructive"}
                        >
                          {bomItem.resolution.status === "AVAILABLE" ? "متاح" : bomItem.resolution.status === "NEEDS_FOLLOW_UP" ? "يحتاج متابعة" : "غير متاح"}
                        </Badge>
                        {bomItem.resolution.candidates.length > 1 && (
                          <details className="text-xs text-muted-foreground">
                            <summary className="cursor-pointer">البدائل ({bomItem.resolution.candidates.length})</summary>
                            <ol className="mt-1 list-decimal ps-4 space-y-0.5">
                              {bomItem.resolution.candidates.map((c: BomLineResolution["candidates"][number]) => (
                                <li key={c.id} className={c.id === bomItem.resolution.itemId ? "font-semibold text-foreground" : ""}>{c.name}</li>
                              ))}
                            </ol>
                          </details>
                        )}
                      </div>
                    )}
                  </div>
                </div>
                <div className="text-end">
                  <p className="text-xl font-bold">
                    {bomItem.quantity} {arabicLabel(bomItem.unit)}
                  </p>
                  <p className="text-xs text-muted-foreground mt-1">الكمية المطلوبة</p>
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
            <CardTitle className="flex items-center gap-2">
              <Building className="h-5 w-5" />
              المواصفات الفنية للمصاعد
            </CardTitle>
          </CardHeader>
          <CardContent>
            {project.specifications.map((spec: any, index: number) => (
              <div key={spec.id} className="mb-6 last:mb-0">
                {project.specifications.length > 1 && (
                  <h4 className="font-semibold mb-4 text-lg flex items-center gap-2">
                    <Badge variant="outline">مصعد {index + 1}</Badge>
                  </h4>
                )}
                <div className="grid md:grid-cols-3 gap-4">
                  <div className="p-4 bg-gradient-to-br from-blue-50 to-blue-100/50 dark:from-blue-950 dark:to-blue-900/50 rounded-lg border border-blue-200 dark:border-blue-800">
                    <p className="text-xs text-blue-700 dark:text-blue-300 mb-1 font-medium">الحمولة</p>
                    <p className="text-2xl font-bold text-blue-900 dark:text-blue-100">{spec.capacityKg} <span className="text-sm">كجم</span></p>
                  </div>
                  <div className="p-4 bg-gradient-to-br from-purple-50 to-purple-100/50 dark:from-purple-950 dark:to-purple-900/50 rounded-lg border border-purple-200 dark:border-purple-800">
                    <p className="text-xs text-purple-700 dark:text-purple-300 mb-1 font-medium">السرعة</p>
                    <p className="text-2xl font-bold text-purple-900 dark:text-purple-100">{spec.speedMps} <span className="text-sm">م/ث</span></p>
                  </div>
                  <div className="p-4 bg-gradient-to-br from-green-50 to-green-100/50 dark:from-green-950 dark:to-green-900/50 rounded-lg border border-green-200 dark:border-green-800">
                    <p className="text-xs text-green-700 dark:text-green-300 mb-1 font-medium">عدد الوقفات</p>
                    <p className="text-2xl font-bold text-green-900 dark:text-green-100">{spec.stops}</p>
                  </div>
                  <div className="p-4 bg-muted/50 rounded-lg border">
                    <p className="text-xs text-muted-foreground mb-1 font-medium">نوع الباب</p>
                    <p className="font-semibold">{spec.doorType}</p>
                  </div>
                  <div className="p-4 bg-muted/50 rounded-lg border">
                    <p className="text-xs text-muted-foreground mb-1 font-medium">نوع الماكينة</p>
                    <p className="font-semibold">{spec.machineType}</p>
                  </div>
                  <div className="p-4 bg-muted/50 rounded-lg border">
                    <p className="text-xs text-muted-foreground mb-1 font-medium">نوع التحكم</p>
                    <p className="font-semibold">{spec.controlType}</p>
                  </div>
                  {spec.cabinType && (
                    <div className="p-4 bg-muted/50 rounded-lg border">
                      <p className="text-xs text-muted-foreground mb-1 font-medium">نوع الكابينة</p>
                      <p className="font-semibold">{spec.cabinType}</p>
                    </div>
                  )}
                  {spec.driveType && (
                    <div className="p-4 bg-muted/50 rounded-lg border">
                      <p className="text-xs text-muted-foreground mb-1 font-medium">نوع المحرك</p>
                      <p className="font-semibold">{spec.driveType}</p>
                    </div>
                  )}
                </div>
                {index < project.specifications.length - 1 && (
                  <div className="h-px bg-border my-6" />
                )}
              </div>
            ))}
          </CardContent>
        </Card>
      )}
    </div>
  );
}
