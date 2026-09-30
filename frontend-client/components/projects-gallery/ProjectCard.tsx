import Link from "next/link";
import { Building2, Layers, MapPin } from "lucide-react";
import { projectTitle, type CompletedProject } from "@/lib/trust/types";

/** Gallery tile — server component, Arabic (the indexable version). */
export function ProjectCard({ project }: { project: CompletedProject }) {
  const title = projectTitle(project);
  const cover = project.images[0];
  return (
    <Link
      href={`/projects-gallery/${encodeURIComponent(project.id)}`}
      className="group flex flex-col overflow-hidden rounded-2xl border border-border bg-card shadow-sm transition-shadow hover:shadow-md"
    >
      <div className="relative aspect-[4/3] w-full overflow-hidden bg-muted">
        {cover ? (
          <img
            src={cover}
            alt={title}
            loading="lazy"
            className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.02]"
          />
        ) : null}
        {project.images.length > 1 && (
          <span className="absolute bottom-2 start-2 rounded-md bg-ink/70 px-2 py-0.5 text-xs text-ink-foreground">
            {project.images.length} صور
          </span>
        )}
      </div>
      <div className="flex flex-1 flex-col gap-2 p-4">
        <h2 className="text-base font-bold leading-snug text-foreground">{title}</h2>
        <ProjectFacts project={project} />
      </div>
    </Link>
  );
}

export function ProjectFacts({ project }: { project: CompletedProject }) {
  return (
    <ul className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
      <li className="inline-flex items-center gap-1">
        <MapPin className="size-3.5" aria-hidden />
        {project.governorate}
      </li>
      <li className="inline-flex items-center gap-1">
        <Building2 className="size-3.5" aria-hidden />
        {project.buildingType}
      </li>
      <li className="inline-flex items-center gap-1">
        <Layers className="size-3.5" aria-hidden />
        {project.floors} دور
        {project.elevatorsCount ? ` · ${project.elevatorsCount} ${project.elevatorsCount === 1 ? "مصعد" : "مصاعد"}` : ""}
      </li>
    </ul>
  );
}
