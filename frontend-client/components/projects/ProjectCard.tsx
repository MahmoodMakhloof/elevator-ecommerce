"use client";

import Link from "next/link";
import type { Project } from "@/lib/types";
import { Card, CardContent } from "@/components/ui/card";
import { Badge, type BadgeProps } from "@/components/ui/badge";
import { Building2, Layers, MoveUpRight, ArrowUpRight } from "lucide-react";
import { useI18n } from "@/lib/i18n";

interface ProjectCardProps {
  project: Project;
}

// Status → Badge variant per design contract:
// success = ordered/completed · warning = pending · info = quoted · destructive = cancelled
const statusVariant: Record<Project["status"], BadgeProps["variant"]> = {
  DRAFT: "secondary",
  PENDING_QUOTES: "warning",
  QUOTED: "info",
  ORDERED: "success",
  CANCELLED: "destructive",
};

const statusTranslationMap: Record<
  Project["status"],
  keyof typeof import("@/lib/i18n/translations").translations.ar.projects.status
> = {
  DRAFT: "draft",
  PENDING_QUOTES: "pending",
  QUOTED: "quoted",
  ORDERED: "accepted",
  CANCELLED: "cancelled",
};

export function ProjectCard({ project }: ProjectCardProps) {
  const { t, locale } = useI18n();
  const created = new Date(project.createdAt);

  // Check if Arabic fields exist (for future compatibility)
  const projectData = project as any;

  const projectName =
    locale === "ar" && projectData.nameAr ? projectData.nameAr : project.name;

  const projectDescription =
    locale === "ar" && projectData.descriptionAr
      ? projectData.descriptionAr
      : project.description;

  const statusKey = statusTranslationMap[project.status];
  const statusLabel = t.projects.status[statusKey];

  const formattedDate = created.toLocaleDateString(
    locale === "ar" ? "ar-EG" : "en-US",
    { month: "short", day: "numeric", year: "numeric" }
  );

  const stats = [
    {
      icon: Building2,
      value: project.buildingsCount,
      label: t.projectDetails.buildings,
    },
    {
      icon: Layers,
      value: project.floorsPerBuilding,
      label: t.projectDetails.floorsPerBuilding,
    },
    {
      icon: MoveUpRight,
      value: project.elevatorsCount,
      label: t.projectDetails.elevators,
    },
  ];

  return (
    <Link
      href={`/projects/${project.id}`}
      className="group block rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
    >
      <Card className="hover-lift relative flex h-full flex-col overflow-hidden">
        {/* Accent rail */}
        <span
          aria-hidden
          className="absolute inset-y-0 start-0 w-1 bg-electric/0 transition-colors group-hover:bg-electric"
        />
        <CardContent className="flex h-full flex-col gap-5 p-6">
          {/* Header */}
          <div className="flex items-start justify-between gap-4">
            <div className="min-w-0 flex-1">
              <h3 className="mb-1.5 line-clamp-2 text-lg font-semibold tracking-tight transition-colors group-hover:text-primary">
                {projectName}
              </h3>
              <p className="line-clamp-2 text-sm text-muted-foreground leading-relaxed">
                {projectDescription || t.projectDetails.noDescription}
              </p>
            </div>
            <Badge variant={statusVariant[project.status]} className="shrink-0">
              {statusLabel}
            </Badge>
          </div>

          {/* Stats Grid */}
          <div className="grid grid-cols-3 gap-3 rounded-md border border-border bg-surface/60 p-4">
            {stats.map(({ icon: Icon, value, label }) => (
              <div
                key={label}
                className="flex flex-col items-center gap-1.5 text-center"
              >
                <div className="rounded-lg bg-accent p-2 text-primary transition-colors group-hover:bg-electric/10 group-hover:text-electric">
                  <Icon className="size-4" />
                </div>
                <p className="text-lg font-semibold tracking-tight tabular-nums">
                  {value}
                </p>
                <p className="text-xs text-muted-foreground">{label}</p>
              </div>
            ))}
          </div>

          {/* Footer */}
          <div className="mt-auto flex items-center justify-between text-sm">
            <span className="text-muted-foreground">{formattedDate}</span>
            <span className="flex items-center gap-1.5 font-semibold text-primary transition-colors group-hover:text-electric">
              {t.projects.viewProject}
              <ArrowUpRight className="size-4 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5 rtl:-scale-x-100" />
            </span>
          </div>
        </CardContent>
      </Card>
    </Link>
  );
}
