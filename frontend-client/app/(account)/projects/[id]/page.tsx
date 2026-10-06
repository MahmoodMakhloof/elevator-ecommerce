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
import { Badge } from "@/components/ui/badge";
import { BOMTable } from "@/components/projects/BOMTable";
import { QuoteCard, type MontraQuote } from "@/components/projects/QuoteCard";
import { Skeleton } from "@/components/ui/skeleton";
import { Button } from "@/components/ui/button";
import { ErrorState } from "@/components/ui/error-state";
import { PageHeader } from "@/components/ui/page-header";
import { StatusBadge } from "@/components/ui/status-badge";
import { PageContainer } from "@/components/layout/PageContainer";
import { useToast } from "@/hooks/use-toast";
import Link from "next/link";
import {
  CheckCircle2,
  XCircle,
  AlertCircle,
  Package,
  Printer,
  ArrowRight,
} from "lucide-react";
import { useLanguage } from "@/components/providers/LanguageProvider";
import { PrintProjectTemplate } from "@/components/projects/PrintProjectTemplate";
import { formatCurrency } from "@/lib/utils";
import { useAuthStore } from "@/lib/store/auth.store";
import { ProjectLifecycle } from "@/components/projects/ProjectLifecycle";
import {
  ProjectOrdersSection,
  type ProjectOrder,
} from "@/components/projects/detail/ProjectOrdersSection";
import { ProjectSpecsAside } from "@/components/projects/detail/ProjectSpecsAside";
import { DetailSectionTitle } from "@/components/projects/detail/DetailSectionTitle";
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
  projectCopy,
  projectRef,
  projectStatusLabel,
} from "@/lib/projects/project-meta";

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
      <PageContainer>
        <div className="space-y-6 md:space-y-8">
          <div className="space-y-3 border-b border-border pb-5">
            <Skeleton className="h-6 w-28" />
            <Skeleton className="h-8 w-2/3 max-w-md" />
            <Skeleton className="h-5 w-48" />
          </div>
          <Skeleton className="h-24 rounded-md" />
          <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_20rem] lg:gap-8">
            <div className="space-y-6">
              <Skeleton className="h-40 rounded-md" />
              <Skeleton className="h-64 rounded-md" />
            </div>
            <Skeleton className="h-72 rounded-md" />
          </div>
        </div>
      </PageContainer>
    );
  }

  if (error || !project) {
    return (
      <PageContainer>
        <ErrorState
          description={t.projectDetails.errors.loadFailed}
          onRetry={loadProject}
        />
        <div className="mt-6 flex justify-center">
          <Button variant="outline" size="lg" onClick={() => router.push("/projects")}>
            {t.projects.myProjects}
          </Button>
        </div>
      </PageContainer>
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
    <PageContainer>
      {/* Hidden print template — copied into the print window by printElement */}
      <div id="print-content" className="hidden">
        <PrintProjectTemplate
          project={project}
          orders={projectOrders}
          quote={quote}
          client={user ? { name: user.name, phone: user.phone, email: user.email } : null}
        />
      </div>

      <PageHeader
        size="detail"
        breadcrumb={
          <div className="space-y-2">
            <Link
              href="/projects"
              className="-ms-1 inline-flex min-h-11 items-center gap-1.5 rounded px-1 text-small text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <ArrowRight className="size-4 ltr:rotate-180" />
              {copy.back}
            </Link>
            <div className="flex flex-wrap items-center gap-3">
              <span className="font-mono text-caption font-semibold tracking-wider text-muted-foreground" dir="ltr">
                {projectRef(project.id)}
              </span>
              <StatusBadge
                status={project.status}
                label={projectStatusLabel(project.status, t.projects.status, loc)}
              />
            </div>
          </div>
        }
        title={project.name}
        actions={
          <Button onClick={handlePrint} variant="outline" size="lg" className="flex-1 sm:flex-none">
            <Printer className="size-4" />
            {copy.printSheet}
          </Button>
        }
      />

      <div className="space-y-6 md:space-y-8">
        {/* Lifecycle */}
        <Card>
          <CardContent className="p-4 md:p-6">
            <h2 className="mb-5 text-small font-semibold text-muted-foreground">{copy.progress}</h2>
            <ProjectLifecycle project={project} locale={loc} />
          </CardContent>
        </Card>

        <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_20rem] lg:gap-8">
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
              <ProjectOrdersSection
                orders={projectOrders}
                onViewFullOrder={() => router.push(`/project-orders/${project.id}`)}
              />
            )}

            {/* BOM */}
            <section className="space-y-4">
              <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex flex-wrap items-center gap-3">
                  <DetailSectionTitle icon={<Package className="size-5" />} title={t.projectDetails.bom.title} />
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
                    <Button onClick={handleUnconfirmBom} disabled={confirming} variant="outline" size="lg" className="w-full sm:w-auto">
                      <XCircle className="size-4" />
                      {t.projectDetails.bom.unconfirmButton}
                    </Button>
                  ) : !hasAcceptedOffer ? (
                    <Button
                      variant="electric"
                      size="lg"
                      className="w-full sm:w-auto"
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
                  <div className="flex items-start gap-3 rounded-md border border-warning/30 bg-warning-soft p-4 text-small text-warning">
                    <AlertCircle className="mt-0.5 size-5 shrink-0" />
                    {/* Montra-centred override of t.projectDetails.bom.confirmWarning,
                        which talks about suppliers/traders being "included". */}
                    <span className="leading-relaxed">
                      {loc === "ar"
                        ? "أكّد قائمة المواد علشان فريق مونترا يبدأ يجهّزلك عرض سعر واحد شامل لمشروعك."
                        : "Confirm your bill of materials so the Montra team can start preparing one all-inclusive quotation for your project."}
                    </span>
                  </div>
                )}

              {project.bomConfirmedAt && !hasAcceptedOffer && (
                <div className="rounded-md border border-success/30 bg-success-soft p-4">
                  <div className="flex items-center gap-3 font-semibold text-success">
                    <CheckCircle2 className="size-5 shrink-0" />
                    {t.projectDetails.bom.confirmed}
                  </div>
                  <p className="mt-1.5 text-small leading-relaxed text-success/90">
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
                  {/* Montra-centred override of t.projectDetails.bomLocked.message
                      ("an offer was accepted … generate new offers"). */}
                  <p className="mt-1.5 text-small leading-relaxed text-destructive/90">
                    {loc === "ar"
                      ? "قائمة المواد اتقفلت بعد ما قبلت عرض سعر مونترا، فمينفعش تتعدّل دلوقتي. لو محتاج أي تغيير، كلّم فريق مونترا."
                      : "Your bill of materials is locked because you accepted Montra's quotation. If you need any change, contact the Montra team."}
                  </p>
                </div>
              )}
            </section>
          </div>

          {/* ── Aside ─────────────────────────────────────────── */}
          <ProjectSpecsAside specs={specs} specRows={specRows} />
        </div>
      </div>
    </PageContainer>
  );
}
