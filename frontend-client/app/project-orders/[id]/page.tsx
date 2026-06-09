"use client";

import { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { apiClient } from "@/lib/api/client";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useToast } from "@/hooks/use-toast";
import {
  ArrowLeft,
  Package,
  Building2,
  FileText,
  Printer,
  MapPin,
} from "lucide-react";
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
  const { t, locale } = useLanguage();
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
          description:
            error.response?.data?.message ||
            (locale === "ar"
              ? "فشل تحميل طلب المشروع"
              : "Failed to load project order"),
          variant: "destructive",
        });
        router.push("/projects");
      } finally {
        setLoading(false);
      }
    };
    loadOrder();
  }, [projectId, router, toast, t, locale]);

  if (loading) {
    return (
      <div className="container mx-auto max-w-7xl px-4 py-12">
        <div className="space-y-6">
          <Skeleton className="h-10 w-40 rounded-lg" />
          <Skeleton className="h-44 rounded-xl" />
          <Skeleton className="h-56 rounded-xl" />
        </div>
      </div>
    );
  }

  if (!order) return null;

  const spec = order.project?.specifications?.[0];

  const specRows = spec
    ? [
        { label: t.projectDetails.capacity || "Capacity", value: `${spec.capacityKg} kg` },
        { label: t.projectDetails.speed || "Speed", value: `${spec.speedMps} m/s` },
        { label: t.projectDetails.stops || "Stops", value: spec.stops },
        { label: t.projectDetails.door || "Door Type", value: spec.doorType.toLowerCase() },
        { label: t.projectDetails.machine || "Machine Type", value: spec.machineType.toLowerCase() },
        { label: t.projectDetails.control || "Control Type", value: spec.controlType.toLowerCase() },
      ]
    : [];

  return (
    <div className="container mx-auto max-w-7xl px-4 py-12 lg:py-16">
      <div className="space-y-10">
        {/* Back and Print */}
        <div className="flex items-center justify-between">
          <Button
            variant="ghost"
            className="-ms-2 text-muted-foreground"
            onClick={() => router.push(`/projects/${order.project?.id}`)}
          >
            <ArrowLeft className="size-4 rtl:rotate-180" />
            {t.common.back}
          </Button>
          <Button onClick={handlePrint} variant="outline">
            <Printer className="size-4" />
            {t.common.print}
          </Button>
        </div>

        {/* Hidden Print Template */}
        <div id="print-order-content" className="hidden">
          <PrintProjectTemplate project={order.project || {}} order={order} />
        </div>

        {/* Order Header */}
        <section className="rounded-xl border border-border bg-card p-6 shadow-sm sm:p-8">
          <div className="flex flex-col gap-6 lg:flex-row lg:items-start lg:justify-between">
            <div className="flex-1 space-y-4">
              <div className="flex items-center gap-3">
                <div className="flex size-12 items-center justify-center rounded-xl bg-accent">
                  <FileText className="size-6 text-primary" />
                </div>
                <div>
                  <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">
                    {order.orderNumber}
                  </h1>
                  <p className="mt-0.5 text-sm text-muted-foreground">
                    {t.projectDetails.projectOrder?.createdOn || "Created on"}{" "}
                    {new Date(order.createdAt).toLocaleDateString()}
                  </p>
                </div>
              </div>
              {order.project && (
                <div className="ps-[3.75rem]">
                  <p className="text-sm text-muted-foreground">
                    {t.projectDetails.projectOrder?.project || "Project"}
                  </p>
                  <p className="text-lg font-semibold tracking-tight">
                    {order.project.name}
                  </p>
                  {order.project.description && (
                    <p className="mt-1 text-sm text-muted-foreground">
                      {order.project.description}
                    </p>
                  )}
                </div>
              )}
            </div>
            <Badge variant="info">{order.status}</Badge>
          </div>
        </section>

        {/* Supplier Info */}
        {order.trader && (
          <section className="space-y-5">
            <div className="flex items-center gap-3">
              <div className="flex size-10 items-center justify-center rounded-lg bg-success-soft">
                <Building2 className="size-5 text-success" />
              </div>
              <h2 className="text-xl font-semibold tracking-tight">
                {t.projectDetails.acceptedSupplier?.title || "Supplier"}
              </h2>
            </div>
            <Card>
              <CardContent className="p-6">
                <h3 className="text-lg font-semibold tracking-tight">
                  {order.trader.companyName}
                </h3>
                {(order.trader.city || order.trader.governorate) && (
                  <p className="mt-2 flex items-center gap-1.5 text-sm text-muted-foreground">
                    <MapPin className="size-4" />
                    {order.trader.city}
                    {order.trader.governorate && `, ${order.trader.governorate}`}
                  </p>
                )}
              </CardContent>
            </Card>
          </section>
        )}

        {/* Order Summary */}
        <section className="space-y-5">
          <div className="flex items-center gap-3">
            <div className="flex size-10 items-center justify-center rounded-lg bg-accent">
              <Package className="size-5 text-primary" />
            </div>
            <h2 className="text-xl font-semibold tracking-tight">
              {t.projectDetails.projectOrder?.title || "Order Summary"}
            </h2>
          </div>
          <Card>
            <CardContent className="space-y-6 p-6 sm:p-8">
              <div className="rounded-xl border border-border bg-surface p-6">
                <p className="text-xs uppercase tracking-wide text-muted-foreground">
                  {t.projectDetails.projectOrder?.totalAmount || "Total Amount"}
                </p>
                <p className="mt-2 text-3xl font-semibold tracking-tight text-primary">
                  {order.total.toFixed(2)}
                </p>
                <p className="mt-1 text-sm text-muted-foreground">
                  {order.currency}
                </p>
              </div>

              {order.items && order.items.length > 0 && (
                <div className="space-y-4">
                  <h4 className="font-semibold">
                    {t.projectDetails.projectOrder?.orderItems || "Order Items"}
                  </h4>
                  <div className="overflow-x-auto rounded-xl border border-border">
                    <table className="w-full text-sm">
                      <thead className="bg-surface text-xs uppercase tracking-wide text-muted-foreground">
                        <tr>
                          <th className="px-6 py-3 text-start font-medium">
                            {t.projectDetails.projectOrder?.item || "Item"}
                          </th>
                          <th className="px-6 py-3 text-end font-medium">
                            {t.projectDetails.projectOrder?.quantity || "Quantity"}
                          </th>
                          <th className="px-6 py-3 text-end font-medium">
                            {t.projectDetails.projectOrder?.unitPrice || "Unit Price"}
                          </th>
                          <th className="px-6 py-3 text-end font-medium">
                            {t.projectDetails.projectOrder?.total || "Total"}
                          </th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-border">
                        {order.items.map((item) => (
                          <tr
                            key={item.id}
                            className="transition-colors hover:bg-surface"
                          >
                            <td className="px-6 py-4">
                              {item.item?.name ||
                                t.projectDetails.projectOrder?.item ||
                                "Item"}
                            </td>
                            <td className="px-6 py-4 text-end">{item.quantity}</td>
                            <td className="px-6 py-4 text-end">
                              {item.unitPrice.toFixed(2)} {order.currency}
                            </td>
                            <td className="px-6 py-4 text-end font-semibold">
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
            <h2 className="text-xl font-semibold tracking-tight">
              {t.projectDetails.specification || "Specification"}
            </h2>
            <Card>
              <CardContent className="p-6">
                <div className="grid grid-cols-2 gap-4 md:grid-cols-3">
                  {specRows.map((row) => (
                    <div key={row.label} className="space-y-1">
                      <p className="text-xs text-muted-foreground">{row.label}</p>
                      <p className="text-sm font-semibold capitalize">
                        {row.value}
                      </p>
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>
          </section>
        )}
      </div>
    </div>
  );
}
