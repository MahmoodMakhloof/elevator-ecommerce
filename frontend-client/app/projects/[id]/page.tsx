"use client";

import { printElement } from "@/lib/print";

import { useEffect, useMemo, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { apiClient } from "@/lib/api/client";
import type {
  Project,
  ProjectSpecification,
  BillOfMaterialItem,
} from "@/lib/types";
import { Card, CardContent } from "@/components/ui/card";
import { Badge, type BadgeProps } from "@/components/ui/badge";
import { BOMTable } from "@/components/projects/BOMTable";
import { BomOutputs } from "@/components/projects/BomOutputs";
import {
  downloadBlobFile,
  tenderFromProjectHref,
  type BomEstimate,
  type OutputLine,
} from "@/lib/projects/bom-tool";
import { Skeleton } from "@/components/ui/skeleton";
import { Button } from "@/components/ui/button";
import { ErrorState } from "@/components/ui/error-state";
import { useToast } from "@/hooks/use-toast";
import Link from "next/link";
import {
  XCircle,
  Package,
  Eye,
  Printer,
  ArrowLeft,
  Settings2,
  FileSpreadsheet,
  Gavel,
  Info,
  Loader2,
} from "lucide-react";
import { useLanguage } from "@/components/providers/LanguageProvider";
import { PrintProjectTemplate } from "@/components/projects/PrintProjectTemplate";
import { formatCurrency } from "@/lib/utils";
import { useAuthStore } from "@/lib/store/auth.store";
import { ProjectLifecycle } from "@/components/projects/ProjectLifecycle";
import {
  capacityLabel,
  cabinTypeLabel,
  controlTypeLabel,
  doorTypeLabel,
  machineTypeLabel,
  originLabel,
  speedLabel,
} from "@/lib/projects/spec-labels";
import {
  formatDate,
  orderStatusLabel,
  projectCopy,
  projectRef,
  projectStatusKey,
  projectStatusVariant,
} from "@/lib/projects/project-meta";

type ProjectOrder = {
  id: string;
  orderNumber: string;
  status: string;
  total: number;
  currency: string;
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
      images?: string[];
    };
  }>;
};

type ProjectWithRelations = Project & {
  specifications?: ProjectSpecification[];
  bomItems?: BillOfMaterialItem[];
  bomConfirmedAt?: string | null;
  /** One per supplier — composite awards create several. Supplier identity is never sent to the customer. */
  projectOrders?: ProjectOrder[];
};

