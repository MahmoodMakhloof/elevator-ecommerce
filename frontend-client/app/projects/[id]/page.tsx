"use client";

import { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { apiClient } from "@/lib/api/client";
import type {
  Project,
  ProjectSpecification,
  BillOfMaterialItem,
  SupplierOffer
} from "@/lib/types";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { BOMTable } from "@/components/projects/BOMTable";
import { OfferList } from "@/components/projects/OfferList";
import { Skeleton } from "@/components/ui/skeleton";
import { formatCurrency } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { useToast } from "@/hooks/use-toast";
import { CheckCircle2, XCircle, AlertCircle } from "lucide-react";
import { useLanguage } from "@/components/providers/LanguageProvider";

type ProjectWithRelations = Project & {
  specifications?: ProjectSpecification[];
  bomItems?: BillOfMaterialItem[];
  offers?: SupplierOffer[];
  bomConfirmedAt?: string | null;
};

export default function ProjectDetailsPage() {
  const params = useParams();
  const router = useRouter();
  const id = params?.id as string;
  const { toast } = useToast();
  const { t } = useLanguage();

  const [project, setProject] = useState<ProjectWithRelations | null>(null);
  const [offers, setOffers] = useState<SupplierOffer[]>([]);
  const [loading, setLoading] = useState(true);
  const [generating, setGenerating] = useState(false);
  const [confirming, setConfirming] = useState(false);

  const loadProject = async () => {
    if (!id) return;
    setLoading(true);
    try {
      const data = await apiClient.getProject(id);
      setProject(data);
      setOffers((data as any).offers || []);
    } catch (error: any) {
      toast({
        title: t('common.error'),
        description: error.response?.data?.message || t('projectDetails.errors.loadFailed'),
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
        title: t('projectDetails.bom.notConfirmedTitle'),
        description: t('projectDetails.bom.notConfirmedMessage'),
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
          title: t('projectDetails.offers.noOffers'),
          description: t('projectDetails.offers.noOffersMessage'),
          variant: "destructive",
        });
      } else {
        toast({
          title: t('common.success'),
          description: t('projectDetails.offers.generateSuccess').replace('{count}', data.length.toString()),
        });
      }
    } catch (error: any) {
      toast({
        title: t('common.error'),
        description: error.response?.data?.message || t('projectDetails.offers.generateError'),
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
        title: t('common.success'),
        description: t('projectDetails.bom.confirmSuccess'),
      });
      await loadProject();
    } catch (error: any) {
      toast({
        title: t('common.error'),
        description: error.response?.data?.message || t('projectDetails.bom.confirmError'),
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
        title: t('common.success'),
        description: t('projectDetails.bom.unconfirmSuccess'),
      });
      await loadProject();
    } catch (error: any) {
      toast({
        title: t('common.error'),
        description: error.response?.data?.message || t('projectDetails.bom.unconfirmError'),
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
    <div className="space-y-10">
      <section className="rounded-2xl border border-gray-800 bg-gradient-to-br from-gray-950 via-gray-900 to-slate-900 p-6">
        <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
          <div className="space-y-2">
            <div className="flex items-center gap-2">
              <h1 className="text-2xl font-semibold text-white">
                {project.name}
              </h1>
              <Badge variant="outline" className="border-primary/40 text-[11px]">
                {project.status.toLowerCase()}
              </Badge>
            </div>
            <p className="text-sm text-gray-300">
              {project.description || t('projectDetails.noDescription')}
            </p>
            <div className="mt-2 flex flex-wrap gap-4 text-xs text-gray-400">
              <span>
                {t('projectDetails.buildings')}:{" "}
                <span className="font-semibold text-gray-200">
                  {project.buildingsCount}
                </span>
              </span>
              <span>
                {t('projectDetails.floorsPerBuilding')}:{" "}
                <span className="font-semibold text-gray-200">
                  {project.floorsPerBuilding}
                </span>
              </span>
              <span>
                {t('projectDetails.elevators')}:{" "}
                <span className="font-semibold text-gray-200">
                  {project.elevatorsCount}
                </span>
              </span>
            </div>
          </div>

          {spec && (
            <Card className="w-full max-w-md border border-gray-800 bg-gray-950">
              <CardContent className="space-y-2 p-4 text-xs text-gray-200">
                <p className="text-[11px] font-semibold uppercase text-gray-400">
                  {t('projectDetails.specification')}
                </p>
                <div className="grid grid-cols-2 gap-2">
                  <span>
                    {t('projectDetails.capacity')}:{" "}
                    <span className="font-semibold">
                      {spec.capacityKg} kg
                    </span>
                  </span>
                  <span>
                    {t('projectDetails.speed')}:{" "}
                    <span className="font-semibold">
                      {spec.speedMps} m/s
                    </span>
                  </span>
                  <span>
                    {t('projectDetails.stops')}:{" "}
                    <span className="font-semibold">{spec.stops}</span>
                  </span>
                  <span>
                    {t('projectDetails.door')}:{" "}
                    <span className="font-semibold">
                      {spec.doorType.toLowerCase()}
                    </span>
                  </span>
                  <span>
                    {t('projectDetails.machine')}:{" "}
                    <span className="font-semibold">
                      {spec.machineType.toLowerCase()}
                    </span>
                  </span>
                  <span>
                    {t('projectDetails.control')}:{" "}
                    <span className="font-semibold">
                      {spec.controlType.toLowerCase()}
                    </span>
                  </span>
                </div>
              </CardContent>
            </Card>
          )}
        </div>
      </section>

      <section className="space-y-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <h2 className="text-lg font-semibold text-foreground">
              {t('projectDetails.bom.title')}
            </h2>
            {project.bomConfirmedAt ? (
              <Badge variant="outline" className="border-green-500/40 text-green-400">
                <CheckCircle2 className="mr-1 h-3 w-3" />
                {t('projectDetails.bom.confirmed')}
              </Badge>
            ) : (
              <Badge variant="outline" className="border-yellow-500/40 text-yellow-400">
                <AlertCircle className="mr-1 h-3 w-3" />
                {t('projectDetails.bom.notConfirmed')}
              </Badge>
            )}
          </div>
          <div className="flex items-center gap-2">
            {project.bomConfirmedAt ? (
              <Button
                onClick={handleUnconfirmBom}
                disabled={confirming}
                variant="outline"
                size="sm"
              >
                <XCircle className="mr-2 h-4 w-4" />
                {t('projectDetails.bom.unconfirmButton')}
              </Button>
            ) : (
              <Button
                onClick={handleConfirmBom}
                disabled={confirming || !project.bomItems || project.bomItems.length === 0}
                size="sm"
              >
                <CheckCircle2 className="mr-2 h-4 w-4" />
                {t('projectDetails.bom.confirmButton')}
              </Button>
            )}
          </div>
        </div>
        <BOMTable
          items={project.bomItems || []}
          projectId={id}
          isConfirmed={!!project.bomConfirmedAt}
          onUpdate={loadProject}
        />
        {!project.bomConfirmedAt && project.bomItems && project.bomItems.length > 0 && (
          <div className="rounded-lg border border-yellow-500/20 bg-yellow-500/10 p-3 text-sm text-yellow-400">
            <p className="flex items-center gap-2">
              <AlertCircle className="h-4 w-4" />
              {t('projectDetails.bom.confirmWarning')}
            </p>
          </div>
        )}
        
        {project.bomConfirmedAt && (
          <div className="rounded-lg border border-green-500/20 bg-green-500/10 p-4">
            <div className="flex items-center gap-2 text-green-400">
              <CheckCircle2 className="h-4 w-4" />
              <span className="text-sm font-medium">{t('projectDetails.bom.confirmed')}</span>
            </div>
            <p className="mt-2 text-sm text-green-300">
              {t('projectDetails.bom.confirmedMessage').replace('{count}', (project.bomItems?.length || 0).toString())}
            </p>
          </div>
        )}
      </section>

      <section>
        <OfferList
          offers={offers}
          projectId={project.id}
          projectStatus={project.status}
          onGenerateOffers={handleGenerateOffers}
          generating={generating}
          canGenerate={!!project.bomConfirmedAt}
        />
      </section>
    </div>
  );
}


