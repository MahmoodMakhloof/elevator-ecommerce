"use client";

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
      toast.error(error?.response?.data?.message || "Failed to load stock data");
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
      toast.error("Minimum stock cannot be negative");
      return;
    }

    try {
      await apiClient.updateItemMinStock(itemId, editingValue);
      toast.success("Minimum stock updated successfully");
      setEditingMinStock(null);
      loadStockData();
    } catch (error: any) {
      console.error("Error updating min stock:", error);
      toast.error(error?.response?.data?.message || "Failed to update minimum stock");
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
      (sum, item) => sum + item.totalStock * item.averageMaxPrice,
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
            <XCircle className="h-3 w-3 mr-1" />
            Empty
          </Badge>
        );
      case "LOW":
        return (
          <Badge className="bg-yellow-600 hover:bg-yellow-700 text-white border-0">
            <AlertTriangle className="h-3 w-3 mr-1" />
            Low Stock
          </Badge>
        );
      case "OK":
        return (
          <Badge className="bg-green-600 hover:bg-green-700 text-white border-0">
            <CheckCircle2 className="h-3 w-3 mr-1" />
            OK
          </Badge>
        );
    }
  };

  const exportToCSV = () => {
    const headers = [
      "Item Name",
      "Category",
      "Brand",
      "Total Stock",
      "Available Stock",
      "Min Stock",
      "Average Min Price",
      "Average Max Price",
      "Average Margin %",
      "Traders Count",
      "Status",
    ];

    const rows = stockData.map((item) => [
      item.itemName,
      item.categoryName,
      item.brand || "",
      item.totalStock.toString(),
      item.availableStock.toString(),
      item.minStock.toString(),
      item.averageMinPrice.toString(),
      item.averageMaxPrice.toString(),
      item.averageMargin.toFixed(2),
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

    toast.success("Stock report exported successfully");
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
            Stock Management
          </h1>
          <p className="text-muted-foreground text-base md:text-lg mt-2">
            Monitor stock levels across all items and traders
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
            Export CSV
          </Button>
          <Button onClick={loadStockData} variant="outline" size="sm" className="gap-2">
            <RefreshCw className="h-4 w-4" />
            Refresh
          </Button>
        </div>
      </div>

      {/* Summary Cards */}
      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
        <Card className="border-2 hover:border-primary/50 transition-all duration-300 shadow-md hover:shadow-xl hover:scale-[1.02] bg-gradient-to-br from-primary/5 to-white dark:from-primary/10 dark:to-background">
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">
              Total Items
            </CardTitle>
            <div className="p-2 rounded-lg bg-primary/10">
              <Package className="h-5 w-5 text-primary" />
            </div>
          </CardHeader>
          <CardContent>
            <div className="text-3xl font-bold text-primary">
              {summary.totalItems.toLocaleString()}
            </div>
            <p className="text-xs text-muted-foreground mt-1">
              Items being tracked
            </p>
          </CardContent>
        </Card>

        <Card className="border-2 hover:border-red-500/50 transition-all duration-300 shadow-md hover:shadow-xl hover:scale-[1.02] bg-gradient-to-br from-red-50/50 to-white dark:from-red-950/10 dark:to-background">
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">
              Out of Stock
            </CardTitle>
            <div className="p-2 rounded-lg bg-red-500/10">
              <XCircle className="h-5 w-5 text-red-600" />
            </div>
          </CardHeader>
          <CardContent>
            <div className="text-3xl font-bold text-red-600">
              {summary.emptyStock.toLocaleString()}
            </div>
            <p className="text-xs text-muted-foreground mt-1">
              Items with zero stock
            </p>
          </CardContent>
        </Card>

        <Card className="border-2 hover:border-yellow-500/50 transition-all duration-300 shadow-md hover:shadow-xl hover:scale-[1.02] bg-gradient-to-br from-yellow-50/50 to-white dark:from-yellow-950/10 dark:to-background">
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">
              Low Stock
            </CardTitle>
            <div className="p-2 rounded-lg bg-yellow-500/10">
              <AlertTriangle className="h-5 w-5 text-yellow-600" />
            </div>
          </CardHeader>
          <CardContent>
            <div className="text-3xl font-bold text-yellow-600">
              {summary.lowStock.toLocaleString()}
            </div>
            <p className="text-xs text-muted-foreground mt-1">
              Below minimum threshold
            </p>
          </CardContent>
        </Card>

        <Card className="border-2 hover:border-green-500/50 transition-all duration-300 shadow-md hover:shadow-xl hover:scale-[1.02] bg-gradient-to-br from-green-50/50 to-white dark:from-green-950/10 dark:to-background">
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">
              Total Stock Value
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
              Estimated value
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
              <CardTitle>Filters & Search</CardTitle>
            </div>
            {hasActiveFilters && (
              <Button variant="ghost" size="sm" onClick={clearFilters} className="gap-2">
                <X className="h-4 w-4" />
                Clear All
              </Button>
            )}
          </div>
        </CardHeader>
        <CardContent>
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
            <div className="relative">
              <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <Input
                placeholder="Search items..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    handleSearch();
                  }
                }}
                className="pl-10"
              />
            </div>

            <Select value={categoryFilter} onValueChange={setCategoryFilter}>
              <SelectTrigger>
                <SelectValue placeholder="All Categories" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Categories</SelectItem>
                {categories.map((category) => (
                  <SelectItem key={category.id} value={category.id}>
                    {category.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

            <Select
              value={statusFilter}
              onValueChange={(value) => setStatusFilter(value as typeof statusFilter)}
            >
              <SelectTrigger>
                <SelectValue placeholder="Stock Status" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Status</SelectItem>
                <SelectItem value="EMPTY">Empty</SelectItem>
                <SelectItem value="LOW">Low Stock</SelectItem>
                <SelectItem value="OK">OK</SelectItem>
              </SelectContent>
            </Select>

            <Button onClick={handleSearch} className="gap-2">
              <Search className="h-4 w-4" />
              Search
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
                Stock Overview
              </CardTitle>
              <CardDescription className="mt-1">
                Showing <span className="font-semibold">{stockData.length}</span> items
                {hasActiveFilters && (
                  <span className="ml-2 text-xs px-2 py-1 bg-primary/10 text-primary rounded-full">
                    filtered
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
                  <TableHead className="min-w-[200px]">Item</TableHead>
                  <TableHead className="text-center min-w-[100px]">Total Stock</TableHead>
                  <TableHead className="text-center min-w-[100px]">Available</TableHead>
                  <TableHead className="text-center min-w-[120px]">Min Stock</TableHead>
                  <TableHead className="text-right min-w-[130px]">Avg Min Price</TableHead>
                  <TableHead className="text-right min-w-[130px]">Avg Max Price</TableHead>
                  <TableHead className="text-right min-w-[120px]">Margin %</TableHead>
                  <TableHead className="text-center min-w-[100px]">Traders</TableHead>
                  <TableHead className="text-center min-w-[120px]">Status</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {stockData.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={9} className="text-center py-16">
                      <div className="flex flex-col items-center gap-4">
                        <div className="p-4 rounded-full bg-muted">
                          <Package className="h-12 w-12 text-muted-foreground/50" />
                        </div>
                        <div>
                          <p className="font-semibold text-lg">No items found</p>
                          {hasActiveFilters ? (
                            <p className="text-sm text-muted-foreground mt-1">
                              Try adjusting your filters or search terms
                            </p>
                          ) : (
                            <p className="text-sm text-muted-foreground mt-1">
                              No stock data available
                            </p>
                          )}
                        </div>
                        {hasActiveFilters && (
                          <Button variant="outline" size="sm" onClick={clearFilters}>
                            Clear Filters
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
                          {item.totalStock.toLocaleString()}
                        </TableCell>
                        <TableCell className="text-center text-muted-foreground">
                          {item.availableStock.toLocaleString()}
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
                        <TableCell className="text-right font-mono">
                          {item.averageMinPrice > 0
                            ? formatCurrency(item.averageMinPrice)
                            : "-"}
                        </TableCell>
                        <TableCell className="text-right font-mono">
                          {item.averageMaxPrice > 0
                            ? formatCurrency(item.averageMaxPrice)
                            : "-"}
                        </TableCell>
                        <TableCell className="text-right">
                          {item.averageMargin > 0 ? (
                            <span className="text-green-600 font-semibold">
                              {item.averageMargin.toFixed(1)}%
                            </span>
                          ) : (
                            "-"
                          )}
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