export default function ProjectDetailsPage() {
  const params = useParams();
  const id = params?.id as string;
  const { toast } = useToast();
  const { t, locale } = useLanguage();
  const router = useRouter();
  const user = useAuthStore((s) => s.user);

  const [project, setProject] = useState<ProjectWithRelations | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [estimate, setEstimate] = useState<BomEstimate | null>(null);
  const [estimating, setEstimating] = useState(false);

  const projectOrders = project?.projectOrders ?? [];
  // History only: Montra-managed awarding is retired (docs/BOM_TOOL.md), so
  // orders exist only on projects awarded before 2026-11-30.
  const hasAcceptedOffer =
    projectOrders.length > 0 || project?.status === "ORDERED";

  const handlePrint = () => {
    if (!project) return;
    const content = document.getElementById("print-content");
    if (content) printElement(content, `${projectRef(project.id)} — ${project.name}`, locale);
  };

  const loadProject = async () => {
    if (!id) return;
    setLoading(true);
    setError(false);
    try {
      const data = await apiClient.getProject(id);
      setProject(data);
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
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  // «تقديري» per line + total, refreshed whenever the BOM changes (edits reload the project).
  useEffect(() => {
    if (!id || !project?.bomItems?.length) {
      setEstimate(null);
      return;
    }
    let off = false;
    setEstimating(true);
    apiClient
      .getProjectBomEstimate(id)
      .then((res) => !off && setEstimate(res))
      .catch(() => !off && setEstimate(null))
      .finally(() => !off && setEstimating(false));
    return () => {
      off = true;
    };
  }, [id, project]);

  const estimates = useMemo(
    () => (estimate ? Object.fromEntries(estimate.lines.map((l) => [l.key, l.total])) : null),
    [estimate],
  );
  const outputLines: OutputLine[] = useMemo(
    () =>
      (project?.bomItems ?? []).map((row) => {
        const itemName = row.item ? (locale === "ar" ? row.item.nameAr || row.item.name : row.item.name) : "";
        return {
          key: row.id,
          name: itemName || row.productRole,
          quantity: row.quantity,
          unit: row.unit,
          specs: itemName && row.productRole !== itemName ? row.productRole : "",
        };
      }),
    [project?.bomItems, locale],
  );

  const handleExport = async () => {
    if (!id || !project) return;
    setExporting(true);
    try {
      const blob = await apiClient.exportProjectBom(id, locale);
      downloadBlobFile(`montra-bom-${projectRef(project.id).toLowerCase()}.xlsx`, blob);
    } catch (err: any) {
      toast({ title: t.common.error, description: t.bomTool.exportFailed, variant: "destructive" });
    } finally {
      setExporting(false);
    }
  };

  const handleConvertToTender = () => {
    if (!id) return;
    router.push(tenderFromProjectHref(id));
  };

  if (loading) {
    return (
      <div className="container mx-auto max-w-7xl px-3 py-8 lg:py-16">
        <div className="space-y-4">
          <div className="flex justify-end">
            <Skeleton className="h-10 w-28 rounded-md" />
          </div>
          <Card className="overflow-hidden">
            <CardContent className="space-y-4 p-4 sm:p-5">
              <div className="flex flex-col gap-5 lg:flex-row lg:justify-between">
                <div className="flex-1 space-y-4">
                  <Skeleton className="h-8 w-2/3 rounded-lg" />
                  <Skeleton className="h-4 w-full rounded" />
                  <Skeleton className="h-4 w-4/5 rounded" />
                  <div className="flex flex-wrap gap-4 pt-2">
                    {Array.from({ length: 3 }).map((_, i) => (
                      <Skeleton key={i} className="h-12 w-28 rounded-lg" />
                    ))}
                  </div>
                </div>
                <Skeleton className="h-52 w-full rounded-md lg:w-96" />
              </div>
            </CardContent>
          </Card>
          <Skeleton className="h-10 w-64 rounded-lg" />
          <Skeleton className="h-64 rounded-md" />
        </div>
      </div>
    );
  }

  if (error || !project) {
    return (
      <div className="container mx-auto max-w-3xl px-3 py-7">
        <ErrorState
          description={t.projectDetails.errors.loadFailed}
          onRetry={loadProject}
        />
        <div className="mt-6 flex justify-center">
          <Button variant="outline" onClick={() => router.push("/projects")}>
            {t.projects.myProjects}
          </Button>
        </div>
      </div>
    );
  }

  const loc = locale === "ar" ? "ar" : "en";
  const copy = projectCopy(loc);
  const specs = project.specifications ?? [];
  const bomCount = project.bomItems?.length ?? 0;

  // Localized labels, not the stored enum: this page used to print
  // "Semi_automatic" / "Geared" / "Plc" (capitalize on the raw value) inside an
  // Arabic page, and the units were English-only.
  const specRows = (spec: ProjectSpecification) =>
    [
      { label: t.projectDetails.capacity, value: capacityLabel(spec.capacityKg, loc) },
      { label: t.projectDetails.speed, value: speedLabel(spec.speedMps, loc) },
      { label: t.projectDetails.stops, value: spec.stops },
      { label: t.projectDetails.door, value: doorTypeLabel(spec.doorType, loc) },
      { label: t.projectDetails.machine, value: machineTypeLabel(spec.machineType, loc) },
      { label: t.projectDetails.control, value: controlTypeLabel(spec.controlType, loc) },
      spec.cabinType && { label: copy.cabin, value: cabinTypeLabel(spec.cabinType, loc) },
      spec.doorOriginPreference && {
        label: copy.doorOrigin,
        value: originLabel(spec.doorOriginPreference, loc),
      },
      spec.machineOriginPreference && {
        label: copy.machineOrigin,
        value: originLabel(spec.machineOriginPreference, loc),
      },
    ].filter(Boolean) as { label: string; value: React.ReactNode }[];

  return (
    <div className="min-h-screen bg-background">
      {/* Hidden print template — copied into the print window by printElement */}
      <div id="print-content" className="hidden">
        <PrintProjectTemplate
          project={project}
          orders={projectOrders}
          quote={null}
          client={user ? { name: user.name, phone: user.phone ?? user.loginPhone ?? undefined, email: user.email ?? undefined } : null}
        />
      </div>

      <div className="container mx-auto max-w-7xl space-y-5 px-3 py-8 sm:px-5 lg:px-8 lg:py-10">
        <div className="space-y-4">
          <div className="flex items-center justify-between gap-3">
            <Link
              href="/projects"
              className="inline-flex items-center gap-2 text-sm text-muted-foreground transition-colors hover:text-foreground"
            >
              <ArrowLeft className="size-4 rtl:rotate-180" />
              {copy.back}
            </Link>
            <div className="flex flex-wrap items-center gap-2">
              <Button onClick={handlePrint} variant="outline" size="sm">
                <Printer className="size-4" />
                {copy.printSheet}
              </Button>
              <Button onClick={handleExport} variant="outline" size="sm" disabled={exporting || bomCount === 0}>
                {exporting ? <Loader2 className="size-4 animate-spin" /> : <FileSpreadsheet className="size-4" />}
                {exporting ? t.bomTool.exporting : t.bomTool.exportExcel}
              </Button>
              <Button onClick={handleConvertToTender} variant="electric" size="sm" disabled={bomCount === 0}>
                <Gavel className="size-4" />
                {t.bomTool.convertToTender}
              </Button>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">{project.name}</h1>
            <span className="font-mono text-xs font-semibold tracking-wider text-muted-foreground" dir="ltr">
              {projectRef(project.id)}
            </span>
            <Badge variant={projectStatusVariant[project.status]}>
              {t.projects.status[projectStatusKey[project.status]]}
            </Badge>
          </div>
        </div>

        {/* Lifecycle — history only (projects awarded by Montra before the BOM tool) */}
        {hasAcceptedOffer && (
        <Card>
          <CardContent className="p-5 sm:p-4">
            <p className="mb-5 text-sm font-semibold text-muted-foreground">{copy.progress}</p>
            <ProjectLifecycle project={project} locale={loc} />
          </CardContent>
        </Card>
        )}

        {!hasAcceptedOffer && (project.status === "PENDING_QUOTES" || project.status === "QUOTED") && (
          <div className="flex items-start gap-3 rounded-md border border-border bg-surface p-4 text-sm">
            <Info className="mt-0.5 size-5 shrink-0 text-electric" />
            <div>
              <p className="font-semibold">{t.bomTool.retiredTitle}</p>
              <p className="mt-1 leading-relaxed text-muted-foreground">{t.bomTool.retiredBody}</p>
            </div>
          </div>
        )}

        <div className="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1fr)_20rem]">
          {/* ── Main column ───────────────────────────────────── */}
          <div className="min-w-0 space-y-5">
            {/* Project orders — one card per supply order */}
            {hasAcceptedOffer && projectOrders.length > 0 && (
              <section className="space-y-4">
                <SectionTitle
                  icon={<Package className="size-5" />}
                  title={
                    projectOrders.length > 1
                      ? t.projectDetails.projectOrder.titleMultiple
                      : t.projectDetails.projectOrder.title
                  }
                />
                {projectOrders.map((order) => (
                  <Card key={order.id} className="overflow-hidden">
                    <div className="flex flex-col gap-3 border-b border-border bg-surface/60 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
                      <div>
                        <p className="font-mono text-sm font-semibold" dir="ltr">
                          {order.orderNumber}
                        </p>
                        <p className="mt-0.5 text-xs text-muted-foreground">
                          {t.projectDetails.projectOrder.createdOn} {formatDate(order.createdAt, loc)}
                        </p>
                      </div>
                      <div className="flex items-center gap-4">
                        <Badge variant="info">{orderStatusLabel(order.status, loc)}</Badge>
                        <div className="text-end">
                          <p className="text-[11px] uppercase tracking-wide text-muted-foreground">
                            {t.projectDetails.projectOrder.totalAmount}
                          </p>
                          <p className="text-xl font-bold tabular-nums text-primary">
                            {formatCurrency(order.total, locale, order.currency)}
                          </p>
                        </div>
                      </div>
                    </div>

                    {order.items && order.items.length > 0 && (
                      <div className="overflow-x-auto">
                        <table className="w-full text-sm">
                          <thead className="text-xs uppercase tracking-wide text-muted-foreground">
                            <tr className="border-b border-border">
                              <th className="px-5 py-3 text-start font-medium">
                                {t.projectDetails.projectOrder.item}
                              </th>
                              <th className="px-5 py-3 text-end font-medium">
                                {t.projectDetails.projectOrder.quantity}
                              </th>
                              <th className="px-5 py-3 text-end font-medium">
                                {t.projectDetails.projectOrder.unitPrice}
                              </th>
                              <th className="px-5 py-3 text-end font-medium">
                                {t.projectDetails.projectOrder.total}
                              </th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-border">
                            {order.items.map((item) => {
                              const img = item.item?.images?.[0];
                              return (
                                <tr key={item.id} className="transition-colors hover:bg-accent/40">
                                  <td className="px-5 py-3">
                                    <div className="flex items-center gap-3">
                                      {img ? (
                                        <img
                                          src={img}
                                          alt=""
                                          loading="lazy"
                                          className="size-11 shrink-0 rounded-md border border-border bg-white object-contain p-0.5"
                                        />
                                      ) : (
                                        <span className="flex size-11 shrink-0 items-center justify-center rounded-md border border-border bg-surface text-muted-foreground">
                                          <Package className="size-4" />
                                        </span>
                                      )}
                                      <span className="font-medium">
                                        {(loc === "ar" ? item.item?.nameAr || item.item?.name : item.item?.name) ||
                                          t.projectDetails.projectOrder.item}
                                      </span>
                                    </div>
                                  </td>
                                  <td className="px-5 py-3 text-end tabular-nums">{item.quantity}</td>
                                  <td className="px-5 py-3 text-end tabular-nums">
                                    {formatCurrency(item.unitPrice, locale, order.currency)}
                                  </td>
                                  <td className="px-5 py-3 text-end font-semibold tabular-nums">
                                    {formatCurrency(item.totalPrice, locale, order.currency)}
                                  </td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </Card>
                ))}
                <Button
                  onClick={() => router.push(`/project-orders/${project.id}`)}
                  className="w-full"
                  variant="outline"
                  size="lg"
                >
                  <Eye className="size-5" />
                  {t.projectDetails.projectOrder.viewFullOrderDetails}
                </Button>
              </section>
            )}

            {/* BOM */}
            <section className="space-y-4">
              <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex flex-wrap items-center gap-3">
                  <SectionTitle icon={<Package className="size-5" />} title={t.projectDetails.bom.title} />
                  {hasAcceptedOffer && (
                    <Badge variant="destructive">
                      <XCircle className="size-3.5" />
                      {t.projectDetails.bomLocked.title}
                    </Badge>
                  )}
                </div>
              </div>
              {!hasAcceptedOffer && (
                <p className="text-sm text-muted-foreground">{t.bomTool.editableHint}</p>
              )}

              <BOMTable
                items={project.bomItems || []}
                projectId={id}
                isConfirmed={hasAcceptedOffer}
                onUpdate={loadProject}
                estimates={estimates}
              />

              {!hasAcceptedOffer && bomCount === 0 && (
                <p className="text-sm text-muted-foreground">{t.bomTool.emptyBom}</p>
              )}

              {!hasAcceptedOffer && bomCount > 0 && (
                <div className="space-y-3 rounded-md border border-electric/30 bg-electric/5 p-4">
                  <h3 className="text-lg font-semibold">{t.bomTool.outputsTitle}</h3>
                  <BomOutputs
                    lines={outputLines}
                    estimate={estimate}
                    estimateLoading={estimating}
                    name={project.name}
                    onExportExcel={handleExport}
                    exporting={exporting}
                    onConvertToTender={handleConvertToTender}
                  />
                </div>
              )}

              {hasAcceptedOffer && (
                <div className="rounded-md border border-destructive/30 bg-destructive-soft p-4">
                  <div className="flex items-center gap-3 font-semibold text-destructive">
                    <XCircle className="size-5 shrink-0" />
                    {t.projectDetails.bomLocked.title}
                  </div>
                  <p className="mt-1.5 text-sm leading-relaxed text-destructive/90">
                    {t.projectDetails.bomLocked.message}
                  </p>
                </div>
              )}
            </section>
          </div>

          {/* ── Aside ─────────────────────────────────────────── */}
          <aside className="space-y-4 lg:sticky lg:top-24 lg:self-start">
            <Card className="overflow-hidden">
              <div className="flex items-center gap-2.5 border-b border-border bg-surface/60 px-5 py-3.5">
                <Settings2 className="size-4 text-electric" />
                <h2 className="text-sm font-semibold">{copy.specs}</h2>
              </div>
              {specs.length === 0 ? (
                <p className="p-5 text-sm text-muted-foreground">—</p>
              ) : (
                specs.map((spec, i) => (
                  <div key={spec.id} className="border-b border-border p-5 last:border-b-0">
                    {specs.length > 1 && (
                      <p className="mb-3 text-xs font-semibold uppercase tracking-wide text-electric">
                        {copy.elevator} {(spec.elevatorIndex ?? i) + 1}
                      </p>
                    )}
                    <dl className="space-y-2.5 text-sm">
                      {specRows(spec).map((row) => (
                        <div key={row.label} className="flex items-baseline justify-between gap-4">
                          <dt className="text-muted-foreground">{row.label}</dt>
                          <dd className="text-end font-semibold">{row.value}</dd>
                        </div>
                      ))}
                    </dl>
                    {Array.isArray(spec.features) && spec.features.length > 0 && (
                      <div className="mt-4">
                        <p className="mb-2 text-xs text-muted-foreground">{copy.features}</p>
                        <div className="flex flex-wrap gap-1.5">
                          {spec.features.map((f) => (
                            <Badge key={f} variant="secondary">
                              {f}
                            </Badge>
                          ))}
                        </div>
                      </div>
                    )}
                    {spec.notes && (
                      <p className="mt-4 rounded-md bg-surface p-3 text-xs leading-relaxed text-muted-foreground">
                        <span className="font-semibold text-foreground">{copy.notes}: </span>
                        {spec.notes}
                      </p>
                    )}
                  </div>
                ))
              )}
            </Card>

            <Card className="p-5">
              <p className="font-semibold">{copy.supportTitle}</p>
              <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">{copy.supportBody}</p>
              <Button variant="outline" size="sm" asChild className="mt-4 w-full">
                <Link href="/support">{t.nav.support}</Link>
              </Button>
            </Card>
          </aside>
        </div>
      </div>
    </div>
  );
}

function SectionTitle({ icon, title }: { icon: React.ReactNode; title: string }) {
  return (
    <div className="flex items-center gap-3">
      <span className="flex size-9 items-center justify-center rounded-md bg-electric/10 text-electric">
        {icon}
      </span>
      <h2 className="text-xl font-semibold tracking-tight">{title}</h2>
    </div>
  );
}
