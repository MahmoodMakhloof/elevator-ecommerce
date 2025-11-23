"use client";

import Link from "next/link";
import type { Project } from "@/lib/types";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";

interface ProjectCardProps {
  project: Project;
}

const statusColors: Record<Project["status"], string> = {
  DRAFT: "bg-gray-800 text-gray-100 border-gray-700",
  PENDING_QUOTES: "bg-amber-500/10 text-amber-300 border-amber-500/40",
  QUOTED: "bg-blue-500/10 text-blue-300 border-blue-500/40",
  ORDERED: "bg-emerald-500/10 text-emerald-300 border-emerald-500/40",
  CANCELLED: "bg-red-500/10 text-red-300 border-red-500/40"
};

export function ProjectCard({ project }: ProjectCardProps) {
  const created = new Date(project.createdAt);

  return (
    <Link href={`/projects/${project.id}`}>
      <Card className="group h-full border border-gray-800/80 bg-gradient-to-br from-gray-900 via-gray-900 to-slate-900 transition hover:border-primary/60 hover:shadow-lg hover:shadow-primary/20">
        <CardContent className="flex h-full flex-col gap-3 p-5">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h3 className="text-base font-semibold text-white group-hover:text-primary">
                {project.name}
              </h3>
              <p className="mt-1 text-xs text-gray-400">
                {project.description || "No description"}
              </p>
            </div>
            <Badge
              className={`border text-[10px] font-semibold uppercase tracking-wide ${statusColors[project.status]}`}
            >
              {project.status.replace("_", " ").toLowerCase()}
            </Badge>
          </div>

          <div className="mt-2 flex flex-wrap gap-3 text-[11px] text-gray-400">
            <span>
              Buildings:{" "}
              <span className="font-semibold text-gray-200">
                {project.buildingsCount}
              </span>
            </span>
            <span>
              Floors/Building:{" "}
              <span className="font-semibold text-gray-200">
                {project.floorsPerBuilding}
              </span>
            </span>
            <span>
              Elevators:{" "}
              <span className="font-semibold text-gray-200">
                {project.elevatorsCount}
              </span>
            </span>
          </div>

          <div className="mt-auto flex items-center justify-between pt-2 text-[11px] text-gray-500">
            <span>
              Created:{" "}
              <span className="text-gray-300">
                {created.toLocaleDateString()}
              </span>
            </span>
            <span className="text-primary text-[11px] font-semibold">
              View details →
            </span>
          </div>
        </CardContent>
      </Card>
    </Link>
  );
}


