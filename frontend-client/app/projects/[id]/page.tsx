"use client";

import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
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

type ProjectWithRelations = Project & {
  specifications?: ProjectSpecification[];
  bomItems?: BillOfMaterialItem[];
  offers?: SupplierOffer[];
};

export default function ProjectDetailsPage() {
  const params = useParams();
  const id = params?.id as string;

  const [project, setProject] = useState<ProjectWithRelations | null>(null);
  const [offers, setOffers] = useState<SupplierOffer[]>([]);
  const [loading, setLoading] = useState(true);
  const [generating, setGenerating] = useState(false);

  useEffect(() => {
    if (!id) return;
    const load = async () => {
      setLoading(true);
      try {
        const data = await apiClient.getProject(id);
        setProject(data);
        setOffers((data as any).offers || []);
      } finally {
        setLoading(false);
      }
    };
    load();
  }, [id]);

  const handleGenerateOffers = async () => {
    if (!id) return;
    setGenerating(true);
    try {
      const data = await apiClient.generateProjectOffers(id);
      setOffers(data || []);
    } finally {
      setGenerating(false);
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
              {project.description || "No description provided."}
            </p>
            <div className="mt-2 flex flex-wrap gap-4 text-xs text-gray-400">
              <span>
                Buildings:{" "}
                <span className="font-semibold text-gray-200">
                  {project.buildingsCount}
                </span>
              </span>
              <span>
                Floors/Building:{" "}
                <span className="font-semibold text-gray-200">
                  {project.floorsPerBuilding}
                </span>
              </span>
              <span>
                Elevators:{" "}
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
                  Specification
                </p>
                <div className="grid grid-cols-2 gap-2">
                  <span>
                    Capacity:{" "}
                    <span className="font-semibold">
                      {spec.capacityKg} kg
                    </span>
                  </span>
                  <span>
                    Speed:{" "}
                    <span className="font-semibold">
                      {spec.speedMps} m/s
                    </span>
                  </span>
                  <span>
                    Stops:{" "}
                    <span className="font-semibold">{spec.stops}</span>
                  </span>
                  <span>
                    Door:{" "}
                    <span className="font-semibold">
                      {spec.doorType.toLowerCase()}
                    </span>
                  </span>
                  <span>
                    Machine:{" "}
                    <span className="font-semibold">
                      {spec.machineType.toLowerCase()}
                    </span>
                  </span>
                  <span>
                    Control:{" "}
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
          <h2 className="text-lg font-semibold text-foreground">
            Bill of materials
          </h2>
          <p className="text-xs text-muted-foreground">
            Generated from your project specification.
          </p>
        </div>
        <BOMTable items={project.bomItems || []} />
      </section>

      <section>
        <OfferList
          offers={offers}
          onGenerateOffers={handleGenerateOffers}
          generating={generating}
        />
      </section>
    </div>
  );
}


