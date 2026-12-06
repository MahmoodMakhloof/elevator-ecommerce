"use client";

import { arabicLabel, arabicName, ADMIN_LOCALE } from "@/lib/i18n";
import { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import type { BomLineResolution } from "@/lib/types";
import { apiClient } from "@/lib/api/client";
import {
  ArrowLeft,
  Package,
  User,
  FileText,
  Building,
  Building2,
  Layers,
  Calendar,
  Mail,
  Phone,
  MapPin,
  CheckCircle2,
  RefreshCw,
  Download,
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
      DRAFT: "bg-muted-foreground",
      PENDING_QUOTES: "bg-warning",
      QUOTED: "bg-info",
      ORDERED: "bg-success",
      CANCELLED: "bg-destructive",
    };
    return colors[status] || "bg-muted-foreground";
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
              {project.bomConfirmedAt && (
                <Badge variant="outline" className="bg-success-soft text-success border-success/30">
                  <CheckCircle2 className="h-3 w-3 me-1" />
                  قائمة مواد مؤكدة
                </Badge>
              )}
            </div>
            {project.description && (
              <p className="text-muted-foreground">{project.description}</p>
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
        <Card className="border-info/30">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm flex items-center gap-2 text-info">
              <Building2 className="h-4 w-4" />
              المباني
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-3xl font-bold text-info">{project.buildingsCount}</p>
            <p className="text-xs text-info mt-1">عدد المباني</p>
          </CardContent>
        </Card>
        <Card className="border-primary/30">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm flex items-center gap-2 text-primary">
              <Layers className="h-4 w-4" />
              الأدوار
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-3xl font-bold text-primary">{project.floorsPerBuilding}</p>
            <p className="text-xs text-primary mt-1">لكل مبنى</p>
          </CardContent>
        </Card>
        <Card className="border-success/30">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm flex items-center gap-2 text-success">
              <Package className="h-4 w-4" />
              المصاعد
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-3xl font-bold text-success">{project.elevatorsCount}</p>
            <p className="text-xs text-success mt-1">إجمالي المصاعد</p>
          </CardContent>
        </Card>
        <Card className="border-warning/30">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm flex items-center gap-2 text-warning-text">
              <FileText className="h-4 w-4" />
              البنود
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-3xl font-bold text-warning-text">{project.bomItems?.length || 0}</p>
            <p className="text-xs text-warning-text mt-1">بنود قائمة المواد</p>
          </CardContent>
        </Card>
      </div>

      <div className="grid md:grid-cols-2 gap-6">
        {/* Customer Info */}
        <Card className="border-info/30">
          <CardHeader className="">
            <CardTitle className="flex items-center gap-2 text-info">
              <div className="p-2 bg-info-soft rounded-full">
                <User className="h-5 w-5 text-info" />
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
                <p className="font-medium text-info">{project.customer.email}</p>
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
                  {new Date(project.createdAt).toLocaleDateString(ADMIN_LOCALE, {
                    year: "numeric",
                    month: "long",
                    day: "numeric",
                  })}
                </p>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Supplier of a legacy award (Montra-managed awarding is archived, docs/ARCHIVE.md) */}
        {project.assignedTrader ? (
          <Card className="border-primary/30">
            <CardHeader className="">
              <CardTitle className="flex items-center gap-2 text-primary">
                <div className="p-2 bg-primary/10 rounded-full">
                  <Package className="h-5 w-5 text-primary" />
                </div>
                المورد المُرسّى عليه (النظام القديم)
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
                      <p className="font-medium text-primary">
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
        ) : null}
      </div>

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
                className="flex items-center justify-between p-4 bg-muted/40 rounded-lg border hover:border-primary/50 transition-colors"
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
                  <div className="p-4 rounded-lg border border-info/30">
                    <p className="text-xs text-info mb-1 font-medium">الحمولة</p>
                    <p className="text-2xl font-bold text-info">{spec.capacityKg} <span className="text-sm">كجم</span></p>
                  </div>
                  <div className="p-4 rounded-lg border border-primary/30">
                    <p className="text-xs text-primary mb-1 font-medium">السرعة</p>
                    <p className="text-2xl font-bold text-primary">{spec.speedMps} <span className="text-sm">م/ث</span></p>
                  </div>
                  <div className="p-4 rounded-lg border border-success/30">
                    <p className="text-xs text-success mb-1 font-medium">عدد الوقفات</p>
                    <p className="text-2xl font-bold text-success">{spec.stops}</p>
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
