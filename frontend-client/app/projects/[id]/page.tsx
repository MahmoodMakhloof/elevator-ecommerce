"use client";

import { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { apiClient } from "@/lib/api/client";
import type {
  Project,
  ProjectSpecification,
  BillOfMaterialItem,
  SupplierOffer,
  TraderProfile,
} from "@/lib/types";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { BOMTable } from "@/components/projects/BOMTable";
import { OfferList } from "@/components/projects/OfferList";
import { Skeleton } from "@/components/ui/skeleton";
import { Button } from "@/components/ui/button";
import { useToast } from "@/hooks/use-toast";
import {
  CheckCircle2,
  XCircle,
  AlertCircle,
  Package,
  Eye,
  Building2,
  Printer,
  ArrowUpDown,
  MapPin,
} from "lucide-react";
import { useLanguage } from "@/components/providers/LanguageProvider";
import { PrintProjectTemplate } from "@/components/projects/PrintProjectTemplate";

type ProjectOrder = {
  id: string;
  orderNumber: string;
  status: string;
  total: number;
  currency: string;
  commissionRate: number;
  commissionAmount: number;
  createdAt: string;
  items?: Array<{
    id: string;
    quantity: number;
    unitPrice: number;
    totalPrice: number;
    item?: {
      id: string;
      name: string;
      nameAr?: string;
    };
  }>;
};

type ProjectWithRelations = Project & {
  specifications?: ProjectSpecification[];
  bomItems?: BillOfMaterialItem[];
  offers?: SupplierOffer[];
  bomConfirmedAt?: string | null;
  projectOrderId?: string | null;
  assignedTraderId?: string | null;
  assignedTrader?: TraderProfile;
  projectOrder?: ProjectOrder;
};

export default function ProjectDetailsPage() {
  const params = useParams();
  const id = params?.id as string;
  const { toast } = useToast();
  const { t, locale } = useLanguage();
  const router = useRouter();

  const [project, setProject] = useState<ProjectWithRelations | null>(null);
  const [offers, setOffers] = useState<SupplierOffer[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [confirming, setConfirming] = useState(false);

  const hasAcceptedOffer = !!project?.projectOrderId;

  const handlePrint = () => {
    if (!project) return;

    const printWindow = window.open("", "_blank");
    if (!printWindow) return;

    const printContent = document.getElementById("print-content");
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
          <title>${project.name} - ${t.projectDetails.title}</title>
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

  const loadProject = async () => {
    if (!id) return;
    setLoading(true);
    setError(false);
    try {
      const data = await apiClient.getProject(id);
      setProject(data);
      setOffers((data as any).offers || []);
    } catch (err: any) {
      setError(true);
      toast({
        title: t.common.error,
        description:
          err.response?.data?.message || t.projectDetails.errors.loadFailed,
        variant: "destructive",
      });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadProject();
  }, [id]);

  const handleGenerateOffers = async () => {
    if (!id) return;
    if (!project?.bomConfirmedAt) {
      toast({
        title: t.projectDetails.bom.notConfirmedTitle,
        description: t.projectDetails.bom.notConfirmedMessage,
        variant: "destructive",
      });
      return;
    }
    setGenerating(true);
    try {
      const data = await apiClient.generateProjectOffers(id);
      setOffers(data || []);
      if (data.length === 0) {
        toast({
          title: t.projectDetails.offers.noOffers,
          description: t.projectDetails.offers.noOffersMessage,
          variant: "destructive",
        });
      } else {
        toast({
          title: t.common.success,
          description: t.projectDetails.offers.generateSuccess.replace(
            "{count}",
            data.length.toString()
          ),
        });
      }
    } catch (err: any) {
      toast({
        title: t.common.error,
        description:
          err.response?.data?.message || t.projectDetails.offers.generateError,
        variant: "destructive",
      });
    } finally {
      setGenerating(false);
    }
  };

  const handleConfirmBom = async () => {
    if (!id) return;
    setConfirming(true);
    try {
      await apiClient.confirmBom(id);
      toast({
        title: t.common.success,
        description: t.projectDetails.bom.confirmSuccess,
      });
      await loadProject();
    } catch (err: any) {
      toast({
        title: t.common.error,
        description:
          err.response?.data?.message || t.projectDetails.bom.confirmError,
        variant: "destructive",
      });
    } finally {
      setConfirming(false);
    }
  };

  const handleUnconfirmBom = async () => {
    if (!id) return;
    setConfirming(true);
    try {
      await apiClient.unconfirmBom(id);
      toast({
        title: t.common.success,
        description: t.projectDetails.bom.unconfirmSuccess,
      });
      await loadProject();
    } catch (err: any) {
      toast({
        title: t.common.error,
        description:
          err.response?.data?.message || t.projectDetails.bom.unconfirmError,
        variant: "destructive",
      });
    } finally {
      setConfirming(false);
    }
  };

  if (loading) {
    return (
      <div className="container mx-auto max-w-7xl px-4 py-12">
        <div className="space-y-6">
          <Skeleton className="h-44 rounded-xl" />
          <Skeleton className="h-12 w-64 rounded-lg" />
          <Skeleton className="h-56 rounded-xl" />
        </div>
      </div>
    );
  }

  if (error || !project) {
    return (
      <div className="container mx-auto max-w-3xl px-4 py-16">
        <div className="rounded-xl border border-border bg-destructive-soft p-10 text-center">
          <AlertCircle className="mx-auto size-8 text-destructive" />
          <h2 className="mt-4 text-lg font-semibold">{t.common.error}</h2>
          <p className="mx-auto mt-1 max-w-sm text-sm text-muted-foreground">
            {t.projectDetails.errors.loadFailed}
          </p>
          <div className="mt-6 flex justify-center gap-3">
            <Button variant="outline" onClick={loadProject}>
              {locale === "ar" ? "إعادة المحاولة" : "Try again"}
            </Button>
            <Button onClick={() => router.push("/projects")}>
              {t.projects.myProjects}
            </Button>
          </div>
        </div>
      </div>
    );
  }

  const spec = project.specifications?.[0];

  const headerStats = [
    {
      icon: Building2,
      value: project.buildingsCount,
      label: t.projectDetails.buildings,
    },
    {
      icon: Package,
      value: project.floorsPerBuilding,
      label: t.projectDetails.floorsPerBuilding,
    },
    {
      icon: ArrowUpDown,
      value: project.elevatorsCount,
      label: t.projectDetails.elevators,
    },
  ];

  const specRows = spec
    ? [
        { label: t.projectDetails.capacity, value: `${spec.capacityKg} kg` },
        { label: t.projectDetails.speed, value: `${spec.speedMps} m/s` },
        { label: t.projectDetails.stops, value: spec.stops },
        { label: t.projectDetails.door, value: spec.doorType.toLowerCase() },
        { label: t.projectDetails.machine, value: spec.machineType.toLowerCase() },
        { label: t.projectDetails.control, value: spec.controlType.toLowerCase() },
      ]
    : [];

  return (
    <div className="container mx-auto max-w-7xl px-4 py-12 lg:py-16">
      {/* Print Button */}
      <div className="mb-4 flex justify-end">
        <Button onClick={handlePrint} variant="outline">
          <Printer className="size-4" />
          {t.common.print}
        </Button>
      </div>

      {/* Hidden Print Template */}
      <div id="print-content" className="hidden">
        {project && (
          <PrintProjectTemplate
            project={project}
            offer={offers.find((o) => o.id === project.projectOrderId)}
            order={project.projectOrder}
          />
        )}
      </div>

      <div className="space-y-10">
        {/* Project summary header */}
        <section className="rounded-xl border border-border bg-card p-6 shadow-sm sm:p-8">
          <div className="flex flex-col gap-8 lg:flex-row lg:items-start lg:justify-between">
            <div className="flex-1 space-y-5">
              <div className="flex flex-wrap items-center gap-3">
                <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">
                  {project.name}
                </h1>
                <Badge variant="outline">{project.status.toLowerCase()}</Badge>
              </div>
              <p className="max-w-3xl leading-relaxed text-muted-foreground">
                {project.description || t.projectDetails.noDescription}
              </p>
              <div className="flex flex-wrap gap-6">
                {headerStats.map(({ icon: Icon, value, label }) => (
                  <div key={label} className="flex items-center gap-3">
                    <div className="flex size-10 items-center justify-center rounded-lg bg-accent">
                      <Icon className="size-5 text-primary" />
                    </div>
                    <div>
                      <p className="text-xs text-muted-foreground">{label}</p>
                      <p className="font-semibold">{value}</p>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {spec && (
              <Card className="w-full bg-surface lg:w-96">
                <CardContent className="space-y-4 p-6">
                  <div className="flex items-center gap-2 border-b border-border pb-3">
                    <div className="flex size-8 items-center justify-center rounded-lg bg-accent">
                      <Package className="size-4 text-primary" />
                    </div>
                    <p className="text-sm font-semibold">
                      {t.projectDetails.specification}
                    </p>
                  </div>
                  <div className="grid grid-cols-2 gap-4">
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
            )}
          </div>
        </section>

        {/* Accepted Supplier */}
        {hasAcceptedOffer && project.assignedTrader && (
          <section className="space-y-5">
            <div className="flex items-center gap-3">
              <div className="flex size-10 items-center justify-center rounded-lg bg-success-soft">
                <Building2 className="size-5 text-success" />
              </div>
              <h2 className="text-xl font-semibold tracking-tight">
                {t.projectDetails.acceptedSupplier.title}
              </h2>
            </div>
            <Card className="border-success/30 bg-success-soft/40">
              <CardContent className="p-6 sm:p-8">
                <div className="flex flex-col gap-6 lg:flex-row lg:items-center lg:justify-between">
                  <div className="flex-1 space-y-4">
                    <div className="flex items-center gap-4">
                      <div className="flex size-14 items-center justify-center rounded-xl bg-success-soft ring-1 ring-success/30">
                        <CheckCircle2 className="size-7 text-success" />
                      </div>
                      <div>
                        <h3 className="text-xl font-semibold tracking-tight">
                          {project.assignedTrader.companyName}
                        </h3>
                        <p className="mt-0.5 text-sm font-medium text-success">
                          {t.projectDetails.acceptedSupplier.selectedSupplier}
                        </p>
                      </div>
                    </div>
                    {project.assignedTrader.description && (
                      <p className="max-w-2xl text-sm leading-relaxed text-muted-foreground ps-[4.5rem]">
                        {project.assignedTrader.description}
                      </p>
                    )}
                    <div className="flex flex-wrap items-center gap-4 ps-[4.5rem] text-sm">
                      {project.assignedTrader.city && (
                        <div className="flex items-center gap-1.5 text-muted-foreground">
                          <MapPin className="size-4" />
                          <span>
                            {project.assignedTrader.city}
                            {project.assignedTrader.governorate &&
                              `, ${project.assignedTrader.governorate}`}
                          </span>
                        </div>
                      )}
                      {project.assignedTrader.isVerified && (
                        <Badge variant="success">
                          <CheckCircle2 className="size-3" />
                          {t.projectDetails.acceptedSupplier.verified}
                        </Badge>
                      )}
                    </div>
                  </div>
                  {project.projectOrder && (
                    <Button
                      size="lg"
                      onClick={() => router.push(`/project-orders/${project.id}`)}
                    >
                      <Eye className="size-5" />
                      {t.projectDetails.acceptedSupplier.viewOrderDetails}
                    </Button>
                  )}
                </div>
              </CardContent>
            </Card>
          </section>
        )}

        {/* Project Order Details */}
        {hasAcceptedOffer && project.projectOrder && (
          <section className="space-y-5">
            <div className="flex items-center gap-3">
              <div className="flex size-10 items-center justify-center rounded-lg bg-accent">
                <Package className="size-5 text-primary" />
              </div>
              <h2 className="text-xl font-semibold tracking-tight">
                {t.projectDetails.projectOrder.title}
              </h2>
            </div>
            <Card>
              <CardContent className="space-y-6 p-6 sm:p-8">
                {/* Order Header */}
                <div className="flex flex-col gap-4 border-b border-border pb-6 lg:flex-row lg:items-center lg:justify-between">
                  <div>
                    <h3 className="text-xl font-semibold tracking-tight">
                      {project.projectOrder.orderNumber}
                    </h3>
                    <p className="mt-1 text-sm text-muted-foreground">
                      {t.projectDetails.projectOrder.createdOn}{" "}
                      {new Date(
                        project.projectOrder.createdAt
                      ).toLocaleDateString()}
                    </p>
                  </div>
                  <Badge variant="info">{project.projectOrder.status}</Badge>
                </div>

                {/* Order Summary */}
                <div className="rounded-xl border border-border bg-surface p-6">
                  <p className="text-xs uppercase tracking-wide text-muted-foreground">
                    {t.projectDetails.projectOrder.totalAmount}
                  </p>
                  <p className="mt-2 text-3xl font-semibold tracking-tight text-primary">
                    {project.projectOrder.total.toFixed(2)}
                  </p>
                  <p className="mt-1 text-sm text-muted-foreground">
                    {project.projectOrder.currency}
                  </p>
                </div>

                {/* Order Items */}
                {project.projectOrder.items &&
                  project.projectOrder.items.length > 0 && (
                    <div className="space-y-4">
                      <h4 className="font-semibold">
                        {t.projectDetails.projectOrder.orderItems}
                      </h4>
                      <div className="overflow-x-auto rounded-xl border border-border">
                        <table className="w-full text-sm">
                          <thead className="bg-surface text-xs uppercase tracking-wide text-muted-foreground">
                            <tr>
                              <th className="px-6 py-3 text-start font-medium">
                                {t.projectDetails.projectOrder.item}
                              </th>
                              <th className="px-6 py-3 text-end font-medium">
                                {t.projectDetails.projectOrder.quantity}
                              </th>
                              <th className="px-6 py-3 text-end font-medium">
                                {t.projectDetails.projectOrder.unitPrice}
                              </th>
                              <th className="px-6 py-3 text-end font-medium">
                                {t.projectDetails.projectOrder.total}
                              </th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-border">
                            {project.projectOrder.items.map((item) => (
                              <tr
                                key={item.id}
                                className="transition-colors hover:bg-surface"
                              >
                                <td className="px-6 py-4">
                                  {item.item?.name ||
                                    t.projectDetails.projectOrder.item}
                                </td>
                                <td className="px-6 py-4 text-end">
                                  {item.quantity}
                                </td>
                                <td className="px-6 py-4 text-end">
                                  {item.unitPrice.toFixed(2)}{" "}
                                  {project.projectOrder?.currency}
                                </td>
                                <td className="px-6 py-4 text-end font-semibold">
                                  {item.totalPrice.toFixed(2)}{" "}
                                  {project.projectOrder?.currency}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  )}

                <div className="border-t border-border pt-6">
                  <Button
                    onClick={() => router.push(`/project-orders/${project.id}`)}
                    className="w-full"
                    variant="outline"
                    size="lg"
                  >
                    <Eye className="size-5" />
                    {t.projectDetails.projectOrder.viewFullOrderDetails}
                  </Button>
                </div>
              </CardContent>
            </Card>
          </section>
        )}

        {/* BOM */}
        <section className="space-y-5">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex flex-wrap items-center gap-3">
              <div className="flex size-10 items-center justify-center rounded-lg bg-accent">
                <Package className="size-5 text-primary" />
              </div>
              <h2 className="text-xl font-semibold tracking-tight">
                {t.projectDetails.bom.title}
              </h2>
              {project.bomConfirmedAt ? (
                <Badge variant="success">
                  <CheckCircle2 className="size-3.5" />
                  {t.projectDetails.bom.confirmed}
                </Badge>
              ) : (
                <Badge variant="warning">
                  <AlertCircle className="size-3.5" />
                  {t.projectDetails.bom.notConfirmed}
                </Badge>
              )}
              {hasAcceptedOffer && (
                <Badge variant="destructive">
                  <XCircle className="size-3.5" />
                  {t.projectDetails.bomLocked.title}
                </Badge>
              )}
            </div>
            <div className="flex items-center gap-3">
              {!hasAcceptedOffer && project.bomConfirmedAt ? (
                <Button onClick={handleUnconfirmBom} disabled={confirming} variant="outline">
                  <XCircle className="size-4" />
                  {t.projectDetails.bom.unconfirmButton}
                </Button>
              ) : !hasAcceptedOffer ? (
                <Button
                  onClick={handleConfirmBom}
                  disabled={
                    confirming || !project.bomItems || project.bomItems.length === 0
                  }
                >
                  <CheckCircle2 className="size-4" />
                  {t.projectDetails.bom.confirmButton}
                </Button>
              ) : null}
            </div>
          </div>
          <BOMTable
            items={project.bomItems || []}
            projectId={id}
            isConfirmed={!!project.bomConfirmedAt || hasAcceptedOffer}
            onUpdate={loadProject}
          />
          {!project.bomConfirmedAt &&
            project.bomItems &&
            project.bomItems.length > 0 &&
            !hasAcceptedOffer && (
              <div className="rounded-xl border border-warning/30 bg-warning-soft p-4 text-sm text-warning">
                <p className="flex items-start gap-3">
                  <AlertCircle className="mt-0.5 size-5 shrink-0" />
                  <span className="leading-relaxed">
                    {t.projectDetails.bom.confirmWarning}
                  </span>
                </p>
              </div>
            )}

          {project.bomConfirmedAt && !hasAcceptedOffer && (
            <div className="rounded-xl border border-success/30 bg-success-soft p-5">
              <div className="flex items-center gap-3 text-success">
                <CheckCircle2 className="size-5 shrink-0" />
                <span className="font-semibold">
                  {t.projectDetails.bom.confirmed}
                </span>
              </div>
              <p className="mt-2 text-sm leading-relaxed text-success/90">
                {t.projectDetails.bom.confirmedMessage.replace(
                  "{count}",
                  (project.bomItems?.length || 0).toString()
                )}
              </p>
            </div>
          )}

          {hasAcceptedOffer && (
            <div className="rounded-xl border border-destructive/30 bg-destructive-soft p-5">
              <div className="flex items-center gap-3 text-destructive">
                <XCircle className="size-5 shrink-0" />
                <span className="font-semibold">
                  {t.projectDetails.bomLocked.title}
                </span>
              </div>
              <p className="mt-2 text-sm leading-relaxed text-destructive/90">
                {t.projectDetails.bomLocked.message}
              </p>
            </div>
          )}
        </section>

        {!hasAcceptedOffer && (
          <section>
            <OfferList
              offers={offers}
              projectId={project.id}
              projectStatus={project.status}
              onGenerateOffers={handleGenerateOffers}
              generating={generating}
              canGenerate={!!project.bomConfirmedAt && !hasAcceptedOffer}
            />
          </section>
        )}
      </div>
    </div>
  );
}
