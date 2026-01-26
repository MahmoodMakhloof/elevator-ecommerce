"use client";

import Link from "next/link";
import type { Project } from "@/lib/types";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Building2, Layers, ArrowUpRight } from "lucide-react";
import { useI18n } from "@/lib/i18n";

interface ProjectCardProps {
  project: Project;
}

const statusColors: Record<Project["status"], string> = {
  DRAFT: "bg-gray-500/10 text-gray-700 dark:text-gray-300 border-gray-500/30",
  PENDING_QUOTES: "bg-amber-500/10 text-amber-700 dark:text-amber-400 border-amber-500/30",
  QUOTED: "bg-blue-500/10 text-blue-700 dark:text-blue-400 border-blue-500/30",
  ORDERED: "bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border-emerald-500/30",
  CANCELLED: "bg-red-500/10 text-red-700 dark:text-red-400 border-red-500/30"
};

const statusTranslationMap: Record<Project["status"], keyof typeof import("@/lib/i18n/translations").translations.ar.projects.status> = {
  DRAFT: "draft",
  PENDING_QUOTES: "pending",
  QUOTED: "quoted",
  ORDERED: "accepted",
  CANCELLED: "cancelled"
};

export function ProjectCard({ project }: ProjectCardProps) {
  const { t, locale } = useI18n();
  const created = new Date(project.createdAt);

  // Check if Arabic fields exist (for future compatibility)
  const projectData = project as any;
  
  // Use Arabic name if available and locale is Arabic
  const projectName = locale === 'ar' && projectData.nameAr 
    ? projectData.nameAr 
    : project.name;

  // Use Arabic description if available and locale is Arabic
  const projectDescription = locale === 'ar' && projectData.descriptionAr
    ? projectData.descriptionAr
    : project.description;

  // Get localized status
  const statusKey = statusTranslationMap[project.status];
  const statusLabel = t.projects.status[statusKey];

  // Format date based on locale
  const formattedDate = created.toLocaleDateString(locale === 'ar' ? 'ar-EG' : 'en-US', { 
    month: 'short', 
    day: 'numeric', 
    year: 'numeric' 
  });

  return (
    <Link href={`/projects/${project.id}`} className="group">
      <Card className="h-full border-2 transition-all duration-300 hover:border-primary/50 hover:shadow-xl hover:shadow-primary/10 hover:-translate-y-1">
        <CardContent className="flex h-full flex-col gap-5 p-6">
          {/* Header */}
          <div className="flex items-start justify-between gap-4">
            <div className="flex-1 min-w-0">
              <h3 className="text-lg font-bold text-foreground group-hover:text-primary transition-colors line-clamp-2 mb-2">
                {projectName}
              </h3>
              <p className="text-sm text-muted-foreground line-clamp-2 leading-relaxed">
                {projectDescription || t.projectDetails.noDescription}
              </p>
            </div>
            <Badge
              className={`shrink-0 border-2 text-xs font-semibold uppercase tracking-wide px-2.5 py-1 ${statusColors[project.status]}`}
            >
              {statusLabel}
            </Badge>
          </div>

          {/* Stats Grid */}
          <div className="grid grid-cols-3 gap-3 py-4 border-y border-border/50">
            <div className="flex flex-col items-center text-center space-y-1.5">
              <div className="rounded-lg bg-primary/10 p-2">
                <Building2 className="h-4 w-4 text-primary" />
              </div>
              <div>
                <p className="text-lg font-bold text-foreground">
                  {project.buildingsCount}
                </p>
                <p className="text-xs text-muted-foreground">{t.projectDetails.buildings}</p>
              </div>
            </div>
            <div className="flex flex-col items-center text-center space-y-1.5">
              <div className="rounded-lg bg-primary/10 p-2">
                <Layers className="h-4 w-4 text-primary" />
              </div>
              <div>
                <p className="text-lg font-bold text-foreground">
                  {project.floorsPerBuilding}
                </p>
                <p className="text-xs text-muted-foreground">{t.projectDetails.floorsPerBuilding}</p>
              </div>
            </div>
            <div className="flex flex-col items-center text-center space-y-1.5">
              <div className="rounded-lg bg-primary/10 p-2">
                <svg className="h-4 w-4 text-primary" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M7 16V4m0 0L3 8m4-4l4 4m6 0v12m0 0l4-4m-4 4l-4-4" />
                </svg>
              </div>
              <div>
                <p className="text-lg font-bold text-foreground">
                  {project.elevatorsCount}
                </p>
                <p className="text-xs text-muted-foreground">{t.projectDetails.elevators}</p>
              </div>
            </div>
          </div>

          {/* Footer */}
          <div className="mt-auto flex items-center justify-between text-sm">
            <span className="text-muted-foreground">
              {formattedDate}
            </span>
            <span className="flex items-center gap-1.5 text-primary font-semibold group-hover:gap-2 transition-all">
              {t.projects.viewProject}
              <ArrowUpRight className="h-4 w-4" />
            </span>
          </div>
        </CardContent>
      </Card>
    </Link>
  );
}


