"use client";

import { ProjectForm } from "@/components/projects/ProjectForm";

export default function NewProjectPage() {
  return (
    <div className="space-y-8">
      <header className="space-y-2">
        <p className="text-xs uppercase tracking-[0.3em] text-primary">
          New project
        </p>
        <h1 className="text-3xl font-semibold text-foreground">
          Create installation project
        </h1>
        <p className="text-sm text-muted-foreground">
          Define your building and elevator specs. We&apos;ll generate a bill of materials and help you compare supplier offers.
        </p>
      </header>

      <ProjectForm />
    </div>
  );
}


