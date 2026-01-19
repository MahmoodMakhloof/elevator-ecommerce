"use client";

import { useEffect, useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { apiClient } from "@/lib/api/client";
import { useRouter } from "next/navigation";
import {
  Package,
  Calendar,
  User,
  DollarSign,
  Eye,
  Search,
  TrendingUp,
} from "lucide-react";

interface ProjectStats {
  total: number;
  byStatus: {
    draft: number;
    pendingQuotes: number;
    quoted: number;
    ordered: number;
    cancelled: number;
  };
}

interface Project {
  id: string;
  name: string;
  description?: string;
  status: string;
  buildingsCount: number;
  floorsPerBuilding: number;
  elevatorsCount: number;
  customer: {
    id: string;
    name: string;
    email: string;
  };
  assignedTrader?: {
    id: string;
    companyName: string;
  };
  order?: {
    id: string;
    orderNumber: string;
    total: number;
    currency: string;
    status: string;
  };
  offersCount: number;
  createdAt: string;
}

export default function AdminProjectsPage() {
  const [projects, setProjects] = useState<Project[]>([]);
  const [stats, setStats] = useState<ProjectStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<string>("all");
  const [search, setSearch] = useState("");
  const router = useRouter();

  useEffect(() => {
    loadStats();
  }, []);

  useEffect(() => {
    loadProjects();
  }, [filter, search]);

  const loadStats = async () => {
    try {
      const response = await apiClient.get("/admin/projects/stats");
      setStats(response);
    } catch (error) {
      console.error("Failed to load stats:", error);
    }
  };

  const loadProjects = async () => {
    try {
      setLoading(true);
      const params: any = {};
      if (filter !== "all") params.status = filter;
      if (search) params.search = search;

      const response = await apiClient.get("/admin/projects", { params });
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

  return (
    <div className="container mx-auto p-6 space-y-6">
      {/* Header */}
      <div>
        <h1 className="text-3xl font-bold">إدارة المشاريع</h1>
        <p className="text-muted-foreground">جميع المشاريع في النظام</p>
      </div>

      {/* Stats Cards */}
      {stats && (
        <div className="grid md:grid-cols-5 gap-4">
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-medium text-muted-foreground">
                إجمالي المشاريع
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="flex items-center gap-2">
                <TrendingUp className="h-4 w-4 text-primary" />
                <p className="text-2xl font-bold">{stats.total}</p>
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-medium text-muted-foreground">
                مسودة
              </CardTitle>
            </CardHeader>
            <CardContent>
              <p className="text-2xl font-bold">{stats.byStatus.draft}</p>
            </CardContent>
          </Card>
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-medium text-muted-foreground">
                في انتظار العروض
              </CardTitle>
            </CardHeader>
            <CardContent>
              <p className="text-2xl font-bold">
                {stats.byStatus.pendingQuotes}
              </p>
            </CardContent>
          </Card>
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-medium text-muted-foreground">
                تم تقديم العروض
              </CardTitle>
            </CardHeader>
            <CardContent>
              <p className="text-2xl font-bold">{stats.byStatus.quoted}</p>
            </CardContent>
          </Card>
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-medium text-muted-foreground">
                تم الطلب
              </CardTitle>
            </CardHeader>
            <CardContent>
              <p className="text-2xl font-bold text-green-600">
                {stats.byStatus.ordered}
              </p>
            </CardContent>
          </Card>
        </div>
      )}

      {/* Filters and Search */}
      <div className="flex flex-col md:flex-row gap-4">
        <div className="flex gap-2 flex-wrap flex-1">
          <Button
            variant={filter === "all" ? "default" : "outline"}
            onClick={() => setFilter("all")}
            size="sm"
          >
            الكل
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
          <Button
            variant={filter === "DRAFT" ? "default" : "outline"}
            onClick={() => setFilter("DRAFT")}
            size="sm"
          >
            مسودة
          </Button>
        </div>
        <div className="relative w-full md:w-64">
          <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <Input
            placeholder="بحث..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="pl-10"
          />
        </div>
      </div>

      {/* Projects List */}
      {loading ? (
        <div className="flex items-center justify-center py-12">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary"></div>
        </div>
      ) : projects.length === 0 ? (
        <Card>
          <CardContent className="py-12 text-center">
            <Package className="h-12 w-12 mx-auto text-muted-foreground mb-4" />
            <p className="text-lg font-medium">لا توجد مشاريع</p>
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

                {/* Project Info */}
                <div className="grid grid-cols-2 md:grid-cols-5 gap-4 mb-4">
                  <div className="text-sm">
                    <p className="text-xs text-muted-foreground">المباني</p>
                    <p className="font-medium">{project.buildingsCount}</p>
                  </div>
                  <div className="text-sm">
                    <p className="text-xs text-muted-foreground">الأدوار</p>
                    <p className="font-medium">{project.floorsPerBuilding}</p>
                  </div>
                  <div className="text-sm">
                    <p className="text-xs text-muted-foreground">المصاعد</p>
                    <p className="font-medium">{project.elevatorsCount}</p>
                  </div>
                  <div className="text-sm">
                    <p className="text-xs text-muted-foreground">العروض</p>
                    <p className="font-medium">{project.offersCount}</p>
                  </div>
                  <div className="text-sm">
                    <p className="text-xs text-muted-foreground">التاريخ</p>
                    <p className="font-medium">
                      {new Date(project.createdAt).toLocaleDateString("ar-EG", {
                        month: "short",
                        day: "numeric",
                      })}
                    </p>
                  </div>
                </div>

                {/* Customer and Trader */}
                <div className="grid md:grid-cols-2 gap-4">
                  <div className="flex items-center gap-3 p-3 bg-muted rounded-lg">
                    <User className="h-5 w-5 text-muted-foreground" />
                    <div className="flex-1 min-w-0">
                      <p className="text-xs text-muted-foreground">العميل</p>
                      <p className="text-sm font-medium truncate">
                        {project.customer.name}
                      </p>
                    </div>
                  </div>
                  {project.assignedTrader && (
                    <div className="flex items-center gap-3 p-3 bg-blue-50 dark:bg-blue-950 rounded-lg">
                      <Package className="h-5 w-5 text-blue-600" />
                      <div className="flex-1 min-w-0">
                        <p className="text-xs text-muted-foreground">المورد</p>
                        <p className="text-sm font-medium truncate">
                          {project.assignedTrader.companyName}
                        </p>
                      </div>
                    </div>
                  )}
                </div>

                {/* Order Info */}
                {project.order && (
                  <div className="mt-4 flex items-center justify-between p-3 bg-green-50 dark:bg-green-950 rounded-lg border border-green-200 dark:border-green-800">
                    <div className="flex items-center gap-3">
                      <DollarSign className="h-5 w-5 text-green-600" />
                      <div>
                        <p className="text-sm font-medium text-green-900 dark:text-green-100">
                          {project.order.orderNumber}
                        </p>
                        <p className="text-xs text-green-700 dark:text-green-300">
                          {project.order.total.toFixed(2)}{" "}
                          {project.order.currency}
                        </p>
                      </div>
                    </div>
                    <Badge variant="outline" className="text-xs">
                      {project.order.status}
                    </Badge>
                  </div>
                )}
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
