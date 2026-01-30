"use client";

import { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { apiClient } from "@/lib/api/client";
import type {
  Project,
  ProjectSpecification,
  BillOfMaterialItem,
  SupplierOffer,
  TraderProfile
} from "@/lib/types";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { BOMTable } from "@/components/projects/BOMTable";
import { OfferList } from "@/components/projects/OfferList";
import { Skeleton } from "@/components/ui/skeleton";
import { Button } from "@/components/ui/button";
import { useToast } from "@/hooks/use-toast";
import { CheckCircle2, XCircle, AlertCircle, Package, Eye, Building2, Printer } from "lucide-react";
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
  const { t } = useLanguage();
  const router = useRouter();

  const [project, setProject] = useState<ProjectWithRelations | null>(null);
  const [offers, setOffers] = useState<SupplierOffer[]>([]);
  const [loading, setLoading] = useState(true);
  const [generating, setGenerating] = useState(false);
  const [confirming, setConfirming] = useState(false);

  const hasAcceptedOffer = !!project?.projectOrderId;
  const isProjectOrdered = project?.status === 'ORDERED';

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
    try {
      const data = await apiClient.getProject(id);
      setProject(data);
      setOffers((data as any).offers || []);
    } catch (error: any) {
      toast({
        title: t.common.error,
        description: error.response?.data?.message || t.projectDetails.errors.loadFailed,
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
          description: t.projectDetails.offers.generateSuccess.replace('{count}', data.length.toString()),
        });
      }
    } catch (error: any) {
      toast({
        title: t.common.error,
        description: error.response?.data?.message || t.projectDetails.offers.generateError,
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
    } catch (error: any) {
      toast({
        title: t.common.error,
        description: error.response?.data?.message || t.projectDetails.bom.confirmError,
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
    } catch (error: any) {
      toast({
        title: t.common.error,
        description: error.response?.data?.message || t.projectDetails.bom.unconfirmError,
        variant: "destructive",
      });
    } finally {
      setConfirming(false);
    }
  };

  if (loading || !project) {
    return (
      <div className="space-y-6">
        <Skeleton className="h-32 rounded-2xl bg-gray-900/60" />
        <Skeleton className="h-40 rounded-2xl bg-gray-900/40" />
      </div>
    );
  }

  const spec = project.specifications?.[0];

  return (
    <div className="container mx-auto px-4 py-8 max-w-7xl">
      {/* Print Button */}
      <div className="mb-4 flex justify-end">
        <Button onClick={handlePrint} variant="outline" className="gap-2">
          <Printer className="h-4 w-4" />
          {t.common.print}
        </Button>
      </div>

      {/* Hidden Print Template */}
      <div id="print-content" className="hidden">
        {project && (
          <PrintProjectTemplate 
            project={project} 
            offer={offers.find(o => o.id === project.projectOrderId)}
            order={project.projectOrder}
          />
        )}
      </div>

      <div className="space-y-8">
        <section className="rounded-2xl border border-gray-800 bg-gradient-to-br from-gray-950 via-gray-900 to-slate-900 p-8 shadow-2xl">
        <div className="flex flex-col gap-6 lg:flex-row lg:items-start lg:justify-between">
          <div className="flex-1 space-y-4">
            <div className="flex items-center gap-3">
              <h1 className="text-3xl font-bold text-white">
                {project.name}
              </h1>
              <Badge variant="outline" className="border-primary/40 bg-primary/10 text-primary text-xs px-3 py-1">
                {project.status.toLowerCase()}
              </Badge>
            </div>
            <p className="text-base text-gray-300 leading-relaxed max-w-3xl">
              {project.description || t.projectDetails.noDescription}
            </p>
            <div className="mt-4 flex flex-wrap gap-6 text-sm">
              <div className="flex items-center gap-2">
                <div className="h-10 w-10 rounded-lg bg-primary/10 flex items-center justify-center">
                  <Building2 className="h-5 w-5 text-primary" />
                </div>
                <div>
                  <p className="text-xs text-gray-400">{t.projectDetails.buildings}</p>
                  <p className="font-semibold text-white">{project.buildingsCount}</p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <div className="h-10 w-10 rounded-lg bg-primary/10 flex items-center justify-center">
                  <Package className="h-5 w-5 text-primary" />
                </div>
                <div>
                  <p className="text-xs text-gray-400">{t.projectDetails.floorsPerBuilding}</p>
                  <p className="font-semibold text-white">{project.floorsPerBuilding}</p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <div className="h-10 w-10 rounded-lg bg-primary/10 flex items-center justify-center">
                  <Package className="h-5 w-5 text-primary" />
                </div>
                <div>
                  <p className="text-xs text-gray-400">{t.projectDetails.elevators}</p>
                  <p className="font-semibold text-white">{project.elevatorsCount}</p>
                </div>
              </div>
            </div>
          </div>

          {spec && (
            <Card className="w-full lg:w-96 border border-gray-800 bg-gray-950/80 backdrop-blur-sm shadow-xl">
              <CardContent className="space-y-4 p-6">
                <div className="flex items-center gap-2 pb-3 border-b border-gray-800">
                  <div className="h-8 w-8 rounded-lg bg-primary/10 flex items-center justify-center">
                    <Package className="h-4 w-4 text-primary" />
                  </div>
                  <p className="text-sm font-semibold text-white">
                    {t.projectDetails.specification}
                  </p>
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-1">
                    <p className="text-xs text-gray-400">{t.projectDetails.capacity}</p>
                    <p className="text-sm font-semibold text-white">{spec.capacityKg} kg</p>
                  </div>
                  <div className="space-y-1">
                    <p className="text-xs text-gray-400">{t.projectDetails.speed}</p>
                    <p className="text-sm font-semibold text-white">{spec.speedMps} m/s</p>
                  </div>
                  <div className="space-y-1">
                    <p className="text-xs text-gray-400">{t.projectDetails.stops}</p>
                    <p className="text-sm font-semibold text-white">{spec.stops}</p>
                  </div>
                  <div className="space-y-1">
                    <p className="text-xs text-gray-400">{t.projectDetails.door}</p>
                    <p className="text-sm font-semibold text-white">{spec.doorType.toLowerCase()}</p>
                  </div>
                  <div className="space-y-1">
                    <p className="text-xs text-gray-400">{t.projectDetails.machine}</p>
                    <p className="text-sm font-semibold text-white">{spec.machineType.toLowerCase()}</p>
                  </div>
                  <div className="space-y-1">
                    <p className="text-xs text-gray-400">{t.projectDetails.control}</p>
                    <p className="text-sm font-semibold text-white">{spec.controlType.toLowerCase()}</p>
                  </div>
                </div>
              </CardContent>
            </Card>
          )}
        </div>
      </section>

      {/* Accepted Supplier & Project Order Section */}
      {hasAcceptedOffer && project.assignedTrader && (
        <section className="space-y-5">
          <div className="flex items-center gap-3">
            <div className="h-10 w-10 rounded-xl bg-green-500/10 flex items-center justify-center">
              <Building2 className="h-5 w-5 text-green-400" />
            </div>
            <h2 className="text-xl font-bold text-foreground">
              {t.projectDetails.acceptedSupplier.title}
            </h2>
          </div>
          <Card className="border border-green-500/30 bg-gradient-to-br from-green-950/20 via-gray-900 to-gray-950 shadow-xl">
            <CardContent className="p-8">
              <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-6">
                <div className="space-y-4 flex-1">
                  <div className="flex items-center gap-4">
                    <div className="h-16 w-16 rounded-2xl bg-green-500/20 flex items-center justify-center ring-2 ring-green-500/30">
                      <CheckCircle2 className="h-8 w-8 text-green-400" />
                    </div>
                    <div>
                      <h3 className="text-2xl font-bold text-white">
                        {project.assignedTrader.companyName}
                      </h3>
                      <p className="text-sm text-green-400 font-medium mt-1">
                        {t.projectDetails.acceptedSupplier.selectedSupplier}
                      </p>
                    </div>
                  </div>
                  {project.assignedTrader.description && (
                    <p className="text-sm text-gray-300 leading-relaxed max-w-2xl pl-20">
                      {project.assignedTrader.description}
                    </p>
                  )}
                  <div className="flex flex-wrap gap-4 text-sm pl-20">
                    {project.assignedTrader.city && (
                      <div className="flex items-center gap-2 text-gray-400">
                        <span>📍</span>
                        <span>{project.assignedTrader.city}
                        {project.assignedTrader.governorate && `, ${project.assignedTrader.governorate}`}</span>
                      </div>
                    )}
                    {project.assignedTrader.isVerified && (
                      <Badge variant="outline" className="border-green-500/40 bg-green-500/10 text-green-400">
                        <CheckCircle2 className="mr-1 h-3 w-3" />
                        {t.projectDetails.acceptedSupplier.verified}
                      </Badge>
                    )}
                  </div>
                </div>
                {project.projectOrder && (
                  <Button
                    onClick={() => router.push(`/project-orders/${project.id}`)}
                    className="bg-primary hover:bg-primary/90 h-12 px-6 text-base shadow-lg"
                  >
                    <Eye className="mr-2 h-5 w-5" />
                    {t.projectDetails.acceptedSupplier.viewOrderDetails}
                  </Button>
                )}
              </div>
            </CardContent>
          </Card>
        </section>
      )}

      {/* Project Order Details Section */}
      {hasAcceptedOffer && project.projectOrder && (
        <section className="space-y-5">
          <div className="flex items-center gap-3">
            <div className="h-10 w-10 rounded-xl bg-primary/10 flex items-center justify-center">
              <Package className="h-5 w-5 text-primary" />
            </div>
            <h2 className="text-xl font-bold text-foreground">
              {t.projectDetails.projectOrder.title}
            </h2>
          </div>
          <Card className="border border-gray-800 bg-gray-950/80 backdrop-blur-sm shadow-xl">
            <CardContent className="p-8 space-y-6">
              {/* Order Header */}
              <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 pb-6 border-b border-gray-800">
                <div>
                  <h3 className="text-2xl font-bold text-white">
                    {project.projectOrder.orderNumber}
                  </h3>
                  <p className="text-sm text-gray-400 mt-2">
                    {t.projectDetails.projectOrder.createdOn} {new Date(project.projectOrder.createdAt).toLocaleDateString()}
                  </p>
                </div>
                <Badge variant="outline" className="border-blue-500/40 bg-blue-500/10 text-blue-400 px-4 py-2 text-sm">
                  {project.projectOrder.status}
                </Badge>
              </div>

              {/* Order Summary */}
              <div className="grid grid-cols-1 gap-6">
                <div className="bg-gradient-to-br from-gray-900/80 to-gray-900/40 rounded-xl p-6 border border-gray-800 shadow-lg">
                  <p className="text-xs text-gray-400 mb-2 uppercase tracking-wide">{t.projectDetails.projectOrder.totalAmount}</p>
                  <p className="text-3xl font-bold text-primary">
                    {project.projectOrder.total.toFixed(2)}
                  </p>
                  <p className="text-sm text-gray-400 mt-1">{project.projectOrder.currency}</p>
                </div>
              </div>

              {/* Order Items */}
              {project.projectOrder.items && project.projectOrder.items.length > 0 && (
                <div className="space-y-4">
                  <h4 className="text-base font-semibold text-gray-200">{t.projectDetails.projectOrder.orderItems}</h4>
                  <div className="overflow-x-auto rounded-xl border border-gray-800">
                    <table className="w-full text-sm">
                      <thead className="bg-gray-900/80 text-gray-400 uppercase text-xs">
                        <tr>
                          <th className="px-6 py-4 text-left font-semibold">{t.projectDetails.projectOrder.item}</th>
                          <th className="px-6 py-4 text-right font-semibold">{t.projectDetails.projectOrder.quantity}</th>
                          <th className="px-6 py-4 text-right font-semibold">{t.projectDetails.projectOrder.unitPrice}</th>
                          <th className="px-6 py-4 text-right font-semibold">{t.projectDetails.projectOrder.total}</th>
                        </tr>
                      </thead>
                      <tbody className="text-gray-300">
                        {project.projectOrder.items.map((item, index) => (
                          <tr key={item.id} className={`border-b border-gray-800 last:border-0 hover:bg-gray-900/40 transition-colors ${index % 2 === 0 ? 'bg-gray-950/20' : ''}`}>
                            <td className="px-6 py-4">
                              {item.item?.name || t.projectDetails.projectOrder.item}
                            </td>
                            <td className="px-6 py-4 text-right">{item.quantity}</td>
                            <td className="px-6 py-4 text-right">
                              {item.unitPrice.toFixed(2)} {project.projectOrder?.currency}
                            </td>
                            <td className="px-6 py-4 text-right font-semibold text-white">
                              {item.totalPrice.toFixed(2)} {project.projectOrder?.currency}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {/* Action Button */}
              <div className="pt-6 border-t border-gray-800">
                <Button
                  onClick={() => router.push(`/project-orders/${project.id}`)}
                  className="w-full h-12 text-base"
                  variant="outline"
                >
                  <Eye className="mr-2 h-5 w-5" />
                  {t.projectDetails.projectOrder.viewFullOrderDetails}
                </Button>
              </div>
            </CardContent>
          </Card>
        </section>
      )}

      <section className="space-y-5">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-4">
            <div className="h-10 w-10 rounded-xl bg-primary/10 flex items-center justify-center">
              <Package className="h-5 w-5 text-primary" />
            </div>
            <h2 className="text-xl font-bold text-foreground">
              {t.projectDetails.bom.title}
            </h2>
            {project.bomConfirmedAt ? (
              <Badge variant="outline" className="border-green-500/40 bg-green-500/10 text-green-400 px-3 py-1">
                <CheckCircle2 className="mr-1 h-4 w-4" />
                {t.projectDetails.bom.confirmed}
              </Badge>
            ) : (
              <Badge variant="outline" className="border-yellow-500/40 bg-yellow-500/10 text-yellow-400 px-3 py-1">
                <AlertCircle className="mr-1 h-4 w-4" />
                {t.projectDetails.bom.notConfirmed}
              </Badge>
            )}
            {hasAcceptedOffer && (
              <Badge variant="outline" className="border-red-500/40 bg-red-500/10 text-red-400 px-3 py-1">
                <XCircle className="mr-1 h-4 w-4" />
                Locked
              </Badge>
            )}
          </div>
          <div className="flex items-center gap-3">
            {!hasAcceptedOffer && project.bomConfirmedAt ? (
              <Button
                onClick={handleUnconfirmBom}
                disabled={confirming}
                variant="outline"
                size="default"
                className="h-11 px-5"
              >
                <XCircle className="mr-2 h-5 w-5" />
                {t.projectDetails.bom.unconfirmButton}
              </Button>
            ) : !hasAcceptedOffer ? (
              <Button
                onClick={handleConfirmBom}
                disabled={confirming || !project.bomItems || project.bomItems.length === 0}
                size="default"
                className="h-11 px-5 shadow-lg"
              >
                <CheckCircle2 className="mr-2 h-5 w-5" />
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
        {!project.bomConfirmedAt && project.bomItems && project.bomItems.length > 0 && !hasAcceptedOffer && (
          <div className="rounded-xl border border-yellow-500/30 bg-yellow-500/10 p-5 text-sm text-yellow-300 shadow-lg">
            <p className="flex items-center gap-3">
              <AlertCircle className="h-5 w-5 flex-shrink-0" />
              <span className="leading-relaxed">{t.projectDetails.bom.confirmWarning}</span>
            </p>
          </div>
        )}
        
        {project.bomConfirmedAt && !hasAcceptedOffer && (
          <div className="rounded-xl border border-green-500/30 bg-green-500/10 p-6 shadow-lg">
            <div className="flex items-center gap-3 text-green-400">
              <CheckCircle2 className="h-5 w-5 flex-shrink-0" />
              <span className="text-base font-semibold">{t.projectDetails.bom.confirmed}</span>
            </div>
            <p className="mt-3 text-sm text-green-300 leading-relaxed">
              {t.projectDetails.bom.confirmedMessage.replace('{count}', (project.bomItems?.length || 0).toString())}
            </p>
          </div>
        )}

        {hasAcceptedOffer && (
          <div className="rounded-xl border border-red-500/30 bg-red-500/10 p-6 shadow-lg">
            <div className="flex items-center gap-3 text-red-400">
              <XCircle className="h-5 w-5 flex-shrink-0" />
              <span className="text-base font-semibold">{t.projectDetails.bomLocked.title}</span>
            </div>
            <p className="mt-3 text-sm text-red-300 leading-relaxed">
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


