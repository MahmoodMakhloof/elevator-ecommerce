"use client";

import { useEffect, useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { apiClient } from "@/lib/api/client";
import { useRouter } from "next/navigation";
import { Package, Calendar, User, DollarSign, Eye } from "lucide-react";

interface Project {
  id: string;
  name: string;
  description?: string;
  status: string;
  buildingsCount: number;
  floorsPerBuilding: number;
  elevatorsCount: number;
  bomConfirmedAt?: string;
  customer: {
    id: string;
    name: string;
    email: string;
    phone?: string;
  };
  bomItems: any[];
  order?: {
    id: string;
    orderNumber: string;
    total: number;
    currency: string;
    status: string;
    paymentStatus: string;
  };
  createdAt: string;
}

export default function TraderProjectsPage() {
  const [projects, setProjects] = useState<Project[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<string>("all");
  const router = useRouter();

  useEffect(() => {
    loadProjects();
  }, [filter]);

  const loadProjects = async () => {
    try {
      setLoading(true);
      const response = await apiClient.get("/traders/projects/my-projects", {
        params: filter !== "all" ? { status: filter } : {},
      });
      setProjects(response.projects || []);
    } catch (error) {
      console.error("Failed to load projects:", error);
    } finally {
      setLoading(false);
    }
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

  return (
    <div className="container mx-auto p-6 space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold">مشاريعي</h1>
          <p className="text-muted-foreground">المشاريع المعينة لك</p>
        </div>
      </div>

      {/* Filters */}
      <div className="flex gap-2 flex-wrap">
        <Button
          variant={filter === "all" ? "default" : "outline"}
          onClick={() => setFilter("all")}
          size="sm"
        >
          الكل ({projects.length})
        </Button>
        <Button
          variant={filter === "ORDERED" ? "default" : "outline"}
          onClick={() => setFilter("ORDERED")}
          size="sm"
        >
          تم الطلب
        </Button>
        <Button
          variant={filter === "QUOTED" ? "default" : "outline"}
          onClick={() => setFilter("QUOTED")}
          size="sm"
        >
          تم تقديم العروض
        </Button>
      </div>

      {/* Projects List */}
      {projects.length === 0 ? (
        <Card>
          <CardContent className="py-12 text-center">
            <Package className="h-12 w-12 mx-auto text-muted-foreground mb-4" />
            <p className="text-lg font-medium">لا توجد مشاريع</p>
            <p className="text-sm text-muted-foreground">
              لم يتم تعيين أي مشاريع لك بعد
            </p>
          </CardContent>
        </Card>
      ) : (
        <div className="grid gap-4">
          {projects.map((project) => (
            <Card key={project.id} className="hover:shadow-lg transition-shadow">
              <CardContent className="p-6">
                <div className="flex items-start justify-between mb-4">
                  <div className="flex-1">
                    <div className="flex items-center gap-3 mb-2">
                      <h3 className="text-xl font-semibold">{project.name}</h3>
                      <Badge className={getStatusColor(project.status)}>
                        {getStatusLabel(project.status)}
                      </Badge>
                    </div>
                    {project.description && (
                      <p className="text-sm text-muted-foreground mb-3">
                        {project.description}
                      </p>
                    )}
                  </div>
                  <Button
                    onClick={() =>
                      router.push(`/dashboard/projects/${project.id}`)
                    }
                    size="sm"
                  >
                    <Eye className="h-4 w-4 mr-2" />
                    عرض التفاصيل
                  </Button>
                </div>

                {/* Project Info Grid */}
                <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-4">
                  <div className="flex items-center gap-2 text-sm">
                    <Package className="h-4 w-4 text-muted-foreground" />
                    <div>
                      <p className="text-xs text-muted-foreground">المباني</p>
                      <p className="font-medium">{project.buildingsCount}</p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 text-sm">
                    <Package className="h-4 w-4 text-muted-foreground" />
                    <div>
                      <p className="text-xs text-muted-foreground">الأدوار</p>
                      <p className="font-medium">{project.floorsPerBuilding}</p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 text-sm">
                    <Package className="h-4 w-4 text-muted-foreground" />
                    <div>
                      <p className="text-xs text-muted-foreground">المصاعد</p>
                      <p className="font-medium">{project.elevatorsCount}</p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 text-sm">
                    <Package className="h-4 w-4 text-muted-foreground" />
                    <div>
                      <p className="text-xs text-muted-foreground">المواد</p>
                      <p className="font-medium">{project.bomItems.length}</p>
                    </div>
                  </div>
                </div>

                {/* Customer Info */}
                <div className="flex items-center gap-4 p-3 bg-muted rounded-lg mb-4">
                  <User className="h-5 w-5 text-muted-foreground" />
                  <div className="flex-1">
                    <p className="text-sm font-medium">{project.customer.name}</p>
                    <p className="text-xs text-muted-foreground">
                      {project.customer.email}
                    </p>
                  </div>
                  {project.customer.phone && (
                    <p className="text-sm text-muted-foreground">
                      {project.customer.phone}
                    </p>
                  )}
                </div>

                {/* Order Info */}
                {project.order && (
                  <div className="flex items-center justify-between p-3 bg-green-50 dark:bg-green-950 rounded-lg border border-green-200 dark:border-green-800">
                    <div className="flex items-center gap-3">
                      <DollarSign className="h-5 w-5 text-green-600" />
                      <div>
                        <p className="text-sm font-medium text-green-900 dark:text-green-100">
                          {project.order.orderNumber}
                        </p>
                        <p className="text-xs text-green-700 dark:text-green-300">
                          {project.order.total.toFixed(2)} {project.order.currency}
                        </p>
                      </div>
                    </div>
                    <div className="flex gap-2">
                      <Badge variant="outline" className="text-xs">
                        {project.order.status}
                      </Badge>
                      <Badge variant="outline" className="text-xs">
                        {project.order.paymentStatus}
                      </Badge>
                    </div>
                  </div>
                )}

                {/* Date */}
                <div className="flex items-center gap-2 text-xs text-muted-foreground mt-4">
                  <Calendar className="h-3 w-3" />
                  <span>
                    تم الإنشاء:{" "}
                    {new Date(project.createdAt).toLocaleDateString("ar-EG")}
                  </span>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
