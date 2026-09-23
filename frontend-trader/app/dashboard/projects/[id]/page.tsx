"use client";

import * as React from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { ArrowLeft, Building2, ClipboardList, History, Package, Receipt } from "lucide-react";

import { RoleGate } from "@/components/RoleGate";
import {
  EmptyState,
  ErrorState,
  InfoList,
  InfoRow,
  LoadingState,
  Money,
  PageHeader,
  ResponsiveTable,
  Section,
  StatusBadge,
  type ResponsiveColumn,
} from "@/components/portal";
import { Button } from "@/components/ui/button";
import { apiClient } from "@/lib/api/client";
import { getErrorStatus } from "@/lib/api/errors";
import { interpolate, useI18n } from "@/lib/i18n";
import {
  buildSupplierLines,
  enumLabel,
  localizedName,
  type SupplierProjectLine,
} from "@/lib/projects";
import type { ProjectSpecification, TraderProject } from "@/lib/types/projects";
import { formatNumber } from "@/lib/utils";

import { OrderTimeline } from "../_components/order-timeline";

export default function TraderProjectDetailPage() {
  return (
    <RoleGate allow={["TRADER"]}>
      <ProjectDetail />
    </RoleGate>
  );
}

function ProjectDetail() {
  const { t, locale } = useI18n();
  const p = t.projects;
  const params = useParams<{ id: string }>();
  const id = params?.id;

  const [project, setProject] = React.useState<TraderProject | null>(null);
  const [error, setError] = React.useState<unknown>(null);
  const [loading, setLoading] = React.useState(true);

  const load = React.useCallback(async () => {
    if (!id) return;
    setLoading(true);
    setError(null);
    try {
      setProject(await apiClient.getMyProject(id));
    } catch (err) {
      setError(err);
    } finally {
      setLoading(false);
    }
  }, [id]);

  React.useEffect(() => {
    void load();
  }, [load]);

  if (loading && !project) return <LoadingState variant="detail" />;

  if (error || !project) {
    const notFound = getErrorStatus(error) === 404 || getErrorStatus(error) === 403;
    return (
      <div>
        <PageHeader title={p.title} backHref="/dashboard/projects" backLabel={p.backToProjects} />
        <ErrorState
          error={error}
          description={notFound ? p.notFound : p.loadProjectError}
          onRetry={notFound ? undefined : load}
        />
      </div>
    );
  }

  const order = project.order;
  const lines = buildSupplierLines(project.bomItems, order?.items);
  const specs = [...(project.specifications ?? [])].sort((a, b) => a.elevatorIndex - b.elevatorIndex);
  const num = (n: number | null | undefined) =>
    n === null || n === undefined ? null : formatNumber(n, locale);

  const lineColumns: ResponsiveColumn<SupplierProjectLine>[] = [
    {
      key: "item",
      header: p.item,
      cell: (line) => (
        <span className="flex min-w-0 flex-col">
          <span className="truncate">
            {localizedName(line.item, locale) || line.productRole || t.common.notAvailable}
          </span>
          {line.category ? (
            <span className="text-xs font-normal text-muted-foreground">
              {enumLabel(p.categories, line.category)}
            </span>
          ) : null}
        </span>
      ),
      mobile: "title",
    },
    {
      key: "quantity",
      header: p.quantity,
      cell: (line) => (
        <span className="numeric whitespace-nowrap">
          {formatNumber(line.quantity, locale)}
          {line.unit ? ` ${enumLabel(p.units, line.unit)}` : ""}
        </span>
      ),
    },
    {
      key: "unitPrice",
      header: p.unitPrice,
      cell: (line) => (line.unitPrice === null ? t.common.notAvailable : <Money amount={line.unitPrice} />),
      className: "text-end",
    },
    {
      key: "subtotal",
      header: p.subtotal,
      cell: (line) => (line.subtotal === null ? t.common.notAvailable : <Money amount={line.subtotal} />),
      className: "text-end",
    },
  ];

  return (
    <div className="mx-auto w-full max-w-7xl">
      <PageHeader
        title={project.name}
        description={project.description || undefined}
        backHref="/dashboard/projects"
        backLabel={p.backToProjects}
        meta={<StatusBadge kind="project" status={project.status} />}
      />

      <div className="grid gap-4 lg:grid-cols-3">
        <div className="flex min-w-0 flex-col gap-4 lg:col-span-2">
          <Section
            title={p.yourItemsTitle}
            description={p.yourItemsDescription}
            icon={<Package />}
          >
            <ResponsiveTable
              data={lines}
              columns={lineColumns}
              getRowKey={(line) => line.key}
              empty={<EmptyState icon={<Package />} title={p.noItems} compact />}
            />
          </Section>

          <Section title={p.specsTitle} icon={<Building2 />}>
            <InfoList>
              <InfoRow label={p.buildingsCount} value={num(project.buildingsCount)} />
              <InfoRow label={p.floorsPerBuilding} value={num(project.floorsPerBuilding)} />
              <InfoRow label={p.elevatorsCount} value={num(project.elevatorsCount)} />
            </InfoList>
            {specs.length > 0 ? (
              <div className="mt-4 grid gap-3 md:grid-cols-2">
                {specs.map((spec) => (
                  <SpecCard key={spec.id} spec={spec} />
                ))}
              </div>
            ) : null}
          </Section>
        </div>

        <div className="flex min-w-0 flex-col gap-4">
          <Section title={p.yourOrderTitle} icon={<Receipt />}>
            {order ? (
              <div className="flex flex-col gap-4">
                <InfoList>
                  <InfoRow
                    label={p.columns.orderNumber}
                    value={order.orderNumber}
                    ltr
                    copyable
                  />
                  <InfoRow
                    label={t.common.status}
                    value={<StatusBadge kind="projectOrder" status={order.status} />}
                  />
                  <InfoRow label={p.yourTotal} value={<Money amount={order.total} />} />
                  <InfoRow label={p.itemsCount} value={formatNumber(order.itemsCount, locale)} />
                </InfoList>
                <Button asChild variant="electric" className="w-full">
                  <Link href={`/dashboard/project-orders/${order.id}`}>
                    <ClipboardList aria-hidden="true" />
                    {p.openOrder}
                    <ArrowLeft className="ltr:rotate-180" aria-hidden="true" />
                  </Link>
                </Button>
              </div>
            ) : (
              <p className="text-sm text-muted-foreground">{p.noOrder}</p>
            )}
          </Section>

          {order ? (
            <Section title={p.timelineTitle} icon={<History />}>
              <OrderTimeline order={order} />
            </Section>
          ) : null}
        </div>
      </div>
    </div>
  );
}

