"use client";

import { arabicName } from "@/lib/i18n";

import { useState, useEffect, useMemo } from "react";
import { apiClient } from "@/lib/api/client";
import { StockSummaryItem, Category } from "@/lib/types";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { formatCurrency } from "@/lib/utils";
import {
  Search,
  RefreshCw,
  Package,
  AlertTriangle,
  CheckCircle2,
  XCircle,
  TrendingUp,
  Download,
  Filter,
  X,
  Edit,
  Save,
  X as XIcon,
  Warehouse,
  DollarSign,
  Users,
  AlertCircle,
} from "lucide-react";
import { toast } from "react-hot-toast";
import Image from "next/image";

interface StockSummary {
  items: StockSummaryItem[];
  count: number;
}

export default function StockPage() {
  const [stockData, setStockData] = useState<StockSummaryItem[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState<"all" | "EMPTY" | "LOW" | "OK">("all");
  const [editingMinStock, setEditingMinStock] = useState<string | null>(null);
  const [editingValue, setEditingValue] = useState<number>(0);

  const loadStockData = async () => {
    setLoading(true);
    try {
      const params: any = {};
      if (searchQuery) params.search = searchQuery;
      if (categoryFilter !== "all") params.categoryId = categoryFilter;
      if (statusFilter !== "all") params.status = statusFilter;

      const [stockResponse, categoriesData] = await Promise.all([
        apiClient.getStockSummary(params),
        apiClient.getCategories(),
      ]);

      setStockData(stockResponse.items || []);
      setCategories(categoriesData || []);
    } catch (error: any) {
      console.error("Error loading stock data:", error);
      toast.error(error?.response?.data?.message || "تعذر تحميل بيانات المخزون");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadStockData();
  }, [categoryFilter, statusFilter]);

  const handleSearch = () => {
    loadStockData();
  };

  const handleUpdateMinStock = async (itemId: string) => {
    if (editingValue < 0) {
      toast.error("لا يمكن أن يكون الحد الأدنى للمخزون سالبًا");
      return;
    }

    try {
      await apiClient.updateItemMinStock(itemId, editingValue);
      toast.success("تم تحديث الحد الأدنى للمخزون بنجاح");
      setEditingMinStock(null);
      loadStockData();
    } catch (error: any) {
      console.error("Error updating min stock:", error);
      toast.error(error?.response?.data?.message || "تعذر تحديث الحد الأدنى للمخزون");
    }
  };

  const startEditing = (item: StockSummaryItem) => {
    setEditingMinStock(item.itemId);
    setEditingValue(item.minStock);
  };

  const cancelEditing = () => {
    setEditingMinStock(null);
    setEditingValue(0);
  };

  const summary = useMemo(() => {
    const totalItems = stockData.length;
    const emptyStock = stockData.filter((item) => item.status === "EMPTY").length;
    const lowStock = stockData.filter((item) => item.status === "LOW").length;
    const totalStockValue = stockData.reduce(
      (sum, item) => sum + item.totalStock * item.averageSupplierPrice,
      0
    );

    return {
      totalItems,
      emptyStock,
      lowStock,
      totalStockValue,
    };
  }, [stockData]);

  const getStatusBadge = (status: StockSummaryItem["status"]) => {
    switch (status) {
      case "EMPTY":
        return (
          <Badge className="bg-red-600 hover:bg-red-700 text-white border-0">
            <XCircle className="h-3 w-3 me-1" />
            فارغ
          </Badge>
        );
      case "LOW":
        return (
          <Badge className="bg-yellow-600 hover:bg-yellow-700 text-white border-0">
            <AlertTriangle className="h-3 w-3 me-1" />
            مخزون منخفض
          </Badge>
        );
      case "OK":
        return (
          <Badge className="bg-green-600 hover:bg-green-700 text-white border-0">
            <CheckCircle2 className="h-3 w-3 me-1" />
            جيد
          </Badge>
        );
    }
  };

  const exportToCSV = () => {
    const headers = [
      "اسم الصنف",
      "التصنيف",
      "العلامة التجارية",
      "إجمالي المخزون",
      "المخزون المتاح",
      "الحد الأدنى للمخزون",
      "متوسط سعر المورد",
      "عدد التجار",
      "الحالة",
    ];

    const rows = stockData.map((item) => [
      item.itemName,
      item.categoryName,
      item.brand || "",
      item.totalStock.toString(),
      item.availableStock.toString(),
      item.minStock.toString(),
      item.averageSupplierPrice.toString(),
      item.traderCount.toString(),
      item.status,
    ]);

    const csvContent = [headers, ...rows]
      .map((row: string[]) => row.map((cell: string) => `"${cell}"`).join(","))
      .join("\n");

    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
    const link = document.createElement("a");
    const url = URL.createObjectURL(blob);
    link.setAttribute("href", url);
    link.setAttribute("download", `stock-report-${new Date().toISOString().split("T")[0]}.csv`);
    link.style.visibility = "hidden";
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);

    toast.success("تم تصدير تقرير المخزون بنجاح");
  };

  const hasActiveFilters =
    searchQuery || categoryFilter !== "all" || statusFilter !== "all";

  const clearFilters = () => {
    setSearchQuery("");
    setCategoryFilter("all");
    setStatusFilter("all");
    loadStockData();
  };

  if (loading) {
    return (
      <div className="space-y-6">
        <div>
          <Skeleton className="h-10 w-64 mb-2" />
          <Skeleton className="h-6 w-96" />
        </div>
        <div className="grid gap-4 md:grid-cols-4">
          {[1, 2, 3, 4].map((i) => (
            <Card key={i} className="border-2">
              <CardHeader className="pb-2">
                <Skeleton className="h-4 w-32" />
              </CardHeader>
              <CardContent>
                <Skeleton className="h-8 w-24" />
              </CardContent>
            </Card>
          ))}
        </div>
        <Card>
          <CardContent className="p-6">
            <Skeleton className="h-64 w-full" />
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-3xl md:text-4xl font-bold tracking-tight bg-gradient-to-r from-foreground to-foreground/70 bg-clip-text text-transparent flex items-center gap-3">
            <div className="p-2 rounded-lg bg-primary/10">
              <Warehouse className="h-8 w-8 text-primary" />
            </div>
            إدارة المخزون
          </h1>
          <p className="text-muted-foreground text-base md:text-lg mt-2">
            متابعة مخزون جميع الأصناف والتجار
          </p>
        </div>
        <div className="flex gap-2">
          <Button
            onClick={exportToCSV}
            variant="outline"
            size="sm"
            className="gap-2"
            disabled={stockData.length === 0}
          >
            <Download className="h-4 w-4" />
            تصدير CSV
          </Button>
          <Button onClick={loadStockData} variant="outline" size="sm" className="gap-2">
            <RefreshCw className="h-4 w-4" />
            تحديث
          </Button>
        </div>
      </div>

      {/* Summary Cards */}
      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
        <Card className="border-2 hover:border-primary/50 transition-all duration-300 shadow-md hover:shadow-xl hover:scale-[1.02] bg-gradient-to-br from-primary/5 to-white dark:from-primary/10 dark:to-background">
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">
              إجمالي الأصناف
            </CardTitle>
            <div className="p-2 rounded-lg bg-primary/10">
              <Package className="h-5 w-5 text-primary" />
            </div>
          </CardHeader>
          <CardContent>
            <div className="text-3xl font-bold text-primary">
              {summary.totalItems.toLocaleString("ar-EG")}
            </div>
            <p className="text-xs text-muted-foreground mt-1">
              أصناف تتم متابعتها
            </p>
          </CardContent>
        </Card>

        <Card className="border-2 hover:border-red-500/50 transition-all duration-300 shadow-md hover:shadow-xl hover:scale-[1.02] bg-gradient-to-br from-red-50/50 to-white dark:from-red-950/10 dark:to-background">
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">
              نفد المخزون
            </CardTitle>
            <div className="p-2 rounded-lg bg-red-500/10">
              <XCircle className="h-5 w-5 text-red-600" />
            </div>
          </CardHeader>
          <CardContent>
            <div className="text-3xl font-bold text-red-600">
              {summary.emptyStock.toLocaleString("ar-EG")}
            </div>
            <p className="text-xs text-muted-foreground mt-1">
              أصناف بدون مخزون
            </p>
          </CardContent>
        </Card>

        <Card className="border-2 hover:border-yellow-500/50 transition-all duration-300 shadow-md hover:shadow-xl hover:scale-[1.02] bg-gradient-to-br from-yellow-50/50 to-white dark:from-yellow-950/10 dark:to-background">
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">
              مخزون منخفض
            </CardTitle>
            <div className="p-2 rounded-lg bg-yellow-500/10">
              <AlertTriangle className="h-5 w-5 text-yellow-600" />
            </div>
          </CardHeader>
          <CardContent>
            <div className="text-3xl font-bold text-yellow-600">
              {summary.lowStock.toLocaleString("ar-EG")}
            </div>
            <p className="text-xs text-muted-foreground mt-1">
              أقل من الحد الأدنى
            </p>
          </CardContent>
        </Card>

        <Card className="border-2 hover:border-green-500/50 transition-all duration-300 shadow-md hover:shadow-xl hover:scale-[1.02] bg-gradient-to-br from-green-50/50 to-white dark:from-green-950/10 dark:to-background">
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">
              إجمالي قيمة المخزون
            </CardTitle>
            <div className="p-2 rounded-lg bg-green-500/10">
              <DollarSign className="h-5 w-5 text-green-600" />
            </div>
          </CardHeader>
          <CardContent>
            <div className="text-3xl font-bold text-green-600">
              {formatCurrency(summary.totalStockValue)}
            </div>
            <p className="text-xs text-muted-foreground mt-1">
              القيمة التقديرية
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Filters */}
      <Card className="border-2 shadow-lg">
        <CardHeader>
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Filter className="h-5 w-5 text-muted-foreground" />
              <CardTitle>التصفية والبحث</CardTitle>
            </div>
            {hasActiveFilters && (
              <Button variant="ghost" size="sm" onClick={clearFilters} className="gap-2">
                <X className="h-4 w-4" />
                مسح الكل
              </Button>
            )}
          </div>
        </CardHeader>
        <CardContent>
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
            <div className="relative">
              <Search className="absolute start-3 top-1/2 transform -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <Input
                placeholder="البحث في الأصناف..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "أدخل") {
                    handleSearch();
                  }
                }}
                className="ps-10"
              />
            </div>

            <Select value={categoryFilter} onValueChange={setCategoryFilter}>
              <SelectTrigger>
                <SelectValue placeholder="جميع التصنيفات" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">جميع التصنيفات</SelectItem>
                {categories.map((category) => (
                  <SelectItem key={category.id} value={category.id}>
                    {arabicName(category)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

            <Select
              value={statusFilter}
              onValueChange={(value) => setStatusFilter(value as typeof statusFilter)}
            >
              <SelectTrigger>
                <SelectValue placeholder="حالة المخزون" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">جميع الحالات</SelectItem>
                <SelectItem value="EMPTY">فارغ</SelectItem>
                <SelectItem value="LOW">مخزون منخفض</SelectItem>
                <SelectItem value="OK">جيد</SelectItem>
              </SelectContent>
            </Select>

            <Button onClick={handleSearch} className="gap-2">
              <Search className="h-4 w-4" />
              بحث
            </Button>
          </div>
        </CardContent>
      </Card>

      {/* Stock Table */}
      <Card className="border-2 shadow-lg">
        <CardHeader>
          <div className="flex items-center justify-between">
            <div>
              <CardTitle className="flex items-center gap-2">
                <Package className="h-5 w-5 text-primary" />
                نظرة عامة على المخزون
              </CardTitle>
              <CardDescription className="mt-1">
                عرض <span className="font-semibold">{stockData.length}</span> أصناف
                {hasActiveFilters && (
                  <span className="ms-2 text-xs px-2 py-1 bg-primary/10 text-primary rounded-full">
                    بعد التصفية
                  </span>
                )}
              </CardDescription>
            </div>
          </div>
        </CardHeader>
        <CardContent className="p-0">
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow className="bg-muted/50">
                  <TableHead className="min-w-[200px]">الصنف</TableHead>
                  <TableHead className="text-center min-w-[100px]">إجمالي المخزون</TableHead>
                  <TableHead className="text-center min-w-[100px]">المتاح</TableHead>
                  <TableHead className="text-center min-w-[120px]">الحد الأدنى للمخزون</TableHead>
                  <TableHead className="text-end min-w-[130px]">متوسط سعر المورد</TableHead>
                  <TableHead className="text-center min-w-[100px]">التجار</TableHead>
                  <TableHead className="text-center min-w-[120px]">الحالة</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {stockData.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={7} className="text-center py-16">
                      <div className="flex flex-col items-center gap-4">
                        <div className="p-4 rounded-full bg-muted">
                          <Package className="h-12 w-12 text-muted-foreground/50" />
                        </div>
                        <div>
                          <p className="font-semibold text-lg">لا توجد أصناف</p>
                          {hasActiveFilters ? (
                            <p className="text-sm text-muted-foreground mt-1">
                              جرّب تعديل التصفية أو كلمات البحث
                            </p>
                          ) : (
                            <p className="text-sm text-muted-foreground mt-1">
                              لا تتوفر بيانات مخزون
                            </p>
                          )}
                        </div>
                        {hasActiveFilters && (
                          <Button variant="outline" size="sm" onClick={clearFilters}>
                            مسح التصفية
                          </Button>
                        )}
                      </div>
                    </TableCell>
                  </TableRow>
                ) : (
                  stockData.map((item, index) => {
                    const isEven = index % 2 === 0;
                    const isEditing = editingMinStock === item.itemId;

                    return (
                      <TableRow
                        key={item.itemId}
                        className={`hover:bg-muted/70 transition-colors ${
                          isEven ? "bg-background" : "bg-muted/20"
                        }`}
                      >
                        <TableCell>
                          <div className="flex items-center gap-3">
                            {item.images && item.images.length > 0 ? (
                              <div className="relative w-12 h-12 rounded-md overflow-hidden bg-muted">
                                <Image
                                  src={item.images[0]}
                                  alt={item.itemName}
                                  fill
                                  sizes="48px"
                                  className="object-cover"
                                />
                              </div>
                            ) : (
                              <div className="w-12 h-12 rounded-md bg-muted flex items-center justify-center">
                                <Package className="h-6 w-6 text-muted-foreground" />
                              </div>
                            )}
                            <div className="min-w-0">
                              <div className="font-medium truncate">{item.itemName}</div>
                              <div className="text-sm text-muted-foreground">
                                {item.categoryName}
                              </div>
                              {item.brand && (
                                <div className="text-xs text-muted-foreground">
                                  {item.brand}
                                </div>
                              )}
                            </div>
                          </div>
                        </TableCell>
                        <TableCell className="text-center font-semibold">
                          {item.totalStock.toLocaleString("ar-EG")}
                        </TableCell>
                        <TableCell className="text-center text-muted-foreground">
                          {item.availableStock.toLocaleString("ar-EG")}
                        </TableCell>
                        <TableCell>
                          {isEditing ? (
                            <div className="flex items-center gap-2">
                              <Input
                                type="number"
                                min="0"
                                value={editingValue}
                                onChange={(e) =>
                                  setEditingValue(parseInt(e.target.value) || 0)
                                }
                                className="w-20 h-8"
                                autoFocus
                              />
                              <Button
                                size="sm"
                                variant="ghost"
                                onClick={() => handleUpdateMinStock(item.itemId)}
                                className="h-8 w-8 p-0"
                              >
                                <Save className="h-4 w-4" />
                              </Button>
                              <Button
                                size="sm"
                                variant="ghost"
                                onClick={cancelEditing}
                                className="h-8 w-8 p-0"
                              >
                                <XIcon className="h-4 w-4" />
                              </Button>
                            </div>
                          ) : (
                            <div className="flex items-center justify-center gap-2">
                              <span className="font-medium">{item.minStock}</span>
                              <Button
                                size="sm"
                                variant="ghost"
                                onClick={() => startEditing(item)}
                                className="h-6 w-6 p-0"
                              >
                                <Edit className="h-3 w-3" />
                              </Button>
                            </div>
                          )}
                        </TableCell>
                        <TableCell className="text-end font-mono">
                          {item.averageSupplierPrice > 0
                            ? formatCurrency(item.averageSupplierPrice)
                            : "-"}
                        </TableCell>
                        <TableCell className="text-center">
                          <div className="flex items-center justify-center gap-1">
                            <Users className="h-4 w-4 text-muted-foreground" />
                            <span className="font-medium">{item.traderCount}</span>
                          </div>
                        </TableCell>
                        <TableCell>{getStatusBadge(item.status)}</TableCell>
                      </TableRow>
                    );
                  })
                )}
              </TableBody>
            </Table>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}





