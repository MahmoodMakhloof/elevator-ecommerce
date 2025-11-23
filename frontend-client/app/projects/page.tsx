"use client";

import { useEffect, useState } from "react";
import { apiClient } from "@/lib/api/client";
import type { Project } from "@/lib/types";
import { ProjectCard } from "@/components/projects/ProjectCard";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import Link from "next/link";

export default function ProjectsPage() {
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

  return (
    <div className="space-y-8">
      <header className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
        <div>
          <p className="text-xs uppercase tracking-[0.3em] text-primary">
            Projects
          </p>
          <h1 className="mt-1 text-3xl font-semibold text-foreground">
            Installation Projects
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Manage your elevator projects and generate supplier offers based on real product catalogs.
          </p>
        </div>
        <Button asChild className="rounded-full">
          <Link href="/projects/new">Create new project</Link>
        </Button>
      </header>

      {loading ? (
        <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
          {Array.from({ length: 6 }).map((_, idx) => (
            <Skeleton key={idx} className="h-40 rounded-2xl bg-gray-900/40" />
          ))}
        </div>
      ) : projects.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-gray-700 bg-gray-900/40 py-12 text-center">
          <p className="text-sm font-medium text-gray-200">
            No projects yet
          </p>
          <p className="mt-1 text-xs text-gray-400 max-w-md">
            Start by creating a project with your building and elevator specifications to generate a bill of materials and supplier offers.
          </p>
          <Button asChild className="mt-4 rounded-full" variant="outline">
            <Link href="/projects/new">Create your first project</Link>
          </Button>
        </div>
      ) : (
        <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
          {projects.map((project) => (
            <ProjectCard key={project.id} project={project} />
          ))}
        </div>
      )}
    </div>
  );
}


