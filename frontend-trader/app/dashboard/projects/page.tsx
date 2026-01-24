"use client";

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
  RefreshCw,
  CheckCircle2,
  Clock,
  XCircle,
  FileText,
  Building2,
  Layers,
  Download,
} from "lucide-react";
import { useI18n } from "@/lib/i18n";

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
  bomConfirmedAt?: string;
  customer: {
    id: string;
    name: string;
    email: string;
    phone?: string;
  };
  assignedTrader?: {
    id: string;
    companyName: string;
  };
  bomItems: any[];
  offersCount: number;
  order?: {
    id: string;
    orderNumber: string;
    total: number;
    currency: string;
    status: string;
    itemsCount: number;
    commissionAmount?: number;
    commissionRate?: number;
    commissionAccrued?: boolean;
  };
  createdAt: string;
}

export default function TraderProjectsPage() {
  const { t } = useI18n();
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
      const response = await apiClient.get("/traders/projects/my-projects");
      const allProjects = response.projects || [];
      
      const stats: ProjectStats = {
        total: allProjects.length,
        byStatus: {
          draft: allProjects.filter((p: Project) => p.status === 'DRAFT').length,
          pendingQuotes: allProjects.filter((p: Project) => p.status === 'PENDING_QUOTES').length,
          quoted: allProjects.filter((p: Project) => p.status === 'QUOTED').length,
          ordered: allProjects.filter((p: Project) => p.status === 'ORDERED').length,
          cancelled: allProjects.filter((p: Project) => p.status === 'CANCELLED').length,
        }
      };
      setStats(stats);
    } catch (error) {
      console.error("Failed to load stats:", error);
    }
  };

  const loadProjects = async () => {
    try {
      setLoading(true);
      const params: any = {};
      if (filter !== "all") params.status = filter;

      const response = await apiClient.get("/traders/projects/my-projects", { params });
      let projectsList = response.projects || [];

      // Apply search filter
      if (search) {
        projectsList = projectsList.filter((p: Project) =>
          p.name.toLowerCase().includes(search.toLowerCase()) ||
          p.description?.toLowerCase().includes(search.toLowerCase()) ||
          p.customer.name.toLowerCase().includes(search.toLowerCase())
        );
      }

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
        projectsList.sort((a: Project, b: Project) => 
          (b.order?.total || 0) - (a.order?.total || 0)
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

  const getTotalProjectValue = () => {
    return projects
      .filter(p => p.order)
      .reduce((sum, p) => sum + (p.order?.total || 0), 0);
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

  return (
    <div className="container mx-auto p-6 space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold">{t.projects.myProjects}</h1>
          <p className="text-muted-foreground">
            {t.projects.availableProjects} • {projects.length} {t.projects.product}
          </p>
        </div>
        <div className="flex gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={handleRefresh}
            disabled={refreshing}
          >
            <RefreshCw className={`h-4 w-4 mr-2 ${refreshing ? 'animate-spin' : ''}`} />
            {t.common.refresh}
          </Button>
          <Button variant="outline" size="sm">
            <Download className="h-4 w-4 mr-2" />
            {t.common.export}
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
                {t.projects.totalProjects}
              </CardTitle>
            </CardHeader>
            <CardContent>
              <p className="text-3xl font-bold text-blue-900 dark:text-blue-100">{stats.total}</p>
              <p className="text-xs text-blue-600 dark:text-blue-400 mt-1">
                {getTotalProjectValue().toFixed(0)} EGP {t.projects.projectValue}
              </p>
            </CardContent>
          </Card>
          <Card className="hover:shadow-md transition-shadow">
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-medium text-muted-foreground flex items-center gap-2">
                <FileText className="h-4 w-4" />
                {t.projects.draft}
              </CardTitle>
            </CardHeader>
            <CardContent>
              <p className="text-2xl font-bold">{stats.byStatus.draft}</p>
              <p className="text-xs text-muted-foreground mt-1">{t.projects.inProgress}</p>
            </CardContent>
          </Card>
          <Card className="hover:shadow-md transition-shadow">
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-medium text-muted-foreground flex items-center gap-2">
                <Clock className="h-4 w-4 text-yellow-600" />
                {t.projects.status.pendingQuotes}
              </CardTitle>
            </CardHeader>
            <CardContent>
              <p className="text-2xl font-bold text-yellow-600">
                {stats.byStatus.pendingQuotes}
              </p>
              <p className="text-xs text-muted-foreground mt-1">{t.projects.pending}</p>
            </CardContent>
          </Card>
          <Card className="hover:shadow-md transition-shadow">
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-medium text-muted-foreground flex items-center gap-2">
                <Package className="h-4 w-4 text-blue-600" />
                {t.projects.quotesSubmitted}
              </CardTitle>
            </CardHeader>
            <CardContent>
              <p className="text-2xl font-bold text-blue-600">{stats.byStatus.quoted}</p>
              <p className="text-xs text-muted-foreground mt-1">{t.projects.readyToOrder}</p>
            </CardContent>
          </Card>
          <Card className="bg-gradient-to-br from-green-50 to-green-100 dark:from-green-950 dark:to-green-900 border-green-200 dark:border-green-800">
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-medium text-green-700 dark:text-green-300 flex items-center gap-2">
                <CheckCircle2 className="h-4 w-4" />
                {t.projects.status.ordered}
              </CardTitle>
            </CardHeader>
            <CardContent>
              <p className="text-2xl font-bold text-green-900 dark:text-green-100">
                {stats.byStatus.ordered}
              </p>
              <p className="text-xs text-green-600 dark:text-green-400 mt-1">{t.projects.active}</p>
            </CardContent>
          </Card>
          <Card className="hover:shadow-md transition-shadow">
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-medium text-muted-foreground flex items-center gap-2">
                <XCircle className="h-4 w-4 text-red-600" />
                {t.projects.status.cancelled}
              </CardTitle>
            </CardHeader>
            <CardContent>
              <p className="text-2xl font-bold text-red-600">{stats.byStatus.cancelled}</p>
              <p className="text-xs text-muted-foreground mt-1">{t.projects.inactive}</p>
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
                {t.common.allOrders} ({stats?.total || 0})
              </Button>
              <Button
                variant={filter === "ORDERED" ? "default" : "outline"}
                onClick={() => setFilter("ORDERED")}
                size="sm"
                className="gap-1"
              >
                <CheckCircle2 className="h-3 w-3" />
                {t.projects.status.ordered} ({stats?.byStatus.ordered || 0})
              </Button>
              <Button
                variant={filter === "QUOTED" ? "default" : "outline"}
                onClick={() => setFilter("QUOTED")}
                size="sm"
                className="gap-1"
              >
                <Package className="h-3 w-3" />
                {t.projects.status.quoted} ({stats?.byStatus.quoted || 0})
              </Button>
              <Button
                variant={filter === "PENDING_QUOTES" ? "default" : "outline"}
                onClick={() => setFilter("PENDING_QUOTES")}
                size="sm"
                className="gap-1"
              >
                <Clock className="h-3 w-3" />
                {t.projects.status.pendingQuotes} ({stats?.byStatus.pendingQuotes || 0})
              </Button>
            </div>
            <div className="flex gap-2">
              <Select value={sortBy} onValueChange={setSortBy}>
                <SelectTrigger className="w-[180px]">
                  <SelectValue placeholder={t.common.sortBy} />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="newest">{t.common.newest}</SelectItem>
                  <SelectItem value="oldest">{t.common.oldest}</SelectItem>
                  <SelectItem value="value">{t.projects.highestValue}</SelectItem>
                </SelectContent>
              </Select>
              <div className="relative w-full md:w-64">
                <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                <Input
                  placeholder={t.projects.searchProjects}
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  className="pl-10"
                />
              </div>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Projects List */}
      {projects.length === 0 ? (
        <Card>
          <CardContent className="py-12 text-center">
            <Package className="h-12 w-12 mx-auto text-muted-foreground mb-4" />
            <p className="text-lg font-medium">{t.projects.noProjects}</p>
            <p className="text-sm text-muted-foreground">
              {t.projects.noProjectsDescription}
            </p>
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
                      {project.order?.commissionAccrued && (
                        <Badge variant="outline" className="bg-green-50 text-green-700 border-green-300">
                          <CheckCircle2 className="h-3 w-3 mr-1" />
                          {t.projects.commissionAccrued}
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
                    <Eye className="h-4 w-4 mr-2" />
                    {t.projects.projectDetails}
                  </Button>
                </div>

                {/* Project Info Grid */}
                <div className="grid grid-cols-2 md:grid-cols-6 gap-3 mb-4">
                  <div className="flex items-center gap-2 p-2 bg-muted/50 rounded-lg">
                    <Building2 className="h-4 w-4 text-muted-foreground" />
                    <div>
                      <p className="text-xs text-muted-foreground">{t.projects.buildings}</p>
                      <p className="font-semibold">{project.buildingsCount}</p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 p-2 bg-muted/50 rounded-lg">
                    <Layers className="h-4 w-4 text-muted-foreground" />
                    <div>
                      <p className="text-xs text-muted-foreground">{t.projects.floors}</p>
                      <p className="font-semibold">{project.floorsPerBuilding}</p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 p-2 bg-muted/50 rounded-lg">
                    <Package className="h-4 w-4 text-muted-foreground" />
                    <div>
                      <p className="text-xs text-muted-foreground">{t.projects.elevators}</p>
                      <p className="font-semibold">{project.elevatorsCount}</p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 p-2 bg-muted/50 rounded-lg">
                    <FileText className="h-4 w-4 text-muted-foreground" />
                    <div>
                      <p className="text-xs text-muted-foreground">{t.common.items}</p>
                      <p className="font-semibold">{project.bomItems.length}</p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 p-2 bg-muted/50 rounded-lg">
                    <Calendar className="h-4 w-4 text-muted-foreground" />
                    <div>
                      <p className="text-xs text-muted-foreground">{t.projects.date}</p>
                      <p className="font-semibold text-xs">
                        {new Date(project.createdAt).toLocaleDateString("ar-EG", {
                          month: "short",
                          day: "numeric",
                          year: "2-digit",
                        })}
                      </p>
                    </div>
                  </div>
                  {project.order && (
                    <div className="flex items-center gap-2 p-2 bg-green-50 dark:bg-green-950 rounded-lg">
                      <DollarSign className="h-4 w-4 text-green-600" />
                      <div>
                        <p className="text-xs text-green-700 dark:text-green-300">{t.projects.value}</p>
                        <p className="font-semibold text-green-900 dark:text-green-100 text-xs">
                          {project.order.total.toLocaleString()} EGP
                        </p>
                      </div>
                    </div>
                  )}
                </div>

                {/* Customer Info */}
                <div className="flex items-center gap-3 p-3 bg-gradient-to-r from-blue-50 to-blue-100/50 dark:from-blue-950 dark:to-blue-900/50 rounded-lg border border-blue-200 dark:border-blue-800 mb-4">
                  <div className="p-2 bg-blue-100 dark:bg-blue-900 rounded-full">
                    <User className="h-4 w-4 text-blue-600 dark:text-blue-400" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-xs text-blue-700 dark:text-blue-300 font-medium">{t.projects.customer}</p>
                    <p className="text-sm font-semibold truncate text-blue-900 dark:text-blue-100">
                      {project.customer.name}
                    </p>
                    <p className="text-xs text-blue-600 dark:text-blue-400 truncate">
                      {project.customer.email}
                    </p>
                  </div>
                  {project.customer.phone && (
                    <p className="text-sm text-blue-700 dark:text-blue-300" dir="ltr">
                      {project.customer.phone}
                    </p>
                  )}
                </div>

                {/* Order Info */}
                {project.order && (
                  <div className="p-4 bg-gradient-to-r from-green-50 to-emerald-50 dark:from-green-950 dark:to-emerald-950 rounded-lg border border-green-200 dark:border-green-800">
                    <div className="flex items-center justify-between mb-2">
                      <div className="flex items-center gap-3">
                        <div className="p-2 bg-green-100 dark:bg-green-900 rounded-full">
                          <DollarSign className="h-5 w-5 text-green-600 dark:text-green-400" />
                        </div>
                        <div>
                          <p className="text-sm font-semibold text-green-900 dark:text-green-100">
                            {project.order.orderNumber}
                          </p>
                          <p className="text-xs text-green-700 dark:text-green-300">
                            {project.order.itemsCount || project.bomItems.length} {t.projects.product} • {project.order.total.toLocaleString()} {project.order.currency}
                          </p>
                        </div>
                      </div>
                      <Badge variant="outline" className="text-xs bg-white dark:bg-gray-900">
                        {project.order.status}
                      </Badge>
                    </div>
                    {project.order.commissionAmount && (
                      <div className="flex items-center justify-between pt-2 border-t border-green-200 dark:border-green-800">
                        <p className="text-xs text-green-700 dark:text-green-300">
                          {t.projects.platformCommission} ({project.order.commissionRate?.toFixed(2)}%)
                        </p>
                        <p className="text-sm font-bold text-green-900 dark:text-green-100">
                          {project.order.commissionAmount.toLocaleString()} EGP
                        </p>
                      </div>
                    )}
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
