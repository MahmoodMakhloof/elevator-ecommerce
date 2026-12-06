import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { JsonLd } from "@/components/seo/JsonLd";
import { BreadcrumbJsonLd } from "@/components/seo/BreadcrumbJsonLd";
import { ProjectCard } from "@/components/projects-gallery/ProjectCard";
import { SITE_URL, ORG_NAME_AR } from "@/lib/seo/site";
import { fetchCompletedProjects } from "@/lib/trust/server";
import { projectTitle } from "@/lib/trust/types";

export const revalidate = 300;

const TITLE = "مشاريع منفّذة — مصاعد في مشاريع حقيقية في مصر";
const DESCRIPTION =
  "صور ومواصفات مشاريع مصاعد منفّذة في مصر: المحافظة، نوع المبنى، عدد الأدوار وعدد المصاعد.";
const URL = `${SITE_URL}/projects-gallery`;

export async function generateMetadata(): Promise<Metadata> {
  const projects = await fetchCompletedProjects();
  if (projects.length === 0) return { title: "مشاريع منفّذة", robots: { index: false, follow: true } };
  return {
    title: TITLE,
    description: DESCRIPTION,
    alternates: { canonical: URL },
    openGraph: {
      type: "website",
      title: TITLE,
      description: DESCRIPTION,
      url: URL,
      ...(projects[0].images[0] ? { images: [{ url: projects[0].images[0] }] } : {}),
    },
  };
}

/** Public gallery of published completed projects. 404 while empty. */
export default async function ProjectsGalleryPage() {
  const projects = await fetchCompletedProjects();
  if (projects.length === 0) notFound();

  return (
    <div className="min-h-screen pb-16" dir="rtl">
      <JsonLd
        data={{
          "@context": "https://schema.org",
          "@type": ["CollectionPage", "ImageGallery"],
          "@id": `${URL}#gallery`,
          name: "مشاريع منفّذة",
          description: DESCRIPTION,
          url: URL,
          inLanguage: "ar",
          publisher: { "@id": `${SITE_URL}/#organization`, name: ORG_NAME_AR },
          mainEntity: {
            "@type": "ItemList",
            numberOfItems: projects.length,
            itemListElement: projects.map((p, i) => ({
              "@type": "ListItem",
              position: i + 1,
              url: `${URL}/${encodeURIComponent(p.id)}`,
              name: projectTitle(p),
            })),
          },
        }}
      />
      <BreadcrumbJsonLd
        trail={[
          { name: "الرئيسية", url: SITE_URL },
          { name: "مشاريع منفّذة", url: URL },
        ]}
      />
      <section className="relative overflow-hidden bg-ink py-9 text-ink-foreground md:py-14">
        <div className="blueprint-grid pointer-events-none absolute inset-0" />
        <div className="container relative z-10 mx-auto px-3 text-center md:px-6">
          <h1 className="text-3xl font-bold tracking-tight md:text-4xl">مشاريع منفّذة</h1>
          <p className="mx-auto mt-4 max-w-2xl text-sm leading-7 text-ink-foreground/80 md:text-base">
            {DESCRIPTION}
          </p>
        </div>
      </section>
      <div className="container mx-auto px-3 pt-10 sm:px-5 lg:px-8">
        <ul className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {projects.map((p) => (
            <li key={p.id}>
              <ProjectCard project={p} variant="poster" />
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
