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
  TrendingUp,
  Clock,
  CheckCircle2,
  AlertCircle,
} from "lucide-react";

export default function ProjectsPage() {
  const { t } = useI18n();
  const [projects, setProjects] = useState<Project[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const load = async () => {
      try {
        const data = await apiClient.getProjects();
        setProjects(data || []);
      } finally {
        setLoading(false);
      }
    };
    load();
  }, []);

  // Calculate stats
  const stats = {
    total: projects.length,
    active: projects.filter(p => p.status === 'ACTIVE' || p.status === 'PENDING').length,
    completed: projects.filter(p => p.status === 'COMPLETED').length,
  };

  return (
    <div className="space-y-8">
      {/* Header */}
      <header className="space-y-4">
        <div className="flex flex-col gap-4 md:flex-row md:items-start md:justify-between">
          <div className="space-y-2">
            <Badge className="bg-primary/20 text-primary border-primary/30">
              <FileText className="h-3 w-3 ltr:mr-1 rtl:ml-1" />
              {t.projects.title}
            </Badge>
            <h1 className="text-4xl font-bold tracking-tight">
              {t.projects.myProjects}
            </h1>
            <p className="text-lg text-muted-foreground max-w-2xl">
              {t.projects.noProjectsDescription}
            </p>
          </div>
          <Button size="lg" asChild className="shrink-0">
            <Link href="/projects/new">
              <Plus className="h-5 w-5 ltr:mr-2 rtl:ml-2" />
              {t.projects.createNew}
            </Link>
          </Button>
        </div>

        {/* Stats Cards */}
        {!loading && projects.length > 0 && (
          <div className="grid gap-4 sm:grid-cols-3">
            <Card>
              <CardContent className="p-4">
                <div className="flex items-center gap-3">
                  <div className="rounded-lg bg-blue-500/10 p-2">
                    <FileText className="h-5 w-5 text-blue-500" />
                  </div>
                  <div>
                    <p className="text-2xl font-bold">{stats.total}</p>
                    <p className="text-xs text-muted-foreground">{t.projects.title}</p>
                  </div>
                </div>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="p-4">
                <div className="flex items-center gap-3">
                  <div className="rounded-lg bg-orange-500/10 p-2">
                    <Clock className="h-5 w-5 text-orange-500" />
                  </div>
                  <div>
                    <p className="text-2xl font-bold">{stats.active}</p>
                    <p className="text-xs text-muted-foreground">{t.projects.status.inProgress}</p>
                  </div>
                </div>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="p-4">
                <div className="flex items-center gap-3">
                  <div className="rounded-lg bg-green-500/10 p-2">
                    <CheckCircle2 className="h-5 w-5 text-green-500" />
                  </div>
                  <div>
                    <p className="text-2xl font-bold">{stats.completed}</p>
                    <p className="text-xs text-muted-foreground">{t.projects.status.completed}</p>
                  </div>
                </div>
              </CardContent>
            </Card>
          </div>
        )}
      </header>

      {/* Projects Grid */}
      {loading ? (
        <div className="grid gap-6 sm:grid-cols-2 xl:grid-cols-3">
          {Array.from({ length: 6 }).map((_, idx) => (
            <Skeleton key={idx} className="h-64 rounded-2xl" />
          ))}
        </div>
      ) : projects.length === 0 ? (
        <Card className="border-2 border-dashed">
          <CardContent className="flex flex-col items-center justify-center py-16 text-center">
            <div className="rounded-full bg-primary/10 p-6 mb-6">
              <FileText className="h-12 w-12 text-primary" />
            </div>
            <h3 className="text-xl font-semibold mb-2">
              {t.projects.noProjects}
            </h3>
            <p className="text-muted-foreground max-w-md mb-6">
              {t.projects.noProjectsDescription}
            </p>
            <div className="flex flex-col sm:flex-row gap-3">
              <Button size="lg" asChild>
                <Link href="/projects/new">
                  <Plus className="h-5 w-5 ltr:mr-2 rtl:ml-2" />
                  {t.projects.createFirstProject}
                </Link>
              </Button>
              <Button size="lg" variant="outline" asChild>
                <Link href="/how-it-works">
                  {t.nav.howItWorks}
                </Link>
              </Button>
            </div>
          </CardContent>
        </Card>
      ) : (
        <div className="grid gap-6 sm:grid-cols-2 xl:grid-cols-3">
          {projects.map((project) => (
            <ProjectCard key={project.id} project={project} />
          ))}
        </div>
      )}

      {/* Help Section */}
      {!loading && (
        <Card className="bg-gradient-to-br from-primary/5 to-primary/10 border-primary/20">
          <CardContent className="p-8">
            <div className="flex flex-col md:flex-row items-start md:items-center gap-6">
              <div className="rounded-2xl bg-primary/10 p-4">
                <AlertCircle className="h-8 w-8 text-primary" />
              </div>
              <div className="flex-1">
                <h3 className="text-xl font-semibold mb-2">
                  {t.common.contactUs}
                </h3>
                <p className="text-muted-foreground">
                  {t.projects.waitingForOffers}
                </p>
              </div>
              <div className="flex flex-col sm:flex-row gap-3">
                <Button variant="outline" asChild>
                  <Link href="/how-it-works">
                    {t.nav.howItWorks}
                  </Link>
                </Button>
                <Button asChild>
                  <Link href="/support">
                    {t.nav.support}
                  </Link>
                </Button>
              </div>
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}



