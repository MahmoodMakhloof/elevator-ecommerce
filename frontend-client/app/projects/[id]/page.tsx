"use client";

import { printElement } from "@/lib/print";

import { useCallback, useEffect, useState } from "react";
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
import { QuoteCard, type MontraQuote } from "@/components/projects/QuoteCard";
import { Skeleton } from "@/components/ui/skeleton";
import { Button } from "@/components/ui/button";
import { ErrorState } from "@/components/ui/error-state";
import { useToast } from "@/hooks/use-toast";
import Link from "next/link";
import {
  CheckCircle2,
  XCircle,
  AlertCircle,
  Package,
  Eye,
  Building2,
  Printer,
  ArrowUpDown,
  Layers,
  ArrowLeft,
  CalendarDays,
  Settings2,
  Hash,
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
  const [quote, setQuote] = useState<MontraQuote | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [confirming, setConfirming] = useState(false);

  const projectOrders = project?.projectOrders ?? [];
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

  // A project with no active Montra quote returns {} — treat it as
  // "preparing". A failed fetch here must not blank the rest of the page,
  // so it only toasts and leaves the card in its last known state.
  const loadQuote = useCallback(async () => {
    if (!id) return;
    try {
      const res = await apiClient.getProjectQuote(id);
      setQuote(res && "id" in res ? (res as MontraQuote) : null);
    } catch (err: any) {
      toast({
        title: t.common.error,
        description:
          err.response?.data?.message || t.projectDetails.errors.loadFailed,
        variant: "destructive",
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  useEffect(() => {
    loadProject();
    loadQuote();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  const handleAcceptQuote = async () => {
    if (!id) return;
    try {
      await apiClient.acceptProjectQuote(id);
      await Promise.all([loadProject(), loadQuote()]);
    } catch (err: any) {
      toast({
        title: t.common.error,
        description:
          err.response?.data?.message || t.projectDetails.quote.acceptFailed,
        variant: "destructive",
      });
    }
  };

  const handleRejectQuote = async (reason: string) => {
    if (!id) return;
    try {
      // The reject endpoint returns the now-REJECTED quote row, which is not
      // an active (PUBLISHED/ACCEPTED) quote the card knows how to render —
      // re-fetch the active quote instead, which correctly comes back empty.
      await apiClient.rejectProjectQuote(id, reason);
      await Promise.all([loadProject(), loadQuote()]);
      toast({
        title: t.common.success,
        description: t.projectDetails.quote.rejectSent,
      });
    } catch (err: any) {
      toast({
        title: t.common.error,
        description:
          err.response?.data?.message || t.projectDetails.quote.rejectFailed,
        variant: "destructive",
      });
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
      // Unconfirming reverts the project to DRAFT and supersedes any
      // published quote server-side (revertToDraft) — refresh both so the
      // quote card correctly disappears/resets without a page reload.
      await Promise.all([loadProject(), loadQuote()]);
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
      <div className="container mx-auto max-w-7xl px-4 py-12 lg:py-16">
        <div className="space-y-10">
          <div className="flex justify-end">
            <Skeleton className="h-10 w-28 rounded-md" />
          </div>
          <Card className="overflow-hidden">
            <CardContent className="space-y-6 p-6 sm:p-8">
              <div className="flex flex-col gap-8 lg:flex-row lg:justify-between">
                <div className="flex-1 space-y-4">
                  <Skeleton className="h-8 w-2/3 rounded-lg" />
                  <Skeleton className="h-4 w-full rounded" />
                  <Skeleton className="h-4 w-4/5 rounded" />
                  <div className="flex flex-wrap gap-6 pt-2">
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
      <div className="container mx-auto max-w-3xl px-4 py-16">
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

  const headerStats = [
    { icon: Building2, value: project.buildingsCount, label: t.projectDetails.buildings },
    { icon: Layers, value: project.floorsPerBuilding, label: t.projectDetails.floorsPerBuilding },
    { icon: ArrowUpDown, value: project.elevatorsCount, label: t.projectDetails.elevators },
    { icon: Package, value: bomCount, label: copy.bomLines },
  ];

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
          quote={quote}
          client={user ? { name: user.name, phone: user.phone, email: user.email } : null}
        />
      </div>

      {/* ── Hero ─────────────────────────────────────────────── */}
      <section className="relative overflow-hidden border-b border-border bg-ink text-ink-foreground">
        <div className="blueprint-grid pointer-events-none absolute inset-0 opacity-50" />
        <div className="container relative mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8 lg:py-10">
          <div className="mb-6 flex items-center justify-between gap-3">
            <Link
              href="/projects"
              className="inline-flex items-center gap-2 text-sm text-ink-foreground/70 transition-colors hover:text-ink-foreground"
            >
              <ArrowLeft className="size-4 rtl:rotate-180" />
              {copy.back}
            </Link>
            <Button
              onClick={handlePrint}
              variant="outline"
              size="sm"
              className="border-ink-foreground/25 bg-transparent text-ink-foreground hover:bg-ink-foreground/10 hover:text-ink-foreground"
            >
              <Printer className="size-4" />
              {copy.printSheet}
            </Button>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <span
              className="inline-flex items-center gap-1.5 rounded-md border border-ink-foreground/15 bg-ink-foreground/5 px-2.5 py-1 font-mono text-xs font-semibold tracking-wider text-electric"
              dir="ltr"
            >
              <Hash className="size-3.5" />
              {projectRef(project.id)}
            </span>
            <Badge variant={projectStatusVariant[project.status]}>
              {t.projects.status[projectStatusKey[project.status]]}
            </Badge>
          </div>
          <h1 className="mt-3 text-3xl font-bold tracking-tight sm:text-4xl">{project.name}</h1>
          <p className="mt-2 max-w-3xl leading-relaxed text-ink-foreground/70">
            {project.description || t.projectDetails.noDescription}
          </p>
          <div className="mt-3 flex flex-wrap gap-x-6 gap-y-1 text-xs text-ink-foreground/60">
            <span className="inline-flex items-center gap-1.5">
              <CalendarDays className="size-3.5" />
              {copy.created}: {formatDate(project.createdAt, loc)}
            </span>
            <span className="inline-flex items-center gap-1.5">
              <CalendarDays className="size-3.5" />
              {copy.lastUpdate}: {formatDate(project.updatedAt, loc)}
            </span>
          </div>

          <dl className="mt-7 grid grid-cols-2 gap-3 lg:grid-cols-4">
            {headerStats.map(({ icon: Icon, value, label }) => (
              <div
                key={label}
                className="flex items-center gap-3 rounded-md border border-ink-foreground/10 bg-ink-foreground/5 px-4 py-3"
              >
                <span className="flex size-10 shrink-0 items-center justify-center rounded-md bg-electric/15 text-electric">
                  <Icon className="size-5" />
                </span>
                <div className="min-w-0">
                  <dd className="text-2xl font-bold leading-none tabular-nums">{value}</dd>
                  <dt className="mt-1 truncate text-xs text-ink-foreground/65">{label}</dt>
                </div>
              </div>
            ))}
          </dl>
        </div>
      </section>

      <div className="container mx-auto max-w-7xl space-y-8 px-4 py-8 sm:px-6 lg:px-8 lg:py-10">
        {/* Lifecycle */}
        <Card>
          <CardContent className="p-5 sm:p-6">
            <p className="mb-5 text-sm font-semibold text-muted-foreground">{copy.progress}</p>
            <ProjectLifecycle project={project} locale={loc} />
          </CardContent>
        </Card>

        <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_20rem]">
          {/* ── Main column ───────────────────────────────────── */}
          <div className="min-w-0 space-y-8">
            {/* Montra quotation — the customer's single view of pricing. Which
                supplier sits behind it is Montra's decision and is never shown.
                The card itself carries the right heading for each state
                (preparing / offered / accepted), so no outer title here.
                Gated on bomConfirmedAt: while the project is still DRAFT nothing
                is being prepared yet — the BOM section below already carries the
                "confirm your BOM" prompt, so there is nothing to show here until
                then. */}
            {!!project.bomConfirmedAt && (
              <section>
                <QuoteCard
                  quote={quote}
                  t={t.projectDetails.quote}
                  formatPrice={formatCurrency}
                  onAccept={handleAcceptQuote}
                  onReject={handleRejectQuote}
                  orderHref={`/project-orders/${project.id}`}
                />
              </section>
            )}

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
                      variant="electric"
                      onClick={handleConfirmBom}
                      disabled={confirming || !project.bomItems || project.bomItems.length === 0}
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
                  <div className="flex items-start gap-3 rounded-md border border-warning/30 bg-warning-soft p-4 text-sm text-warning">
                    <AlertCircle className="mt-0.5 size-5 shrink-0" />
                    <span className="leading-relaxed">{t.projectDetails.bom.confirmWarning}</span>
                  </div>
                )}

              {project.bomConfirmedAt && !hasAcceptedOffer && (
                <div className="rounded-md border border-success/30 bg-success-soft p-4">
                  <div className="flex items-center gap-3 font-semibold text-success">
                    <CheckCircle2 className="size-5 shrink-0" />
                    {t.projectDetails.bom.confirmed}
                  </div>
                  <p className="mt-1.5 text-sm leading-relaxed text-success/90">
                    {t.projectDetails.bom.confirmedMessage.replace("{count}", bomCount.toString())}
                  </p>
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
          <aside className="space-y-6 lg:sticky lg:top-24 lg:self-start">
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
