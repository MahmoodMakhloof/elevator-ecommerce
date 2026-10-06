import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { JsonLd } from "@/components/seo/JsonLd";
import { BreadcrumbJsonLd } from "@/components/seo/BreadcrumbJsonLd";
import { Building2, MapPin, ShieldCheck } from "lucide-react";
import { PageHero } from "@/components/ui/page-hero";
import { Section } from "@/components/ui/section";
import { TrustRow } from "@/components/ui/trust-row";
import { ProjectCard } from "@/components/projects-gallery/ProjectCard";
import { ProjectCtaPanel } from "@/components/projects-gallery/ProjectActions";
import { SITE_URL, ORG_NAME_AR } from "@/lib/seo/site";
import { fetchCompletedProjects } from "@/lib/trust/server";
import { MEDIA } from "@/lib/media";
import { projectTitle } from "@/lib/trust/types";

export const revalidate = 300;

const TITLE = "مشاريع نفذناها — مصاعد ركبناها في مصر";
const DESCRIPTION =
  "صور ومواصفات مشاريع مصاعد نفذتها مونترا: المحافظة، نوع المبنى، عدد الأدوار وعدد المصاعد.";
const URL = `${SITE_URL}/projects-gallery`;

export async function generateMetadata(): Promise<Metadata> {
  const projects = await fetchCompletedProjects();
  if (projects.length === 0) return { title: "مشاريع نفذناها", robots: { index: false, follow: true } };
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

/** Arabic count phrase: [one, two, 3–10, 11+]. */
function countAr(n: number, [one, two, few, many]: [string, string, string, string]): string {
  if (n === 1) return one;
  if (n === 2) return two;
  return `${n} ${n <= 10 ? few : many}`;
}

/** Public gallery of published completed projects. 404 while empty. */
export default async function ProjectsGalleryPage() {
  const projects = await fetchCompletedProjects();
  if (projects.length === 0) notFound();

  const governorates = new Set(projects.map((p) => p.governorate)).size;

  return (
    <div className="min-h-screen">
      <JsonLd
        data={{
          "@context": "https://schema.org",
          "@type": ["CollectionPage", "ImageGallery"],
          "@id": `${URL}#gallery`,
          name: "مشاريع نفذناها",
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
          { name: "مشاريع نفذناها", url: URL },
        ]}
      />
      <PageHero
        variant="photo"
        size="medium"
        image={{ src: MEDIA["install-lobby"].src, alt: MEDIA["install-lobby"].alt.ar }}
        imageSizes="(min-width: 768px) 100vw, 360px"
        eyebrow="معرض أعمال مونترا"
        title="مشاريع نفذناها"
        description={DESCRIPTION}
      >
        <TrustRow
          tone="onNavy"
          items={[
            { icon: Building2, label: countAr(projects.length, ["مشروع واحد منفّذ", "مشروعين منفّذين", "مشاريع منفّذة", "مشروع منفّذ"]) },
            { icon: MapPin, label: "في " + countAr(governorates, ["محافظة واحدة", "محافظتين", "محافظات", "محافظة"]) },
            { icon: ShieldCheck, label: "تركيب وتسليم بفريق مونترا" },
          ]}
        />
      </PageHero>
      <Section>
        <ul className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3 lg:gap-6">
          {projects.map((p, i) => (
            <li key={p.id}>
              <ProjectCard project={p} priority={i === 0} />
            </li>
          ))}
        </ul>
      </Section>
      <Section tone="surface" className="border-t border-border">
        <div className="mx-auto max-w-xl">
          <ProjectCtaPanel />
        </div>
      </Section>
    </div>
  );
}
