"use client";

import { arabicLabel } from "@/lib/i18n";
import { useEffect, useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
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
  Filter,
  Download,
  RefreshCw,
  CheckCircle2,
  Clock,
  XCircle,
  FileText,
  Building2,
  Layers,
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

interface ProjectOrderSummary {
  id: string;
  orderNumber: string;
  total: number;
  currency: string;
  status: string;
  itemsCount: number;
  trader?: { id: string; companyName: string } | null;
  commissionRate: number | null;
  commissionAmount: number | null;
  commissionAccrued: boolean;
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
  order?: ProjectOrderSummary;
  /** One per supplier — composite awards create several */
  orders?: ProjectOrderSummary[];
  offersCount: number;
  createdAt: string;
}

export default function AdminProjectsPage() {
  const [projects, setProjects] = useState<Project[]>([]);
  const [stats, setStats] = useState<ProjectStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [filter, setFilter] = useState<string>("all");
  const [search, setSearch] = useState("");
  const [sortBy, setSortBy] = useState<string>("newest");
  const router = useRouter();

  useEffect(() => {
    loadStats();
  }, []);

  useEffect(() => {
    loadProjects();
  }, [filter, search, sortBy]);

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
      const params: any = { page: 1, limit: 100 };
      if (filter !== "all") params.status = filter;
      if (search) params.search = search;

      const response = await apiClient.get("/admin/projects", { params });
      let projectsList = response.projects || [];

      // Apply sorting
      if (sortBy === "newest") {
        projectsList.sort((a: Project, b: Project) => 
          new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
        );
      } else if (sortBy === "oldest") {
        projectsList.sort((a: Project, b: Project) => 
          new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()
        );
      } else if (sortBy === "value") {
        projectsList.sort(
          (a: Project, b: Project) => projectValue(b) - projectValue(a)
        );
      }

      setProjects(projectsList);
    } catch (error) {
      console.error("Failed to load projects:", error);
    } finally {
      setLoading(false);
    }
  };

  const handleRefresh = async () => {
    setRefreshing(true);
    await Promise.all([loadStats(), loadProjects()]);
    setRefreshing(false);
  };

  // Composite awards split a project across several supplier orders
  const projectOrders = (p: Project): ProjectOrderSummary[] =>
    p.orders ?? (p.order ? [p.order] : []);
  const projectValue = (p: Project) =>
    projectOrders(p).reduce((sum, o) => sum + (o?.total || 0), 0);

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

  const getTotalProjectValue = () => {
    return projects.reduce((sum, p) => sum + projectValue(p), 0);
  };

  return (
    <div className="container mx-auto p-6 space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold">إدارة المشاريع</h1>
          <p className="text-muted-foreground">
            جميع المشاريع في النظام • {projects.length} مشروع
          </p>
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

      {/* Stats Cards */}
      {stats && (
        <div className="grid md:grid-cols-6 gap-4">
          <Card className="bg-gradient-to-br from-blue-50 to-blue-100 dark:from-blue-950 dark:to-blue-900 border-blue-200 dark:border-blue-800">
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-medium text-blue-700 dark:text-blue-300 flex items-center gap-2">
                <TrendingUp className="h-4 w-4" />
                إجمالي المشاريع
              </CardTitle>
            </CardHeader>
            <CardContent>
              <p className="text-3xl font-bold text-blue-900 dark:text-blue-100">{stats.total}</p>
              <p className="text-xs text-blue-600 dark:text-blue-400 mt-1">
                {getTotalProjectValue().toFixed(0)} ج.م قيمة
              </p>
            </CardContent>
          </Card>
          <Card className="hover:shadow-md transition-shadow">
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-medium text-muted-foreground flex items-center gap-2">
                <FileText className="h-4 w-4" />
                مسودة
              </CardTitle>
            </CardHeader>
            <CardContent>
              <p className="text-2xl font-bold">{stats.byStatus.draft}</p>
              <p className="text-xs text-muted-foreground mt-1">قيد الإنشاء</p>
            </CardContent>
          </Card>
          <Card className="hover:shadow-md transition-shadow">
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-medium text-muted-foreground flex items-center gap-2">
                <Clock className="h-4 w-4 text-yellow-600" />
                في انتظار العروض
              </CardTitle>
            </CardHeader>
            <CardContent>
              <p className="text-2xl font-bold text-yellow-600">
                {stats.byStatus.pendingQuotes}
              </p>
              <p className="text-xs text-muted-foreground mt-1">منتظرة</p>
            </CardContent>
          </Card>
          <Card className="hover:shadow-md transition-shadow">
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-medium text-muted-foreground flex items-center gap-2">
                <Package className="h-4 w-4 text-blue-600" />
                تم تقديم العروض
              </CardTitle>
            </CardHeader>
            <CardContent>
              <p className="text-2xl font-bold text-blue-600">{stats.byStatus.quoted}</p>
              <p className="text-xs text-muted-foreground mt-1">جاهزة للطلب</p>
            </CardContent>
          </Card>
          <Card className="bg-gradient-to-br from-green-50 to-green-100 dark:from-green-950 dark:to-green-900 border-green-200 dark:border-green-800">
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-medium text-green-700 dark:text-green-300 flex items-center gap-2">
                <CheckCircle2 className="h-4 w-4" />
                تم الطلب
              </CardTitle>
            </CardHeader>
            <CardContent>
              <p className="text-2xl font-bold text-green-900 dark:text-green-100">
                {stats.byStatus.ordered}
              </p>
              <p className="text-xs text-green-600 dark:text-green-400 mt-1">نشطة</p>
            </CardContent>
          </Card>
          <Card className="hover:shadow-md transition-shadow">
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-medium text-muted-foreground flex items-center gap-2">
                <XCircle className="h-4 w-4 text-red-600" />
                ملغية
              </CardTitle>
            </CardHeader>
            <CardContent>
              <p className="text-2xl font-bold text-red-600">{stats.byStatus.cancelled}</p>
              <p className="text-xs text-muted-foreground mt-1">غير نشطة</p>
            </CardContent>
          </Card>
        </div>
      )}

      {/* Filters and Search */}
      <Card>
        <CardContent className="pt-6">
          <div className="flex flex-col md:flex-row gap-4">
            <div className="flex gap-2 flex-wrap flex-1">
              <Button
                variant={filter === "all" ? "default" : "outline"}
                onClick={() => setFilter("all")}
                size="sm"
              >
                الكل ({stats?.total || 0})
              </Button>
              <Button
                variant={filter === "ORDERED" ? "default" : "outline"}
                onClick={() => setFilter("ORDERED")}
                size="sm"
                className="gap-1"
              >
                <CheckCircle2 className="h-3 w-3" />
                تم الطلب ({stats?.byStatus.ordered || 0})
              </Button>
              <Button
                variant={filter === "QUOTED" ? "default" : "outline"}
                onClick={() => setFilter("QUOTED")}
                size="sm"
                className="gap-1"
              >
                <Package className="h-3 w-3" />
                تم تقديم العروض ({stats?.byStatus.quoted || 0})
              </Button>
              <Button
                variant={filter === "PENDING_QUOTES" ? "default" : "outline"}
                onClick={() => setFilter("PENDING_QUOTES")}
                size="sm"
                className="gap-1"
              >
                <Clock className="h-3 w-3" />
                في انتظار العروض ({stats?.byStatus.pendingQuotes || 0})
              </Button>
              <Button
                variant={filter === "DRAFT" ? "default" : "outline"}
                onClick={() => setFilter("DRAFT")}
                size="sm"
                className="gap-1"
              >
                <FileText className="h-3 w-3" />
                مسودة ({stats?.byStatus.draft || 0})
              </Button>
            </div>
            <div className="flex gap-2">
              <Select value={sortBy} onValueChange={setSortBy}>
                <SelectTrigger className="w-[180px]">
                  <SelectValue placeholder="ترتيب حسب" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="newest">الأحدث أولاً</SelectItem>
                  <SelectItem value="oldest">الأقدم أولاً</SelectItem>
                  <SelectItem value="value">الأعلى قيمة</SelectItem>
                </SelectContent>
              </Select>
              <div className="relative w-full md:w-64">
                <Search className="absolute start-3 top-1/2 transform -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                <Input
                  placeholder="بحث في المشاريع..."
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  className="ps-10"
                />
              </div>
            </div>
          </div>
        </CardContent>
      </Card>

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
            <Card key={project.id} className="hover:shadow-lg transition-all hover:border-primary/50">
              <CardContent className="p-6">
                <div className="flex items-start justify-between mb-4">
                  <div className="flex-1">
                    <div className="flex items-center gap-3 mb-2 flex-wrap">
                      <h3 className="text-xl font-semibold">{project.name}</h3>
                      <Badge className={getStatusColor(project.status)}>
                        {getStatusLabel(project.status)}
                      </Badge>
                      {projectOrders(project).some((o) => o.commissionAccrued) && (
                        <Badge variant="outline" className="bg-green-50 text-green-700 border-green-300">
                          <CheckCircle2 className="h-3 w-3 me-1" />
                          عمولة مستحقة
                        </Badge>
                      )}
                    </div>
                    {project.description && (
                      <p className="text-sm text-muted-foreground mb-3 line-clamp-2">
                        {project.description}
                      </p>
                    )}
                  </div>
                  <Button
                    onClick={() =>
                      router.push(`/dashboard/projects/${project.id}`)
                    }
                    size="sm"
                    className="shrink-0"
                  >
                    <Eye className="h-4 w-4 me-2" />
                    عرض التفاصيل
                  </Button>
                </div>

                {/* Project Info Grid */}
                <div className="grid grid-cols-2 md:grid-cols-6 gap-3 mb-4">
                  <div className="flex items-center gap-2 p-2 bg-muted/50 rounded-lg">
                    <Building2 className="h-4 w-4 text-muted-foreground" />
                    <div>
                      <p className="text-xs text-muted-foreground">المباني</p>
                      <p className="font-semibold">{project.buildingsCount}</p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 p-2 bg-muted/50 rounded-lg">
                    <Layers className="h-4 w-4 text-muted-foreground" />
                    <div>
                      <p className="text-xs text-muted-foreground">الأدوار</p>
                      <p className="font-semibold">{project.floorsPerBuilding}</p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 p-2 bg-muted/50 rounded-lg">
                    <Package className="h-4 w-4 text-muted-foreground" />
                    <div>
                      <p className="text-xs text-muted-foreground">المصاعد</p>
                      <p className="font-semibold">{project.elevatorsCount}</p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 p-2 bg-muted/50 rounded-lg">
                    <FileText className="h-4 w-4 text-muted-foreground" />
                    <div>
                      <p className="text-xs text-muted-foreground">العروض</p>
                      <p className="font-semibold">{project.offersCount}</p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 p-2 bg-muted/50 rounded-lg">
                    <Calendar className="h-4 w-4 text-muted-foreground" />
                    <div>
                      <p className="text-xs text-muted-foreground">التاريخ</p>
                      <p className="font-semibold text-xs">
                        {new Date(project.createdAt).toLocaleDateString("ar-EG", {
                          month: "short",
                          day: "numeric",
                          year: "2-digit",
                        })}
                      </p>
                    </div>
                  </div>
                  {projectOrders(project).length > 0 && (
                    <div className="flex items-center gap-2 p-2 bg-green-50 dark:bg-green-950 rounded-lg">
                      <DollarSign className="h-4 w-4 text-green-600" />
                      <div>
                        <p className="text-xs text-green-700 dark:text-green-300">القيمة</p>
                        <p className="font-semibold text-green-900 dark:text-green-100 text-xs">
                          {projectValue(project).toLocaleString("ar-EG")} ج.م
                        </p>
                      </div>
                    </div>
                  )}
                </div>

                {/* Customer and Trader */}
                <div className="grid md:grid-cols-2 gap-3">
                  <div className="flex items-center gap-3 p-3 bg-gradient-to-r from-blue-50 to-blue-100/50 dark:from-blue-950 dark:to-blue-900/50 rounded-lg border border-blue-200 dark:border-blue-800">
                    <div className="p-2 bg-blue-100 dark:bg-blue-900 rounded-full">
                      <User className="h-4 w-4 text-blue-600 dark:text-blue-400" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="text-xs text-blue-700 dark:text-blue-300 font-medium">العميل</p>
                      <p className="text-sm font-semibold truncate text-blue-900 dark:text-blue-100">
                        {project.customer.name}
                      </p>
                      <p className="text-xs text-blue-600 dark:text-blue-400 truncate">
                        {project.customer.email}
                      </p>
                    </div>
                  </div>
                  {project.assignedTrader ? (
                    <div className="flex items-center gap-3 p-3 bg-gradient-to-r from-purple-50 to-purple-100/50 dark:from-purple-950 dark:to-purple-900/50 rounded-lg border border-purple-200 dark:border-purple-800">
                      <div className="p-2 bg-purple-100 dark:bg-purple-900 rounded-full">
                        <Package className="h-4 w-4 text-purple-600 dark:text-purple-400" />
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="text-xs text-purple-700 dark:text-purple-300 font-medium">المورد المعين</p>
                        <p className="text-sm font-semibold truncate text-purple-900 dark:text-purple-100">
                          {project.assignedTrader.companyName}
                        </p>
                      </div>
                    </div>
                  ) : projectOrders(project).length > 1 ? (
                    <div className="flex items-center gap-3 p-3 bg-gradient-to-r from-purple-50 to-purple-100/50 dark:from-purple-950 dark:to-purple-900/50 rounded-lg border border-purple-200 dark:border-purple-800">
                      <div className="p-2 bg-purple-100 dark:bg-purple-900 rounded-full">
                        <Package className="h-4 w-4 text-purple-600 dark:text-purple-400" />
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="text-xs text-purple-700 dark:text-purple-300 font-medium">موردون متعددون (عرض مركّب)</p>
                        <p className="text-sm font-semibold truncate text-purple-900 dark:text-purple-100">
                          {projectOrders(project)
                            .map((o) => o.trader?.companyName)
                            .filter(Boolean)
                            .join('، ')}
                        </p>
                      </div>
                    </div>
                  ) : (
                    <div className="flex items-center gap-3 p-3 bg-muted/50 rounded-lg border border-dashed">
                      <Package className="h-5 w-5 text-muted-foreground" />
                      <div className="flex-1">
                        <p className="text-sm text-muted-foreground">لم يتم تعيين مورد بعد</p>
                      </div>
                    </div>
                  )}
                </div>

                {/* Order Info — one row per supplier order */}
                {projectOrders(project).map((order) => (
                  <div key={order.id} className="mt-4 p-4 bg-gradient-to-r from-green-50 to-emerald-50 dark:from-green-950 dark:to-emerald-950 rounded-lg border border-green-200 dark:border-green-800">
                    <div className="flex items-center justify-between mb-2">
                      <div className="flex items-center gap-3">
                        <div className="p-2 bg-green-100 dark:bg-green-900 rounded-full">
                          <DollarSign className="h-5 w-5 text-green-600 dark:text-green-400" />
                        </div>
                        <div>
                          <p className="text-sm font-semibold text-green-900 dark:text-green-100">
                            {order.orderNumber}
                            {order.trader?.companyName && (
                              <span className="ms-2 text-xs font-normal text-green-700 dark:text-green-300">
                                ({order.trader.companyName})
                              </span>
                            )}
                          </p>
                          <p className="text-xs text-green-700 dark:text-green-300">
                            {order.itemsCount} منتج • {order.total.toLocaleString("ar-EG")} {arabicLabel(order.currency)}
                          </p>
                        </div>
                      </div>
                      <Badge variant="outline" className="text-xs bg-white dark:bg-gray-900">
                        {arabicLabel(order.status)}
                      </Badge>
                    </div>
                    {order.commissionAmount && (
                      <div className="flex items-center justify-between pt-2 border-t border-green-200 dark:border-green-800">
                        <p className="text-xs text-green-700 dark:text-green-300">
                          العمولة ({(order.commissionRate ?? 0).toFixed(2)}%)
                        </p>
                        <p className="text-sm font-bold text-green-900 dark:text-green-100">
                          {order.commissionAmount.toLocaleString("ar-EG")} ج.م
                        </p>
                      </div>
                    )}
                  </div>
                ))}
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
