"use client";

import { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { apiClient } from "@/lib/api/client";
import { useI18n } from "@/lib/i18n";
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
  AlertCircle,
  RefreshCw,
  Download,
} from "lucide-react";

export default function TraderProjectDetailsPage() {
  const { t, locale } = useI18n();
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
    const statusMap: Record<string, string> = {
      DRAFT: t.projects.status.draft,
      PENDING_QUOTES: t.projects.status.pendingQuotes,
      QUOTED: t.projects.status.quoted,
      ORDERED: t.projects.status.ordered,
      CANCELLED: t.projects.status.cancelled,
    };
    return statusMap[status] || status;
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <div className="text-center">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary mx-auto"></div>
          <p className="mt-4 text-muted-foreground">{t.common.loading}</p>
        </div>
      </div>
    );
  }

  if (!project) {
    return (
      <div className="container mx-auto p-6">
        <Card>
          <CardContent className="py-12 text-center">
            <p className="text-lg font-medium">{t.projects.notFound}</p>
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
            <ArrowLeft className={`h-4 w-4 ${locale === 'ar' ? 'ml-2' : 'mr-2'}`} />
            {t.projects.back}
          </Button>
          <div className="flex-1">
            <div className="flex items-center gap-3 mb-1">
              <h1 className="text-3xl font-bold">{locale === 'ar' && project.nameAr ? project.nameAr : project.name}</h1>
              <Badge className={getStatusColor(project.status)}>
                {getStatusLabel(project.status)}
              </Badge>
              {project.order?.commissionAccrued && (
                <Badge variant="outline" className="bg-green-50 text-green-700 border-green-300">
                  <CheckCircle2 className={`h-3 w-3 ${locale === 'ar' ? 'ml-1' : 'mr-1'}`} />
                  {t.projects.commissionAccrued}
                </Badge>
              )}
            </div>
            {project.description && (
              <p className="text-muted-foreground">{locale === 'ar' && project.descriptionAr ? project.descriptionAr : project.description}</p>
            )}
          </div>
        </div>
        <div className="flex gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={handleRefresh}
            disabled={refreshing}
          >
            <RefreshCw className={`h-4 w-4 ${locale === 'ar' ? 'ml-2' : 'mr-2'} ${refreshing ? 'animate-spin' : ''}`} />
            {t.projects.refresh}
          </Button>
          <Button variant="outline" size="sm">
            <Download className={`h-4 w-4 ${locale === 'ar' ? 'ml-2' : 'mr-2'}`} />
            {t.projects.export}
          </Button>
        </div>
      </div>

      {/* Project Info */}
      <div className="grid md:grid-cols-4 gap-4">
        <Card className="bg-gradient-to-br from-blue-50 to-blue-100 dark:from-blue-950 dark:to-blue-900 border-blue-200">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm flex items-center gap-2 text-blue-700 dark:text-blue-300">
              <Building2 className="h-4 w-4" />
              {t.projects.buildings}
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-3xl font-bold text-blue-900 dark:text-blue-100">{project.buildingsCount}</p>
            <p className="text-xs text-blue-600 dark:text-blue-400 mt-1">{t.projects.buildingsCount}</p>
          </CardContent>
        </Card>
        <Card className="bg-gradient-to-br from-purple-50 to-purple-100 dark:from-purple-950 dark:to-purple-900 border-purple-200">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm flex items-center gap-2 text-purple-700 dark:text-purple-300">
              <Layers className="h-4 w-4" />
              {t.projects.floors}
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-3xl font-bold text-purple-900 dark:text-purple-100">{project.floorsPerBuilding}</p>
            <p className="text-xs text-purple-600 dark:text-purple-400 mt-1">{t.projects.floorsPerBuilding}</p>
          </CardContent>
        </Card>
        <Card className="bg-gradient-to-br from-green-50 to-green-100 dark:from-green-950 dark:to-green-900 border-green-200">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm flex items-center gap-2 text-green-700 dark:text-green-300">
              <Package className="h-4 w-4" />
              {t.projects.elevators}
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-3xl font-bold text-green-900 dark:text-green-100">{project.elevatorsCount}</p>
            <p className="text-xs text-green-600 dark:text-green-400 mt-1">{t.projects.totalElevators}</p>
          </CardContent>
        </Card>
        <Card className="bg-gradient-to-br from-orange-50 to-orange-100 dark:from-orange-950 dark:to-orange-900 border-orange-200">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm flex items-center gap-2 text-orange-700 dark:text-orange-300">
              <FileText className="h-4 w-4" />
              {t.projects.offers}
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-3xl font-bold text-orange-900 dark:text-orange-100">{project.offers?.length || 0}</p>
            <p className="text-xs text-orange-600 dark:text-orange-400 mt-1">{t.projects.offersSubmitted}</p>
          </CardContent>
        </Card>
      </div>

      {/* Customer Info */}
      <Card className="border-blue-200 dark:border-blue-800">
        <CardHeader className="bg-gradient-to-r from-blue-50 to-blue-100/50 dark:from-blue-950 dark:to-blue-900/50">
          <CardTitle className="flex items-center gap-2 text-blue-900 dark:text-blue-100">
            <div className="p-2 bg-blue-100 dark:bg-blue-900 rounded-full">
              <User className="h-5 w-5 text-blue-600 dark:text-blue-400" />
            </div>
            {t.projects.customerInfo}
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4 pt-6">
          <div className="flex items-start gap-3">
            <User className="h-5 w-5 text-muted-foreground mt-0.5" />
            <div className="flex-1">
              <p className="text-xs text-muted-foreground mb-1">{t.projects.name}</p>
              <p className="font-semibold text-lg">{project.customer.name}</p>
            </div>
          </div>
          <div className="h-px bg-border my-3" />
          <div className="flex items-start gap-3">
            <Mail className="h-5 w-5 text-muted-foreground mt-0.5" />
            <div className="flex-1">
              <p className="text-xs text-muted-foreground mb-1">{t.projects.email}</p>
              <p className="font-medium text-blue-600 dark:text-blue-400">{project.customer.email}</p>
            </div>
          </div>
          {project.customer.phone && (
            <>
              <div className="h-px bg-border my-3" />
              <div className="flex items-start gap-3">
                <Phone className="h-5 w-5 text-muted-foreground mt-0.5" />
                <div className="flex-1">
                  <p className="text-xs text-muted-foreground mb-1">{t.projects.phone}</p>
                  <p className="font-medium" dir="ltr">{project.customer.phone}</p>
                </div>
              </div>
            </>
          )}
          <div className="h-px bg-border my-3" />
          <div className="flex items-start gap-3">
            <Calendar className="h-5 w-5 text-muted-foreground mt-0.5" />
            <div className="flex-1">
              <p className="text-xs text-muted-foreground mb-1">{t.projects.createdAt}</p>
              <p className="font-medium">
                {new Date(project.createdAt).toLocaleDateString(locale === 'ar' ? 'ar-EG' : 'en-US', {
                  year: "numeric",
                  month: "long",
                  day: "numeric",
                })}
              </p>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Order Info */}
      {project.order && (
        <Card className="border-green-200 dark:border-green-800">
          <CardHeader className="bg-gradient-to-r from-green-50 to-emerald-50 dark:from-green-950 dark:to-emerald-900">
            <div className="flex items-center justify-between">
              <CardTitle className="flex items-center gap-2 text-green-900 dark:text-green-100">
                <div className="p-2 bg-green-100 dark:bg-green-900 rounded-full">
                  <ShoppingCart className="h-5 w-5 text-green-600 dark:text-green-400" />
                </div>
                {t.projects.orderInfo}
              </CardTitle>
              <div className="flex gap-2">
                <Badge variant="outline" className="bg-white dark:bg-gray-900">
                  {project.order.orderNumber}
                </Badge>
                <Button
                  onClick={() => router.push(`/dashboard/project-orders/${project.order.id}`)}
                  variant="outline"
                  size="sm"
                >
                  <Package className={`h-4 w-4 ${locale === 'ar' ? 'mr-2' : 'ml-2'}`} />
                  {t.projects.viewDetails}
                </Button>
              </div>
            </div>
          </CardHeader>
          <CardContent className="pt-6">
            <div className="grid md:grid-cols-3 gap-4 mb-6">
              <div className="p-4 bg-gradient-to-br from-green-50 to-green-100/50 dark:from-green-950 dark:to-green-900/50 rounded-lg border border-green-200 dark:border-green-800">
                <div className="flex items-center gap-2 mb-2">
                  <DollarSign className="h-4 w-4 text-green-600" />
                  <p className="text-xs text-green-700 dark:text-green-300 font-medium">{t.common.total}</p>
                </div>
                <p className="text-2xl font-bold text-green-900 dark:text-green-100">
                  {project.order.total.toLocaleString()} <span className="text-sm">{project.order.currency}</span>
                </p>
              </div>
              <div className="p-4 bg-muted/50 rounded-lg border">
                <div className="flex items-center gap-2 mb-2">
                  <Package className="h-4 w-4 text-muted-foreground" />
                  <p className="text-xs text-muted-foreground font-medium">{t.projects.orderStatus}</p>
                </div>
                <Badge variant="outline" className="text-sm">{project.order.status}</Badge>
              </div>
              <div className="p-4 bg-muted/50 rounded-lg border">
                <div className="flex items-center gap-2 mb-2">
                  <FileText className="h-4 w-4 text-muted-foreground" />
                  <p className="text-xs text-muted-foreground font-medium">{t.projects.itemsCount}</p>
                </div>
                <p className="text-2xl font-bold">{project.order.items.length}</p>
              </div>
            </div>

            {/* Commission Info */}
            {project.order.commissionAmount && (
              <div className="mb-6 p-4 bg-gradient-to-r from-amber-50 to-yellow-50 dark:from-amber-950 dark:to-yellow-950 rounded-lg border border-amber-200 dark:border-amber-800">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <div className="p-2 bg-amber-100 dark:bg-amber-900 rounded-full">
                      <TrendingUp className="h-5 w-5 text-amber-600 dark:text-amber-400" />
                    </div>
                    <div>
                      <p className="text-sm font-medium text-amber-900 dark:text-amber-100">{t.projects.platformCommission}</p>
                      <p className="text-xs text-amber-700 dark:text-amber-300">
                        {t.projects.commissionRate}: {project.order.commissionRate.toFixed(2)}%
                      </p>
                    </div>
                  </div>
                  <div className="text-right">
                    <p className="text-2xl font-bold text-amber-900 dark:text-amber-100">
                      {project.order.commissionAmount.toLocaleString()} EGP
                    </p>
                    {project.order.commissionAccrued && (
                      <Badge variant="outline" className="mt-1 bg-green-50 text-green-700 border-green-300">
                        <CheckCircle2 className={`h-3 w-3 ${locale === 'ar' ? 'ml-1' : 'mr-1'}`} />
                        {t.projects.accrued}
                      </Badge>
                    )}
                  </div>
                </div>
              </div>
            )}

            {/* Delivery Status */}
            {(project.order.shippedAt || project.order.deliveredAt || project.order.deliveryFailedAt) && (
              <div className="mb-6 space-y-2">
                <h4 className="font-semibold flex items-center gap-2 mb-3">
                  <Truck className="h-4 w-4" />
                  {t.projects.deliveryStatus}
                </h4>
                <div className="space-y-2">
                  {project.order.shippedAt && (
                    <div className="flex items-center gap-3 p-3 bg-blue-50 dark:bg-blue-950 rounded-lg">
                      <CheckCircle2 className="h-5 w-5 text-blue-600" />
                      <div>
                        <p className="text-sm font-medium">{t.projects.shipped}</p>
                        <p className="text-xs text-muted-foreground">
                          {new Date(project.order.shippedAt).toLocaleDateString(locale === 'ar' ? 'ar-EG' : 'en-US', {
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
                  {project.order.deliveredAt && (
                    <div className="flex items-center gap-3 p-3 bg-green-50 dark:bg-green-950 rounded-lg">
                      <CheckCircle2 className="h-5 w-5 text-green-600" />
                      <div>
                        <p className="text-sm font-medium">{t.projects.delivered}</p>
                        <p className="text-xs text-muted-foreground">
                          {new Date(project.order.deliveredAt).toLocaleDateString(locale === 'ar' ? 'ar-EG' : 'en-US', {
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
                  {project.order.deliveryFailedAt && (
                    <div className="flex items-center gap-3 p-3 bg-red-50 dark:bg-red-950 rounded-lg">
                      <AlertCircle className="h-5 w-5 text-red-600" />
                      <div className="flex-1">
                        <p className="text-sm font-medium">{t.projects.deliveryFailed}</p>
                        <p className="text-xs text-muted-foreground">
                          {new Date(project.order.deliveryFailedAt).toLocaleDateString(locale === 'ar' ? 'ar-EG' : 'en-US', {
                            year: "numeric",
                            month: "long",
                            day: "numeric",
                          })}
                        </p>
                        {project.order.deliveryFailureReason && (
                          <p className="text-xs text-red-700 dark:text-red-300 mt-1">
                            {t.projects.failureReason}: {project.order.deliveryFailureReason}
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
                {t.common.items} ({project.order.items.length})
              </h4>
              <div className="space-y-2">
                {project.order.items.map((item: any) => (
                  <div
                    key={item.id}
                    className="flex items-center justify-between p-4 bg-muted/50 rounded-lg border hover:border-primary/50 transition-colors"
                  >
                    <div className="flex-1">
                      <p className="font-semibold">{locale === 'ar' && item.item.nameAr ? item.item.nameAr : item.item.name}</p>
                      <div className="flex items-center gap-3 mt-1">
                        <p className="text-sm text-muted-foreground">
                          {locale === 'ar' && item.item.category?.nameAr ? item.item.category.nameAr : item.item.category?.name}
                        </p>
                        <span className="text-muted-foreground">•</span>
                        <p className="text-sm font-medium">
                          {t.projects.quantity}: {item.quantity}
                        </p>
                      </div>
                    </div>
                    <div className="text-right">
                      <p className="font-bold text-lg">
                        {item.totalPrice.toLocaleString()} {project.order.currency}
                      </p>
                      <p className="text-sm text-muted-foreground">
                        {item.unitPrice.toLocaleString()} / {locale === 'ar' ? 'وحدة' : 'unit'}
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
            {t.projects.bomItems.replace('{count}', project.bomItems.length.toString())}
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
                      {locale === 'ar' && bomItem.item?.nameAr ? bomItem.item.nameAr : (bomItem.item?.name || bomItem.productRole)}
                    </p>
                    <div className="flex items-center gap-3 mt-1">
                      <p className="text-sm text-muted-foreground">
                        {locale === 'ar' && bomItem.item?.category?.nameAr ? bomItem.item.category.nameAr : (bomItem.item?.category?.name || bomItem.category)}
                      </p>
                      {bomItem.item?.code && (
                        <>
                          <span className="text-muted-foreground">•</span>
                          <p className="text-sm text-muted-foreground">
                            {t.projects.code}: {bomItem.item.code}
                          </p>
                        </>
                      )}
                    </div>
                  </div>
                </div>
                <div className="text-right">
                  <p className="text-xl font-bold">
                    {bomItem.quantity} {bomItem.unit}
                  </p>
                  <p className="text-xs text-muted-foreground mt-1">{t.projects.requiredQuantity}</p>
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
              {t.projects.specifications}
            </CardTitle>
          </CardHeader>
          <CardContent>
            {project.specifications.map((spec: any, index: number) => (
              <div key={spec.id} className="mb-6 last:mb-0">
                {project.specifications.length > 1 && (
                  <h4 className="font-semibold mb-4 text-lg flex items-center gap-2">
                    <Badge variant="outline">{t.projects.elevator} {index + 1}</Badge>
                  </h4>
                )}
                <div className="grid md:grid-cols-3 gap-4">
                  <div className="p-4 bg-gradient-to-br from-blue-50 to-blue-100/50 dark:from-blue-950 dark:to-blue-900/50 rounded-lg border border-blue-200 dark:border-blue-800">
                    <p className="text-xs text-blue-700 dark:text-blue-300 mb-1 font-medium">{t.projects.capacity}</p>
                    <p className="text-2xl font-bold text-blue-900 dark:text-blue-100">{spec.capacityKg} <span className="text-sm">{locale === 'ar' ? 'كجم' : 'kg'}</span></p>
                  </div>
                  <div className="p-4 bg-gradient-to-br from-purple-50 to-purple-100/50 dark:from-purple-950 dark:to-purple-900/50 rounded-lg border border-purple-200 dark:border-purple-800">
                    <p className="text-xs text-purple-700 dark:text-purple-300 mb-1 font-medium">{t.projects.speed}</p>
                    <p className="text-2xl font-bold text-purple-900 dark:text-purple-100">{spec.speedMps} <span className="text-sm">{locale === 'ar' ? 'م/ث' : 'm/s'}</span></p>
                  </div>
                  <div className="p-4 bg-gradient-to-br from-green-50 to-green-100/50 dark:from-green-950 dark:to-green-900/50 rounded-lg border border-green-200 dark:border-green-800">
                    <p className="text-xs text-green-700 dark:text-green-300 mb-1 font-medium">{t.projects.stops}</p>
                    <p className="text-2xl font-bold text-green-900 dark:text-green-100">{spec.stops}</p>
                  </div>
                  <div className="p-4 bg-muted/50 rounded-lg border">
                    <p className="text-xs text-muted-foreground mb-1 font-medium">{t.projects.doorType}</p>
                    <p className="font-semibold">{spec.doorType}</p>
                  </div>
                  <div className="p-4 bg-muted/50 rounded-lg border">
                    <p className="text-xs text-muted-foreground mb-1 font-medium">{t.projects.machineType}</p>
                    <p className="font-semibold">{spec.machineType}</p>
                  </div>
                  <div className="p-4 bg-muted/50 rounded-lg border">
                    <p className="text-xs text-muted-foreground mb-1 font-medium">{t.projects.controlType}</p>
                    <p className="font-semibold">{spec.controlType}</p>
                  </div>
                  {spec.cabinType && (
                    <div className="p-4 bg-muted/50 rounded-lg border">
                      <p className="text-xs text-muted-foreground mb-1 font-medium">{t.projects.cabinType}</p>
                      <p className="font-semibold">{spec.cabinType}</p>
                    </div>
                  )}
                  {spec.driveType && (
                    <div className="p-4 bg-muted/50 rounded-lg border">
                      <p className="text-xs text-muted-foreground mb-1 font-medium">{t.projects.driveType}</p>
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
