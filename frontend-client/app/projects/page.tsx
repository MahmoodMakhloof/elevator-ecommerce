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
    active: projects.filter(p => p.status === 'PENDING_QUOTES' || p.status === 'QUOTED').length,
    completed: projects.filter(p => p.status === 'ORDERED').length,
  };

  return (
    <div className="min-h-screen bg-gradient-to-b from-background via-background to-muted/20">
      <div className="container mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-12 lg:py-16 max-w-7xl">
        <div className="space-y-10">
          {/* Header */}
          <header className="space-y-6">
            <div className="flex flex-col gap-6 lg:flex-row lg:items-start lg:justify-between">
              <div className="space-y-3">
                <Badge className="bg-primary/10 text-primary border-primary/20 hover:bg-primary/20 transition-colors">
                  <FileText className="h-3.5 w-3.5 ltr:mr-1.5 rtl:ml-1.5" />
                  {t.projects.title}
                </Badge>
                <h1 className="text-3xl sm:text-4xl lg:text-5xl font-bold tracking-tight">
                  {t.projects.myProjects}
                </h1>
                <p className="text-base sm:text-lg text-muted-foreground max-w-2xl leading-relaxed">
                  {t.projects.noProjectsDescription}
                </p>
              </div>
              <Button size="lg" asChild className="shrink-0 shadow-lg hover:shadow-xl transition-shadow">
                <Link href="/projects/new">
                  <Plus className="h-5 w-5 ltr:mr-2 rtl:ml-2" />
                  {t.projects.createNew}
                </Link>
              </Button>
            </div>

            {/* Stats Cards */}
            {!loading && projects.length > 0 && (
              <div className="grid gap-4 sm:gap-6 sm:grid-cols-3">
                <Card className="border-2 hover:border-blue-500/50 transition-all hover:shadow-lg">
                  <CardContent className="p-5 sm:p-6">
                    <div className="flex items-center gap-4">
                      <div className="rounded-xl bg-blue-500/10 p-3 ring-2 ring-blue-500/20">
                        <FileText className="h-6 w-6 text-blue-500" />
                      </div>
                      <div>
                        <p className="text-3xl font-bold">{stats.total}</p>
                        <p className="text-sm text-muted-foreground mt-0.5">{t.projects.title}</p>
                      </div>
                    </div>
                  </CardContent>
                </Card>
                <Card className="border-2 hover:border-orange-500/50 transition-all hover:shadow-lg">
                  <CardContent className="p-5 sm:p-6">
                    <div className="flex items-center gap-4">
                      <div className="rounded-xl bg-orange-500/10 p-3 ring-2 ring-orange-500/20">
                        <Clock className="h-6 w-6 text-orange-500" />
                      </div>
                      <div>
                        <p className="text-3xl font-bold">{stats.active}</p>
                        <p className="text-sm text-muted-foreground mt-0.5">{t.projects.status.inProgress}</p>
                      </div>
                    </div>
                  </CardContent>
                </Card>
                <Card className="border-2 hover:border-green-500/50 transition-all hover:shadow-lg">
                  <CardContent className="p-5 sm:p-6">
                    <div className="flex items-center gap-4">
                      <div className="rounded-xl bg-green-500/10 p-3 ring-2 ring-green-500/20">
                        <CheckCircle2 className="h-6 w-6 text-green-500" />
                      </div>
                      <div>
                        <p className="text-3xl font-bold">{stats.completed}</p>
                        <p className="text-sm text-muted-foreground mt-0.5">{t.projects.status.completed}</p>
                      </div>
                    </div>
                  </CardContent>
                </Card>
              </div>
            )}
          </header>

          {/* Projects Grid */}
          {loading ? (
            <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
              {Array.from({ length: 6 }).map((_, idx) => (
                <Skeleton key={idx} className="h-72 rounded-2xl" />
              ))}
            </div>
          ) : projects.length === 0 ? (
            <Card className="border-2 border-dashed hover:border-primary/50 transition-colors">
              <CardContent className="flex flex-col items-center justify-center py-20 sm:py-24 text-center px-6">
                <div className="rounded-full bg-primary/10 p-8 mb-8 ring-4 ring-primary/5">
                  <FileText className="h-16 w-16 text-primary" />
                </div>
                <h3 className="text-2xl font-semibold mb-3">
                  {t.projects.noProjects}
                </h3>
                <p className="text-muted-foreground max-w-md mb-8 text-base leading-relaxed">
                  {t.projects.noProjectsDescription}
                </p>
                <div className="flex flex-col sm:flex-row gap-4">
                  <Button size="lg" asChild className="shadow-lg hover:shadow-xl transition-shadow">
                    <Link href="/projects/new">
                      <Plus className="h-5 w-5 ltr:mr-2 rtl:ml-2" />
                      {t.projects.createFirstProject}
                    </Link>
                  </Button>
                  <Button size="lg" variant="outline" asChild className="border-2">
                    <Link href="/how-it-works">
                      {t.nav.howItWorks}
                    </Link>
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
          {!loading && (
            <Card className="bg-gradient-to-br from-primary/5 via-primary/10 to-primary/5 border-primary/20 shadow-lg">
              <CardContent className="p-6 sm:p-8 lg:p-10">
                <div className="flex flex-col lg:flex-row items-start lg:items-center gap-6 lg:gap-8">
                  <div className="rounded-2xl bg-primary/10 p-5 ring-2 ring-primary/20">
                    <AlertCircle className="h-10 w-10 text-primary" />
                  </div>
                  <div className="flex-1 space-y-2">
                    <h3 className="text-xl sm:text-2xl font-semibold">
                      {t.common.contactUs}
                    </h3>
                    <p className="text-muted-foreground text-base leading-relaxed">
                      {t.projects.waitingForOffers}
                    </p>
                  </div>
                  <div className="flex flex-col sm:flex-row gap-3 w-full lg:w-auto">
                    <Button variant="outline" asChild className="border-2">
                      <Link href="/how-it-works">
                        {t.nav.howItWorks}
                      </Link>
                    </Button>
                    <Button asChild className="shadow-md hover:shadow-lg transition-shadow">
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
      </div>
    </div>
  );
}



