"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
import { apiClient } from "@/lib/api/client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Loader2, Search, DollarSign, TrendingDown, TrendingUp } from "lucide-react";
import { toast } from "react-hot-toast";

interface TraderBalance {
  traderId: string;
  trader: {
    id: string;
    companyName: string | null;
    user: {
      name: string;
      email: string;
    } | null;
  };
  payable: number;
  receivable: number;
  netBalance: number;
  subOrdersCount: number;
  projectOrdersCount: number;
  totalCommission: number;
}

export default function TradersBalancesPage() {
  const [traders, setTraders] = useState<TraderBalance[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");

  useEffect(() => {
    loadTradersBalances();
  }, []);

  const loadTradersBalances = async () => {
    setLoading(true);
    try {
      const data = await apiClient.getTradersBalances();
      setTraders(data);
    } catch (error: any) {
      console.error("Error loading traders balances:", error);
      toast.error(error?.response?.data?.message || "فشل تحميل بيانات الموردين");
    } finally {
      setLoading(false);
    }
  };

  const filteredTraders = traders.filter((trader) => {
    const searchTerm = search.toLowerCase();
    const companyName = trader.trader.companyName?.toLowerCase() || "";
    const userName = trader.trader.user?.name?.toLowerCase() || "";
    const email = trader.trader.user?.email?.toLowerCase() || "";
    return (
      companyName.includes(searchTerm) ||
      userName.includes(searchTerm) ||
      email.includes(searchTerm)
    );
  });

  const totals = traders.reduce(
    (acc, trader) => {
      acc.totalPayable += trader.payable;
      acc.totalReceivable += trader.receivable;
      acc.totalNetBalance += trader.netBalance;
      return acc;
    },
    { totalPayable: 0, totalReceivable: 0, totalNetBalance: 0 }
  );

  const formatCurrency = (amount: number) => {
    return new Intl.NumberFormat("ar-EG", {
      style: "currency",
      currency: "EGP",
      minimumFractionDigits: 0, maximumFractionDigits: 0,
    }).format(amount);
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-[400px]">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  return (
    <div className="container mx-auto py-6 space-y-6">
      <div className="flex justify-between items-center">
        <h1 className="text-3xl font-bold">المديونيات - الموردين</h1>
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">إجمالي المستحقات (ليه)</CardTitle>
            <TrendingUp className="h-4 w-4 text-green-600" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-green-600">
              {formatCurrency(totals.totalPayable)}
            </div>
            <p className="text-xs text-muted-foreground">ما يجب على المنصة للموردين</p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">إجمالي المستحقات (عليه)</CardTitle>
            <TrendingDown className="h-4 w-4 text-red-600" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-red-600">
              {formatCurrency(totals.totalReceivable)}
            </div>
            <p className="text-xs text-muted-foreground">ما يجب على الموردين للمنصة</p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">الرصيد الصافي</CardTitle>
            <DollarSign className="h-4 w-4 text-blue-600" />
          </CardHeader>
          <CardContent>
            <div
              className={`text-2xl font-bold ${
                totals.totalNetBalance >= 0 ? "text-green-600" : "text-red-600"
              }`}
            >
              {formatCurrency(totals.totalNetBalance)}
            </div>
            <p className="text-xs text-muted-foreground">الفرق بين المستحقات</p>
          </CardContent>
        </Card>
      </div>

      {/* Search */}
      <Card>
        <CardContent className="pt-6">
          <div className="relative">
            <Search className="absolute right-3 top-1/2 transform -translate-y-1/2 text-muted-foreground h-4 w-4" />
            <Input
              placeholder="ابحث عن مورد..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="pr-10"
            />
          </div>
        </CardContent>
      </Card>

      {/* Traders Table */}
      <Card>
        <CardHeader>
          <CardTitle>قائمة الموردين</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="overflow-x-auto">
            <table className="w-full border-collapse">
              <thead>
                <tr className="border-b">
                  <th className="text-right p-3 font-semibold">اسم المورد</th>
                  <th className="text-right p-3 font-semibold">البريد الإلكتروني</th>
                  <th className="text-right p-3 font-semibold">مستحقات (ليه)</th>
                  <th className="text-right p-3 font-semibold">مستحقات (عليه)</th>
                  <th className="text-right p-3 font-semibold">الرصيد الصافي</th>
                  <th className="text-right p-3 font-semibold">عدد SubOrders</th>
                  <th className="text-right p-3 font-semibold">عدد ProjectOrders</th>
                  <th className="text-right p-3 font-semibold">إجمالي العمولة</th>
                  <th className="text-right p-3 font-semibold">الإجراءات</th>
                </tr>
              </thead>
              <tbody>
                {filteredTraders.length === 0 ? (
                  <tr>
                    <td colSpan={9} className="text-center p-8 text-muted-foreground">
                      {search ? "لا توجد نتائج" : "لا يوجد موردين"}
                    </td>
                  </tr>
                ) : (
                  filteredTraders.map((trader) => (
                    <tr key={trader.traderId} className="border-b hover:bg-muted/50">
                      <td className="p-3">
                        {trader.trader.companyName || trader.trader.user?.name || "غير محدد"}
                      </td>
                      <td className="p-3">{trader.trader.user?.email || "-"}</td>
                      <td className="p-3">
                        <Badge variant="outline" className="bg-green-50 text-green-700">
                          {formatCurrency(trader.payable)}
                        </Badge>
                      </td>
                      <td className="p-3">
                        <Badge variant="outline" className="bg-red-50 text-red-700">
                          {formatCurrency(trader.receivable)}
                        </Badge>
                      </td>
                      <td className="p-3">
                        <Badge
                          variant="outline"
                          className={
                            trader.netBalance >= 0
                              ? "bg-green-50 text-green-700"
                              : "bg-red-50 text-red-700"
                          }
                        >
                          {formatCurrency(trader.netBalance)}
                        </Badge>
                      </td>
                      <td className="p-3">{trader.subOrdersCount}</td>
                      <td className="p-3">{trader.projectOrdersCount}</td>
                      <td className="p-3">
                        <Badge variant="outline" className="bg-blue-50 text-blue-700">
                          {formatCurrency(trader.totalCommission)}
                        </Badge>
                      </td>
                      <td className="p-3">
                        <Link href={`/dashboard/financial/traders/${trader.traderId}`}>
                          <Button variant="outline" size="sm">
                            التفاصيل
                          </Button>
                        </Link>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

