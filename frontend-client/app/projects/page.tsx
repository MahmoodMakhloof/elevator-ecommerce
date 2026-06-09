"use client";

import { useEffect, useState } from "react";
import { apiClient } from "@/lib/api/client";
import { useI18n } from "@/lib/i18n";
import type { Project } from "@/lib/types";
import { ProjectCard } from "@/components/projects/ProjectCard";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import Link from "next/link";
import {
  FileText,
  Plus,
  Clock,
  CheckCircle2,
  AlertCircle,
  ArrowRight,
  LifeBuoy,
} from "lucide-react";

export default function ProjectsPage() {
  const { t, locale } = useI18n();
  const [projects, setProjects] = useState<Project[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);

  const load = async () => {
    setLoading(true);
    setError(false);
    try {
      const data = await apiClient.getProjects();
      setProjects(data || []);
    } catch {
      setError(true);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const stats = {
    total: projects.length,
    active: projects.filter(
      (p) => p.status === "PENDING_QUOTES" || p.status === "QUOTED"
    ).length,
    completed: projects.filter((p) => p.status === "ORDERED").length,
  };

  const statCards = [
    {
      icon: FileText,
      value: stats.total,
      label: t.projects.title,
      tone: "text-primary bg-accent",
    },
    {
      icon: Clock,
      value: stats.active,
      label: t.projects.status.inProgress,
      tone: "text-warning bg-warning-soft",
    },
    {
      icon: CheckCircle2,
      value: stats.completed,
      label: t.projects.status.completed,
      tone: "text-success bg-success-soft",
    },
  ];

  return (
    <div className="min-h-screen bg-background">
      <div className="container mx-auto px-4 sm:px-6 lg:px-8 py-12 lg:py-16 max-w-7xl">
        <div className="space-y-10">
          {/* Header */}
          <header className="space-y-8">
            <div className="flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
              <div className="max-w-2xl space-y-3">
                <Badge variant="outline" className="mb-1">
                  <FileText className="size-3.5" />
                  {t.projects.title}
                </Badge>
                <h1 className="text-3xl sm:text-4xl font-semibold tracking-tight">
                  {t.projects.myProjects}
                </h1>
                <p className="text-muted-foreground leading-relaxed">
                  {t.projects.noProjectsDescription}
                </p>
              </div>
              <Button size="lg" asChild className="shrink-0">
                <Link href="/projects/new">
                  <Plus className="size-5" />
                  {t.projects.createNew}
                </Link>
              </Button>
            </div>

            {/* Stats Cards */}
            {!loading && !error && projects.length > 0 && (
              <div className="grid gap-4 sm:grid-cols-3">
                {statCards.map(({ icon: Icon, value, label, tone }) => (
                  <Card key={label} className="hover-lift">
                    <CardContent className="flex items-center gap-4 p-5">
                      <div className={`rounded-lg p-3 ${tone}`}>
                        <Icon className="size-5" />
                      </div>
                      <div>
                        <p className="text-2xl font-semibold tracking-tight">
                          {value}
                        </p>
                        <p className="text-sm text-muted-foreground">{label}</p>
                      </div>
                    </CardContent>
                  </Card>
                ))}
              </div>
            )}
          </header>

          {/* Projects Grid */}
          {loading ? (
            <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
              {Array.from({ length: 6 }).map((_, idx) => (
                <Skeleton key={idx} className="h-72 rounded-xl" />
              ))}
            </div>
          ) : error ? (
            <div className="rounded-xl border border-border bg-destructive-soft p-8 text-center">
              <AlertCircle className="mx-auto size-8 text-destructive" />
              <h3 className="mt-4 text-lg font-semibold">{t.common.error}</h3>
              <p className="mx-auto mt-1 max-w-sm text-sm text-muted-foreground">
                {t.projectDetails.errors.loadFailed}
              </p>
              <Button variant="outline" className="mt-5" onClick={load}>
                {locale === "ar" ? "إعادة المحاولة" : "Try again"}
              </Button>
            </div>
          ) : projects.length === 0 ? (
            <Card className="border-dashed">
              <CardContent className="flex flex-col items-center justify-center px-6 py-20 text-center">
                <div className="mb-6 rounded-full bg-accent p-6">
                  <FileText className="size-10 text-primary" />
                </div>
                <h3 className="text-xl font-semibold tracking-tight">
                  {t.projects.noProjects}
                </h3>
                <p className="mt-2 mb-8 max-w-md text-muted-foreground leading-relaxed">
                  {t.projects.noProjectsDescription}
                </p>
                <div className="flex flex-col gap-3 sm:flex-row">
                  <Button size="lg" asChild>
                    <Link href="/projects/new">
                      <Plus className="size-5" />
                      {t.projects.createFirstProject}
                    </Link>
                  </Button>
                  <Button size="lg" variant="outline" asChild>
                    <Link href="/how-it-works">{t.nav.howItWorks}</Link>
                  </Button>
                </div>
              </CardContent>
            </Card>
          ) : (
            <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
              {projects.map((project) => (
                <ProjectCard key={project.id} project={project} />
              ))}
            </div>
          )}

          {/* Help Section */}
          {!loading && !error && (
            <Card className="bg-surface">
              <CardContent className="flex flex-col items-start gap-6 p-6 sm:p-8 lg:flex-row lg:items-center">
                <div className="rounded-xl bg-accent p-4">
                  <LifeBuoy className="size-7 text-primary" />
                </div>
                <div className="flex-1 space-y-1">
                  <h3 className="text-lg font-semibold tracking-tight">
                    {t.common.contactUs}
                  </h3>
                  <p className="text-sm text-muted-foreground leading-relaxed">
                    {t.projects.waitingForOffers}
                  </p>
                </div>
                <div className="flex w-full flex-col gap-3 sm:flex-row lg:w-auto">
                  <Button variant="outline" asChild>
                    <Link href="/how-it-works">{t.nav.howItWorks}</Link>
                  </Button>
                  <Button asChild>
                    <Link href="/support">
                      {t.nav.support}
                      <ArrowRight className="size-4 rtl:rotate-180" />
                    </Link>
                  </Button>
                </div>
              </CardContent>
            </Card>
          )}
        </div>
      </div>
    </div>
  );
}
