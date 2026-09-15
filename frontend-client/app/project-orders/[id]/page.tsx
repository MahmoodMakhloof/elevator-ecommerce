"use client";

import { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { apiClient } from "@/lib/api/client";
import { Card, CardContent } from "@/components/ui/card";
import { Badge, type BadgeProps } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { PageHeader } from "@/components/ui/page-header";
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

type StatusVariant = NonNullable<BadgeProps["variant"]>;

const statusVariant = (status: string): StatusVariant => {
  switch (status?.toUpperCase()) {
    case "DELIVERED":
    case "COMPLETED":
    case "ACCEPTED":
    case "PAID":
    case "APPROVED":
      return "success";
    case "PENDING":
    case "CONFIRMED":
    case "PROCESSING":
    case "SHIPPED":
    case "ASSIGNED":
      return "warning";
    case "CANCELLED":
    case "REJECTED":
    case "FAILED":
      return "destructive";
    default:
      return "info";
  }
};

export default function ProjectOrderDetailsPage() {
  const params = useParams();
  const projectId = params?.id as string;
  const { toast } = useToast();
  const { t, locale } = useLanguage();
  const router = useRouter();

  // One order per supplier — composite awards return several
  const [orders, setOrders] = useState<ProjectOrder[]>([]);
  const [loading, setLoading] = useState(true);
  const order = orders[0] ?? null;
  const isMultiple = orders.length > 1;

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
        const data = await apiClient.getProjectOrders(projectId);
        setOrders(Array.isArray(data) ? data : [data]);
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
      <div className="container mx-auto max-w-7xl px-4 py-6 sm:px-6 sm:py-8 lg:px-8 lg:py-10">
        <div className="space-y-6">
          <div className="flex items-center justify-between">
            <Skeleton className="h-10 w-32 rounded-md" />
            <Skeleton className="h-10 w-28 rounded-md" />
          </div>
          <div className="space-y-3 border-b border-border pb-6">
            <Skeleton className="h-9 w-64" />
            <Skeleton className="h-4 w-44" />
          </div>
          <Skeleton className="h-40 rounded-md" />
          <Skeleton className="h-56 rounded-md" />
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
    <div className="container mx-auto max-w-7xl px-4 py-6 sm:px-6 sm:py-8 lg:px-8 lg:py-10">
      {/* Hidden Print Template */}
      <div id="print-order-content" className="hidden">
        <PrintProjectTemplate project={order.project || {}} order={order} />
      </div>

      <PageHeader
        breadcrumb={
          <button
            type="button"
            onClick={() => router.push(`/projects/${order.project?.id}`)}
            className="inline-flex items-center gap-1.5 text-sm text-muted-foreground transition-colors hover:text-foreground"
          >
            <ArrowLeft className="size-4 rtl:rotate-180" />
            {t.common.back}
          </button>
        }
        title={
          <span className="flex flex-wrap items-center gap-3">
            <span>
              {isMultiple
                ? `${t.projectDetails.projectOrder?.titleMultiple || "Project Orders"} (${orders.length})`
                : order.orderNumber}
            </span>
            {!isMultiple && (
              <Badge variant={statusVariant(order.status)} className="align-middle">
                {order.status}
              </Badge>
            )}
          </span>
        }
        description={
          <span className="inline-flex items-center gap-1.5">
            <FileText className="size-3.5" />
            {t.projectDetails.projectOrder?.createdOn || "Created on"}{" "}
            {new Date(order.createdAt).toLocaleDateString(locale === "ar" ? "ar-EG" : "en-GB")}
          </span>
        }
        actions={
          <Button onClick={handlePrint} variant="outline">
            <Printer className="size-4" />
            {t.common.print}
          </Button>
        }
      />

      <div className="space-y-10">
        {/* Project context */}
        {order.project && (
          <Card className="bg-accent/30">
            <CardContent className="flex flex-col gap-4 p-6 sm:flex-row sm:items-start sm:justify-between">
              <div className="flex min-w-0 items-start gap-3">
                <div className="flex size-11 shrink-0 items-center justify-center rounded-lg bg-accent text-accent-foreground">
                  <FileText className="size-5" />
                </div>
                <div className="min-w-0">
                  <p className="text-xs uppercase tracking-wide text-muted-foreground">
                    {t.projectDetails.projectOrder?.project || "Project"}
                  </p>
                  <p className="text-lg font-semibold tracking-tight text-foreground">
                    {order.project.name}
                  </p>
                  {order.project.description && (
                    <p className="mt-1 text-sm text-muted-foreground">
                      {order.project.description}
                    </p>
                  )}
                </div>
              </div>
              <Button
                variant="outline"
                size="sm"
                className="shrink-0"
                onClick={() => router.push(`/projects/${order.project?.id}`)}
              >
                {locale === "ar" ? "عرض المشروع" : "View project"}
              </Button>
            </CardContent>
          </Card>
        )}

        {/* One supplier + order block per ProjectOrder (composite awards have several) */}
        {orders.map((projectOrder) => (
          <section key={projectOrder.id} className="space-y-5">
            <div className="flex flex-wrap items-center gap-3">
              <div className="flex size-10 items-center justify-center rounded-lg bg-accent">
                <Package className="size-5 text-primary" />
              </div>
              <h2 className="text-xl font-semibold tracking-tight">
                {projectOrder.orderNumber}
              </h2>
              <Badge variant={statusVariant(projectOrder.status)}>
                {projectOrder.status}
              </Badge>
            </div>

            {projectOrder.trader && (
              <Card>
                <CardContent className="flex items-start gap-3 p-6">
                  <div className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-success-soft">
                    <Building2 className="size-5 text-success" />
                  </div>
                  <div>
                    <p className="text-xs uppercase tracking-wide text-muted-foreground">
                      {t.projectDetails.acceptedSupplier?.title || "Supplier"}
                    </p>
                    <h3 className="text-lg font-semibold tracking-tight">
                      {projectOrder.trader.companyName}
                    </h3>
                    {(projectOrder.trader.city || projectOrder.trader.governorate) && (
                      <p className="mt-1 flex items-center gap-1.5 text-sm text-muted-foreground">
                        <MapPin className="size-4" />
                        {projectOrder.trader.city}
                        {projectOrder.trader.governorate &&
                          `, ${projectOrder.trader.governorate}`}
                      </p>
                    )}
                  </div>
                </CardContent>
              </Card>
            )}

            <Card>
              <CardContent className="space-y-6 p-6 sm:p-8">
                <div className="flex flex-wrap items-end justify-between gap-4 rounded-md border border-border bg-surface p-6">
                  <div>
                    <p className="text-xs uppercase tracking-wide text-muted-foreground">
                      {t.projectDetails.projectOrder?.totalAmount || "Total Amount"}
                    </p>
                    <p className="mt-2 text-3xl font-bold tracking-tight tabular-nums text-primary">
                      {projectOrder.total.toLocaleString("en-EG", { maximumFractionDigits: 0 })}
                    </p>
                  </div>
                  <Badge variant="electric">{projectOrder.currency}</Badge>
                </div>

                {projectOrder.items && projectOrder.items.length > 0 && (
                  <div className="space-y-4">
                    <h4 className="font-semibold">
                      {t.projectDetails.projectOrder?.orderItems || "Order Items"}
                    </h4>
                    <div className="overflow-x-auto rounded-md border border-border">
                      <table className="w-full text-sm">
                        <thead className="bg-surface text-xs uppercase tracking-wide text-muted-foreground">
                          <tr>
                            <th className="px-6 py-3 text-start font-medium">
                              {t.projectDetails.projectOrder?.item || "Item"}
                            </th>
                            <th className="px-4 py-3 text-end font-medium">
                              {t.projectDetails.projectOrder?.quantity || "Quantity"}
                            </th>
                            <th className="px-4 py-3 text-end font-medium">
                              {t.projectDetails.projectOrder?.unitPrice || "Unit Price"}
                            </th>
                            <th className="px-6 py-3 text-end font-medium">
                              {t.projectDetails.projectOrder?.total || "Total"}
                            </th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-border">
                          {projectOrder.items.map((item) => (
                            <tr
                              key={item.id}
                              className="transition-colors hover:bg-surface/60"
                            >
                              <td className="px-6 py-4 font-medium text-foreground">
                                {item.item?.name ||
                                  t.projectDetails.projectOrder?.item ||
                                  "Item"}
                              </td>
                              <td className="px-4 py-4 text-end tabular-nums text-muted-foreground">
                                {item.quantity}
                              </td>
                              <td className="px-4 py-4 text-end tabular-nums text-muted-foreground">
                                {item.unitPrice.toLocaleString("en-EG", { maximumFractionDigits: 0 })} {projectOrder.currency}
                              </td>
                              <td className="px-6 py-4 text-end font-semibold tabular-nums text-foreground">
                                {item.totalPrice.toLocaleString("en-EG", { maximumFractionDigits: 0 })} {projectOrder.currency}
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
        ))}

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
