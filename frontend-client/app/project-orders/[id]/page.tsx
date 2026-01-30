"use client";

import { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { apiClient } from "@/lib/api/client";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useToast } from "@/hooks/use-toast";
import { ArrowLeft, Package, Building2, FileText, Printer } from "lucide-react";
import { useLanguage } from "@/components/providers/LanguageProvider";
import { PrintProjectTemplate } from "@/components/projects/PrintProjectTemplate";

type ProjectOrderItem = {
  id: string;
  quantity: number;
  unitPrice: number;
  totalPrice: number;
  item?: {
    id: string;
    name: string;
    nameAr?: string;
  };
};

type ProjectOrder = {
  id: string;
  orderNumber: string;
  status: string;
  total: number;
  currency: string;
  commissionRate: number;
  commissionAmount: number;
  createdAt: string;
  items?: ProjectOrderItem[];
  trader?: {
    id: string;
    companyName: string;
    city?: string;
    governorate?: string;
  };
  project?: {
    id: string;
    name: string;
    description?: string;
    specifications?: Array<{
      capacityKg: number;
      speedMps: number;
      stops: number;
      doorType: string;
      machineType: string;
      controlType: string;
    }>;
  };
};

export default function ProjectOrderDetailsPage() {
  const params = useParams();
  const projectId = params?.id as string;
  const { toast } = useToast();
  const { t } = useLanguage();
  const router = useRouter();

  const [order, setOrder] = useState<ProjectOrder | null>(null);
  const [loading, setLoading] = useState(true);

  const handlePrint = () => {
    const printWindow = window.open("", "_blank");
    if (!printWindow) return;

    const printContent = document.getElementById("print-order-content");
    if (!printContent) return;

    const styles = `
      <style>
        @media print {
          @page { size: A4; margin: 20mm; }
          body { font-family: Arial, sans-serif; color: #000; background: #fff; }
          .print-header { text-align: center; margin-bottom: 30px; border-bottom: 2px solid #000; padding-bottom: 20px; }
          .print-section { margin-bottom: 25px; page-break-inside: avoid; }
          .print-section h2 { font-size: 18px; font-weight: bold; margin-bottom: 10px; border-bottom: 1px solid #ccc; padding-bottom: 5px; }
          .print-section h3 { font-size: 16px; font-weight: bold; margin-bottom: 8px; }
          .print-table { width: 100%; border-collapse: collapse; margin-top: 10px; }
          .print-table th, .print-table td { border: 1px solid #ddd; padding: 8px; text-align: left; }
          .print-table th { background-color: #f5f5f5; font-weight: bold; }
          .print-grid { display: grid; grid-template-columns: repeat(2, 1fr); gap: 15px; margin-top: 10px; }
          .print-grid-item { padding: 10px; border: 1px solid #ddd; border-radius: 4px; }
          .print-grid-item label { font-weight: bold; display: block; margin-bottom: 5px; font-size: 12px; color: #666; }
          .print-grid-item span { display: block; font-size: 14px; }
          .print-footer { margin-top: 40px; text-align: center; font-size: 12px; color: #666; border-top: 1px solid #ccc; padding-top: 20px; }
        }
      </style>
    `;

    printWindow.document.write(`
      <!DOCTYPE html>
      <html>
        <head>
          <title>${order?.orderNumber} - ${t.projectDetails.projectOrder.title}</title>
          ${styles}
        </head>
        <body>
          ${printContent.innerHTML}
        </body>
      </html>
    `);

    printWindow.document.close();
    printWindow.focus();
    
    setTimeout(() => {
      printWindow.print();
      printWindow.close();
    }, 250);
  };

  useEffect(() => {
    const loadOrder = async () => {
      if (!projectId) return;
      setLoading(true);
      try {
        const data = await apiClient.getProjectOrder(projectId);
        setOrder(data);
      } catch (error: any) {
        toast({
          title: t.common.error,
          description: error.response?.data?.message || "Failed to load project order",
          variant: "destructive",
        });
        router.push("/projects");
      } finally {
        setLoading(false);
      }
    };
    loadOrder();
  }, [projectId, router, toast, t]);

  if (loading) {
    return (
      <div className="container mx-auto px-4 py-8 max-w-7xl">
        <Skeleton className="h-64 rounded-2xl bg-gray-900/60" />
      </div>
    );
  }

  if (!order) return null;

  const spec = order.project?.specifications?.[0];

  return (
    <div className="container mx-auto px-4 py-8 max-w-7xl">
      <div className="space-y-8">
        {/* Back and Print Buttons */}
        <div className="flex items-center justify-between">
          <Button
            variant="ghost"
            onClick={() => router.push(`/projects/${order.project?.id}`)}
          >
            <ArrowLeft className="mr-2 h-4 w-4" />
            {t.common.back}
          </Button>
          <Button onClick={handlePrint} variant="outline" className="gap-2">
            <Printer className="h-4 w-4" />
            {t.common.print}
          </Button>
        </div>

        {/* Hidden Print Template */}
        <div id="print-order-content" className="hidden">
          <PrintProjectTemplate 
            project={order.project || {}}
            order={order}
          />
        </div>

        {/* Order Header */}
        <section className="rounded-2xl border border-gray-800 bg-gradient-to-br from-gray-950 via-gray-900 to-slate-900 p-8 shadow-2xl">
          <div className="flex flex-col gap-6 lg:flex-row lg:items-start lg:justify-between">
            <div className="flex-1 space-y-4">
              <div className="flex items-center gap-3">
                <div className="h-12 w-12 rounded-xl bg-primary/10 flex items-center justify-center">
                  <FileText className="h-6 w-6 text-primary" />
                </div>
                <div>
                  <h1 className="text-3xl font-bold text-white">
                    {order.orderNumber}
                  </h1>
                  <p className="text-sm text-gray-400 mt-1">
                    {t.projectDetails.projectOrder?.createdOn || "Created on"} {new Date(order.createdAt).toLocaleDateString()}
                  </p>
                </div>
              </div>
              {order.project && (
                <div className="pl-15">
                  <p className="text-sm text-gray-400">{t.projectDetails.projectOrder?.project || "Project"}</p>
                  <p className="text-lg font-semibold text-white">{order.project.name}</p>
                  {order.project.description && (
                    <p className="text-sm text-gray-300 mt-1">{order.project.description}</p>
                  )}
                </div>
              )}
            </div>
            <Badge variant="outline" className="border-blue-500/40 bg-blue-500/10 text-blue-400 px-4 py-2 text-sm">
              {order.status}
            </Badge>
          </div>
        </section>

        {/* Supplier Info */}
        {order.trader && (
          <section className="space-y-5">
            <div className="flex items-center gap-3">
              <div className="h-10 w-10 rounded-xl bg-green-500/10 flex items-center justify-center">
                <Building2 className="h-5 w-5 text-green-400" />
              </div>
              <h2 className="text-xl font-bold text-foreground">
                {t.projectDetails.acceptedSupplier?.title || "Supplier"}
              </h2>
            </div>
            <Card className="border border-gray-800 bg-gray-950/80 backdrop-blur-sm shadow-xl">
              <CardContent className="p-6">
                <h3 className="text-xl font-bold text-white">{order.trader.companyName}</h3>
                {(order.trader.city || order.trader.governorate) && (
                  <p className="text-sm text-gray-400 mt-2">
                    📍 {order.trader.city}{order.trader.governorate && `, ${order.trader.governorate}`}
                  </p>
                )}
              </CardContent>
            </Card>
          </section>
        )}

        {/* Order Summary */}
        <section className="space-y-5">
          <div className="flex items-center gap-3">
            <div className="h-10 w-10 rounded-xl bg-primary/10 flex items-center justify-center">
              <Package className="h-5 w-5 text-primary" />
            </div>
            <h2 className="text-xl font-bold text-foreground">
              {t.projectDetails.projectOrder?.title || "Order Summary"}
            </h2>
          </div>
          <Card className="border border-gray-800 bg-gray-950/80 backdrop-blur-sm shadow-xl">
            <CardContent className="p-8 space-y-6">
              {/* Summary Cards */}
              <div className="grid grid-cols-1 gap-6">
                <div className="bg-gradient-to-br from-gray-900/80 to-gray-900/40 rounded-xl p-6 border border-gray-800 shadow-lg">
                  <p className="text-xs text-gray-400 mb-2 uppercase tracking-wide">
                    {t.projectDetails.projectOrder?.totalAmount || "Total Amount"}
                  </p>
                  <p className="text-3xl font-bold text-primary">
                    {order.total.toFixed(2)}
                  </p>
                  <p className="text-sm text-gray-400 mt-1">{order.currency}</p>
                </div>
              </div>

              {/* Order Items */}
              {order.items && order.items.length > 0 && (
                <div className="space-y-4">
                  <h4 className="text-base font-semibold text-gray-200">
                    {t.projectDetails.projectOrder?.orderItems || "Order Items"}
                  </h4>
                  <div className="overflow-x-auto rounded-xl border border-gray-800">
                    <table className="w-full text-sm">
                      <thead className="bg-gray-900/80 text-gray-400 uppercase text-xs">
                        <tr>
                          <th className="px-6 py-4 text-left font-semibold">
                            {t.projectDetails.projectOrder?.item || "Item"}
                          </th>
                          <th className="px-6 py-4 text-right font-semibold">
                            {t.projectDetails.projectOrder?.quantity || "Quantity"}
                          </th>
                          <th className="px-6 py-4 text-right font-semibold">
                            {t.projectDetails.projectOrder?.unitPrice || "Unit Price"}
                          </th>
                          <th className="px-6 py-4 text-right font-semibold">
                            {t.projectDetails.projectOrder?.total || "Total"}
                          </th>
                        </tr>
                      </thead>
                      <tbody className="text-gray-300">
                        {order.items.map((item, index) => (
                          <tr
                            key={item.id}
                            className={`border-b border-gray-800 last:border-0 hover:bg-gray-900/40 transition-colors ${
                              index % 2 === 0 ? "bg-gray-950/20" : ""
                            }`}
                          >
                            <td className="px-6 py-4">
                              {item.item?.name || t.projectDetails.projectOrder?.item || "Item"}
                            </td>
                            <td className="px-6 py-4 text-right">{item.quantity}</td>
                            <td className="px-6 py-4 text-right">
                              {item.unitPrice.toFixed(2)} {order.currency}
                            </td>
                            <td className="px-6 py-4 text-right font-semibold text-white">
                              {item.totalPrice.toFixed(2)} {order.currency}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </CardContent>
          </Card>
        </section>

        {/* Project Specification */}
        {spec && (
          <section className="space-y-5">
            <h2 className="text-xl font-bold text-foreground">
              {t.projectDetails.specification || "Specification"}
            </h2>
            <Card className="border border-gray-800 bg-gray-950/80 backdrop-blur-sm shadow-xl">
              <CardContent className="p-6">
                <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
                  <div className="space-y-1">
                    <p className="text-xs text-gray-400">{t.projectDetails.capacity || "Capacity"}</p>
                    <p className="text-sm font-semibold text-white">{spec.capacityKg} kg</p>
                  </div>
                  <div className="space-y-1">
                    <p className="text-xs text-gray-400">{t.projectDetails.speed || "Speed"}</p>
                    <p className="text-sm font-semibold text-white">{spec.speedMps} m/s</p>
                  </div>
                  <div className="space-y-1">
                    <p className="text-xs text-gray-400">{t.projectDetails.stops || "Stops"}</p>
                    <p className="text-sm font-semibold text-white">{spec.stops}</p>
                  </div>
                  <div className="space-y-1">
                    <p className="text-xs text-gray-400">{t.projectDetails.door || "Door Type"}</p>
                    <p className="text-sm font-semibold text-white">{spec.doorType.toLowerCase()}</p>
                  </div>
                  <div className="space-y-1">
                    <p className="text-xs text-gray-400">{t.projectDetails.machine || "Machine Type"}</p>
                    <p className="text-sm font-semibold text-white">{spec.machineType.toLowerCase()}</p>
                  </div>
                  <div className="space-y-1">
                    <p className="text-xs text-gray-400">{t.projectDetails.control || "Control Type"}</p>
                    <p className="text-sm font-semibold text-white">{spec.controlType.toLowerCase()}</p>
                  </div>
                </div>
              </CardContent>
            </Card>
          </section>
        )}
      </div>
    </div>
  );
}
