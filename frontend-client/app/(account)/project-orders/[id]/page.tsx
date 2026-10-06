"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { apiClient } from "@/lib/api/client";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { PageHeader } from "@/components/ui/page-header";
import { StatusBadge } from "@/components/ui/status-badge";
import { ErrorState } from "@/components/ui/error-state";
import { Table, THead, TBody, TR, TH, TD } from "@/components/ui/table";
import { PageContainer } from "@/components/layout/PageContainer";
import { useToast } from "@/hooks/use-toast";
import {
  ArrowRight,
  Package,
  FileText,
  Printer,
} from "lucide-react";
import { useLanguage } from "@/components/providers/LanguageProvider";
import { PrintProjectTemplate } from "@/components/projects/PrintProjectTemplate";
import { formatCurrency } from "@/lib/utils";
import { orderStatusLabel } from "@/lib/projects/project-meta";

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
  createdAt: string;
  items?: ProjectOrderItem[];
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

  // One order per supplier — composite awards return several
  const [orders, setOrders] = useState<ProjectOrder[]>([]);
  const [loading, setLoading] = useState(true);
  // Bumped by the ErrorState retry to re-run the load effect below.
  const [reloadKey, setReloadKey] = useState(0);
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
  }, [projectId, router, toast, t, locale, reloadKey]);

  if (loading) {
    return (
      <PageContainer>
        <div className="space-y-6">
          <div className="space-y-3 border-b border-border pb-6">
            <Skeleton className="h-6 w-24" />
            <Skeleton className="h-9 w-64 max-w-full" />
            <Skeleton className="h-4 w-44" />
          </div>
          <Skeleton className="h-32 rounded-md" />
          <Skeleton className="h-56 rounded-md" />
        </div>
      </PageContainer>
    );
  }

  if (!order) {
    return (
      <PageContainer>
        <ErrorState
          title={locale === "ar" ? "تعذّر تحميل طلب المشروع" : "Couldn't load the project order"}
          description={
            locale === "ar"
              ? "حصلت مشكلة وإحنا بنجيب بيانات الطلب. جرّب تاني بعد لحظات."
              : "Something went wrong while loading this order. Please try again in a moment."
          }
          onRetry={() => setReloadKey((k) => k + 1)}
        />
      </PageContainer>
    );
  }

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
    <PageContainer>
      <PageHeader
        size="detail"
        className="mb-6"
        breadcrumb={
          <Link
            href={`/projects/${order.project?.id}`}
            className="-ms-1 inline-flex min-h-11 items-center gap-1.5 rounded px-1 text-small text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <ArrowRight className="size-4 ltr:rotate-180" />
            {t.common.back}
          </Link>
        }
        title={
          <span className="flex flex-wrap items-center gap-3">
            <span>
              {isMultiple ? (
                `${t.projectDetails.projectOrder?.titleMultiple || "Project Orders"} (${orders.length})`
              ) : (
                <span dir="ltr" className="tabular-nums">
                  {order.orderNumber}
                </span>
              )}
            </span>
            {!isMultiple && (
              <StatusBadge
                status={order.status}
                label={orderStatusLabel(order.status, locale)}
                className="align-middle"
              />
            )}
          </span>
        }
        description={
          <span className="inline-flex items-center gap-1.5 text-small">
            <FileText className="size-4" />
            {t.projectDetails.projectOrder?.createdOn || "Created on"}{" "}
            {new Date(order.createdAt).toLocaleDateString(locale === "ar" ? "ar-EG" : "en-GB")}
          </span>
        }
        actions={
          <Button onClick={handlePrint} variant="outline" size="lg" className="flex-1 sm:flex-none">
            <Printer className="size-4" />
            {t.common.print}
          </Button>
        }
      />

      <div className="space-y-8">
        {/* Project context */}
        {order.project && (
          <Card className="bg-accent/30">
            <CardContent className="flex flex-col gap-4 p-4 sm:flex-row sm:items-start sm:justify-between sm:p-6">
              <div className="flex min-w-0 items-start gap-3">
                <div className="flex size-11 shrink-0 items-center justify-center rounded-lg bg-accent text-accent-foreground">
                  <FileText className="size-5" />
                </div>
                <div className="min-w-0">
                  <p className="text-caption uppercase tracking-wide text-muted-foreground">
                    {t.projectDetails.projectOrder?.project || "Project"}
                  </p>
                  <p className="text-h3 text-foreground">
                    {order.project.name}
                  </p>
                  {order.project.description && (
                    <p className="mt-1 text-small text-muted-foreground">
                      {order.project.description}
                    </p>
                  )}
                </div>
              </div>
              <Button
                variant="outline"
                size="lg"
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
          <section key={projectOrder.id} className="space-y-4">
            <div className="flex flex-wrap items-center gap-3">
              <div className="flex size-10 items-center justify-center rounded-lg bg-accent">
                <Package className="size-5 text-primary" />
              </div>
              <h2 className="text-h3 text-foreground">
                <span dir="ltr" className="tabular-nums">
                  {projectOrder.orderNumber}
                </span>
              </h2>
              <StatusBadge
                status={projectOrder.status}
                label={orderStatusLabel(projectOrder.status, locale)}
              />
            </div>

            <Card>
              <CardContent className="space-y-6 p-4 sm:p-6">
                <div className="flex flex-wrap items-end justify-between gap-4 rounded-md border border-border bg-surface p-4 sm:p-6">
                  <div>
                    <p className="text-caption uppercase tracking-wide text-muted-foreground">
                      {t.projectDetails.projectOrder?.totalAmount || "Total Amount"}
                    </p>
                    <p className="mt-2 text-h2 tabular-nums text-primary" dir="ltr">
                      {formatCurrency(projectOrder.total, locale, projectOrder.currency)}
                    </p>
                  </div>
                  <Badge variant="electric">{projectOrder.currency}</Badge>
                </div>

                {projectOrder.items && projectOrder.items.length > 0 && (
                  <div className="space-y-3">
                    <h3 className="text-body font-semibold text-foreground">
                      {t.projectDetails.projectOrder?.orderItems || "Order Items"}
                    </h3>

                    {/* Phones: one stacked row per line */}
                    <ul className="divide-y divide-border rounded-md border border-border md:hidden">
                      {projectOrder.items.map((item) => (
                        <li key={item.id} className="space-y-2 p-4">
                          <p className="text-small font-medium text-foreground">
                            {item.item?.name ||
                              t.projectDetails.projectOrder?.item ||
                              "Item"}
                          </p>
                          <div className="flex items-center justify-between gap-3 text-small">
                            <span className="text-muted-foreground tabular-nums">
                              {t.projectDetails.projectOrder?.quantity || "Quantity"}:{" "}
                              <span dir="ltr">{item.quantity}</span>
                              {" × "}
                              <span dir="ltr">
                                {formatCurrency(item.unitPrice, locale, projectOrder.currency)}
                              </span>
                            </span>
                            <span className="shrink-0 font-semibold tabular-nums text-foreground" dir="ltr">
                              {formatCurrency(item.totalPrice, locale, projectOrder.currency)}
                            </span>
                          </div>
                        </li>
                      ))}
                    </ul>

                    {/* Tablet and up: the table */}
                    <Table wrapperClassName="hidden md:block">
                      <THead className="text-caption uppercase tracking-wide">
                        <TR className="hover:bg-transparent">
                          <TH className="px-6">
                            {t.projectDetails.projectOrder?.item || "Item"}
                          </TH>
                          <TH className="text-end">
                            {t.projectDetails.projectOrder?.quantity || "Quantity"}
                          </TH>
                          <TH className="text-end">
                            {t.projectDetails.projectOrder?.unitPrice || "Unit Price"}
                          </TH>
                          <TH className="px-6 text-end">
                            {t.projectDetails.projectOrder?.total || "Total"}
                          </TH>
                        </TR>
                      </THead>
                      <TBody>
                        {projectOrder.items.map((item) => (
                          <TR key={item.id} className="transition-colors">
                            <TD className="px-6 py-4 font-medium text-foreground">
                              {item.item?.name ||
                                t.projectDetails.projectOrder?.item ||
                                "Item"}
                            </TD>
                            <TD className="py-4 text-end tabular-nums text-muted-foreground">
                              {item.quantity}
                            </TD>
                            <TD className="py-4 text-end tabular-nums text-muted-foreground">
                              {formatCurrency(item.unitPrice, locale, projectOrder.currency)}
                            </TD>
                            <TD className="px-6 py-4 text-end font-semibold tabular-nums text-foreground">
                              {formatCurrency(item.totalPrice, locale, projectOrder.currency)}
                            </TD>
                          </TR>
                        ))}
                      </TBody>
                    </Table>
                  </div>
                )}
              </CardContent>
            </Card>
          </section>
        ))}

        {/* Project Specification */}
        {spec && (
          <section className="space-y-4">
            <h2 className="text-h3 text-foreground">
              {t.projectDetails.specification || "Specification"}
            </h2>
            <Card>
              <CardContent className="p-4 sm:p-6">
                <div className="grid grid-cols-2 gap-4 md:grid-cols-3">
                  {specRows.map((row) => (
                    <div key={row.label} className="space-y-1">
                      <p className="text-caption text-muted-foreground">{row.label}</p>
                      <p className="text-small font-semibold capitalize">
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

      {/* Hidden Print Template */}
      <div id="print-order-content" className="hidden">
        <PrintProjectTemplate project={order.project || {}} order={order} />
      </div>
    </PageContainer>
  );
}