function SpecCard({ spec }: { spec: ProjectSpecification }) {
  const { t, locale } = useI18n();
  const p = t.projects;
  const withOrigin = (label: string, origin?: string | null) =>
    origin ? (
      <span className="flex flex-col items-start sm:items-end">
        <span>{label}</span>
        <span className="text-xs font-normal text-muted-foreground">
          {interpolate(p.origin, { origin: enumLabel(p.origins, origin) })}
        </span>
      </span>
    ) : (
      label
    );

  return (
    <div className="rounded-md border border-border bg-surface p-4">
      <h3 className="text-sm font-semibold text-foreground">
        {interpolate(p.elevatorN, { n: formatNumber(spec.elevatorIndex + 1, locale) })}
      </h3>
      <InfoList className="mt-1">
        {spec.capacityKg != null ? (
          <InfoRow
            label={p.capacity}
            value={interpolate(p.capacityValue, { value: formatNumber(spec.capacityKg, locale) })}
          />
        ) : null}
        {spec.speedMps != null ? (
          <InfoRow
            label={p.speed}
            value={interpolate(p.speedValue, {
              value: formatNumber(spec.speedMps, locale, { maximumFractionDigits: 2 }),
            })}
          />
        ) : null}
        {spec.stops != null ? <InfoRow label={p.stops} value={formatNumber(spec.stops, locale)} /> : null}
        {spec.doorType ? (
          <InfoRow
            label={p.doorType}
            value={withOrigin(enumLabel(p.doorTypes, spec.doorType), spec.doorOriginPreference)}
          />
        ) : null}
        {spec.machineType ? (
          <InfoRow
            label={p.machineType}
            value={withOrigin(enumLabel(p.machineTypes, spec.machineType), spec.machineOriginPreference)}
          />
        ) : null}
        {spec.controlType ? (
          <InfoRow label={p.controlType} value={enumLabel(p.controlTypes, spec.controlType)} />
        ) : null}
        {spec.cabinType ? (
          <InfoRow label={p.cabinType} value={enumLabel(p.cabinTypes, spec.cabinType)} />
        ) : null}
        {spec.notes ? <InfoRow label={p.specNotes} value={spec.notes} stacked /> : null}
      </InfoList>
    </div>
  );
}
