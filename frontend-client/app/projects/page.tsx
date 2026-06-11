"use client";

import { useEffect, useState } from "react";
import { motion } from "framer-motion";
import { apiClient } from "@/lib/api/client";
import { useRequireAuth } from "@/hooks/use-require-auth";
import { useI18n } from "@/lib/i18n";
import type { Project } from "@/lib/types";
import { ProjectCard } from "@/components/projects/ProjectCard";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { Stat } from "@/components/ui/stat";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorState } from "@/components/ui/error-state";
import { PageHeader } from "@/components/ui/page-header";
import { GuidancePanel } from "@/components/ui/guidance-panel";
import Link from "next/link";
import {
  FileText,
  Plus,
  Clock,
  CheckCircle2,
  ArrowRight,
  LifeBuoy,
} from "lucide-react";

export default function ProjectsPage() {
  const { t } = useI18n();
  const { ready } = useRequireAuth();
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
    if (ready) {
      load();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready]);

  if (!ready) return null;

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
    },
    {
      icon: Clock,
      value: stats.active,
      label: t.projects.status.inProgress,
    },
    {
      icon: CheckCircle2,
      value: stats.completed,
      label: t.projects.status.completed,
    },
  ];

  return (
    <div className="min-h-screen bg-background">
      <div className="container mx-auto px-4 sm:px-6 lg:px-8 py-12 lg:py-16 max-w-7xl">
        <div className="space-y-10">
          {/* Page header */}
          <PageHeader
            breadcrumb={
              <Badge variant="outline" className="uppercase tracking-wide">
                <FileText className="size-3.5" />
                {t.projects.title}
              </Badge>
            }
            title={t.projects.myProjects}
            description={t.projects.noProjectsDescription}
            className="mb-0"
            actions={
              <Button variant="electric" size="lg" asChild className="shrink-0">
                <Link href="/projects/new">
                  <Plus className="size-5" />
                  {t.projects.createNew}
                </Link>
              </Button>
            }
          />

          {/* Guidance */}
          <GuidancePanel
            storageKey="projects"
            title={t.guidance.projects.title}
            steps={[
              t.guidance.projects.step1,
              t.guidance.projects.step2,
              t.guidance.projects.step3,
              t.guidance.projects.step4,
              t.guidance.projects.step5,
            ]}
            learnMoreHref="/how-it-works#projects"
          />

          {/* Stats */}
          {!loading && !error && projects.length > 0 && (
            <div className="grid gap-4 sm:grid-cols-3">
              {statCards.map(({ icon: Icon, value, label }, i) => (
                <motion.div
                  key={label}
                  initial={{ opacity: 0, y: 12 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.4, ease: "easeOut", delay: i * 0.05 }}
                >
                  <Stat value={value} label={label} icon={<Icon />} />
                </motion.div>
              ))}
            </div>
          )}

          {/* Projects grid */}
          {loading ? (
            <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
              {Array.from({ length: 6 }).map((_, idx) => (
                <Card key={idx} className="overflow-hidden">
                  <CardContent className="flex flex-col gap-5 p-6">
                    <div className="flex items-start justify-between gap-4">
                      <div className="flex-1 space-y-2">
                        <Skeleton className="h-5 w-3/4 rounded" />
                        <Skeleton className="h-4 w-full rounded" />
                      </div>
                      <Skeleton className="h-6 w-16 rounded-full" />
                    </div>
                    <div className="grid grid-cols-3 gap-3 border-y border-border py-4">
                      {Array.from({ length: 3 }).map((_, j) => (
                        <div
                          key={j}
                          className="flex flex-col items-center gap-2"
                        >
                          <Skeleton className="h-8 w-8 rounded-lg" />
                          <Skeleton className="h-5 w-8 rounded" />
                          <Skeleton className="h-3 w-12 rounded" />
                        </div>
                      ))}
                    </div>
                    <div className="flex items-center justify-between">
                      <Skeleton className="h-4 w-24 rounded" />
                      <Skeleton className="h-4 w-20 rounded" />
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>
          ) : error ? (
            <ErrorState
              description={t.projectDetails.errors.loadFailed}
              onRetry={load}
            />
          ) : projects.length === 0 ? (
            <EmptyState
              className="py-20"
              icon={<FileText />}
              title={t.projects.noProjects}
              description={t.projects.noProjectsDescription}
              action={
                <div className="flex flex-col gap-3 sm:flex-row">
                  <Button variant="electric" size="lg" asChild>
                    <Link href="/projects/new">
                      <Plus className="size-5" />
                      {t.projects.createFirstProject}
                    </Link>
                  </Button>
                  <Button size="lg" variant="outline" asChild>
                    <Link href="/how-it-works">{t.nav.howItWorks}</Link>
                  </Button>
                </div>
              }
            />
          ) : (
            <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
              {projects.map((project, i) => (
                <motion.div
                  key={project.id}
                  initial={{ opacity: 0, y: 12 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{
                    duration: 0.4,
                    ease: "easeOut",
                    delay: Math.min(i * 0.04, 0.32),
                  }}
                >
                  <ProjectCard project={project} />
                </motion.div>
              ))}
            </div>
          )}

          {/* Help band — premium ink panel */}
          {!loading && !error && (
            <Card className="relative overflow-hidden rounded-lg border-0 bg-ink text-ink-foreground">
              <div className="blueprint-grid pointer-events-none absolute inset-0 opacity-60" />
              <CardContent className="relative flex flex-col items-start gap-6 p-6 sm:p-8 lg:flex-row lg:items-center">
                <div className="rounded-xl bg-electric/15 p-4 text-electric">
                  <LifeBuoy className="size-7" />
                </div>
                <div className="flex-1 space-y-1.5">
                  <h3 className="text-lg font-semibold tracking-tight">
                    {t.common.contactUs}
                  </h3>
                  <p className="text-sm leading-relaxed text-ink-foreground/70">
                    {t.projects.waitingForOffers}
                  </p>
                </div>
                <div className="flex w-full flex-col gap-3 sm:flex-row lg:w-auto">
                  <Button
                    variant="outline"
                    asChild
                    className="border-ink-foreground/25 bg-transparent text-ink-foreground hover:bg-ink-foreground/10 hover:text-ink-foreground"
                  >
                    <Link href="/how-it-works">{t.nav.howItWorks}</Link>
                  </Button>
                  <Button variant="electric" asChild>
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
