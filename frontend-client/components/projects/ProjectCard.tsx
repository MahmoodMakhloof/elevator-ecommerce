"use client";

import Link from "next/link";
import type { Project } from "@/lib/types";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import {
  Building2,
  Layers,
  ArrowUpDown,
  ArrowUpRight,
  ListChecks,
  CalendarDays,
} from "lucide-react";
import { useI18n } from "@/lib/i18n";
import { ProjectLifecycle } from "@/components/projects/ProjectLifecycle";
import {
  formatDate,
  projectCopy,
  projectRef,
  projectStatusKey,
  projectStatusVariant,
} from "@/lib/projects/project-meta";

interface ProjectCardProps {
  project: Project & { _count?: { bomItems?: number } };
}

export function ProjectCard({ project }: ProjectCardProps) {
  const { t, locale } = useI18n();
  const copy = projectCopy(locale);
  const bomCount = project._count?.bomItems;

  const stats = [
    { icon: Building2, value: project.buildingsCount, label: t.projectDetails.buildings },
    { icon: Layers, value: project.floorsPerBuilding, label: t.projectDetails.floorsPerBuilding },
    { icon: ArrowUpDown, value: project.elevatorsCount, label: t.projectDetails.elevators },
  ];

  return (
    <Link
      href={`/projects/${project.id}`}
      className="group block h-full rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
    >
      <Card className="hover-lift relative flex h-full flex-col overflow-hidden transition-colors group-hover:border-electric/40">
        {/* Header band — reference + status */}
        <div className="flex items-center justify-between gap-3 border-b border-border bg-surface/70 px-5 py-3">
          <span className="font-mono text-xs font-semibold tracking-wider text-muted-foreground" dir="ltr">
            {projectRef(project.id)}
          </span>
          <Badge variant={projectStatusVariant[project.status]} className="shrink-0">
            {t.projects.status[projectStatusKey[project.status]]}
          </Badge>
        </div>

        <div className="flex flex-1 flex-col gap-5 p-5">
          {/* Title */}
          <div className="min-w-0">
            <h3 className="line-clamp-1 text-lg font-bold tracking-tight transition-colors group-hover:text-electric">
              {project.name}
            </h3>
            <p className="mt-1 line-clamp-2 min-h-10 text-sm leading-relaxed text-muted-foreground">
              {project.description || t.projectDetails.noDescription}
            </p>
          </div>

          {/* Building metrics */}
          <dl className="grid grid-cols-3 divide-x divide-border rounded-md border border-border rtl:divide-x-reverse">
            {stats.map(({ icon: Icon, value, label }) => (
              <div key={label} className="flex flex-col items-center gap-1 px-2 py-3 text-center">
                <Icon className="size-4 text-electric" />
                <dd className="text-lg font-bold leading-none tabular-nums">{value}</dd>
                <dt className="line-clamp-1 text-[11px] text-muted-foreground">{label}</dt>
              </div>
            ))}
          </dl>

          {/* Lifecycle */}
          <ProjectLifecycle project={project} locale={locale} variant="compact" />

          {/* Footer */}
          <div className="mt-auto flex items-center justify-between gap-3 border-t border-border pt-4 text-xs text-muted-foreground">
            <div className="flex items-center gap-4">
              <span className="inline-flex items-center gap-1.5">
                <CalendarDays className="size-3.5" />
                {formatDate(project.createdAt, locale)}
              </span>
              {typeof bomCount === "number" && (
                <span className="inline-flex items-center gap-1.5">
                  <ListChecks className="size-3.5" />
                  <span className="tabular-nums">{bomCount}</span> {copy.bomLines}
                </span>
              )}
            </div>
            <span className="inline-flex items-center gap-1 text-sm font-semibold text-primary transition-colors group-hover:text-electric">
              {t.projects.viewProject}
              <ArrowUpRight className="size-4 transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5 rtl:-scale-x-100" />
            </span>
          </div>
        </div>
      </Card>
    </Link>
  );
}
