import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowRight } from "lucide-react";
import { JsonLd } from "@/components/seo/JsonLd";
import { BreadcrumbJsonLd } from "@/components/seo/BreadcrumbJsonLd";
import { ProjectFacts } from "@/components/projects-gallery/ProjectCard";
import { SITE_URL, ORG_NAME_AR, clampDescription } from "@/lib/seo/site";
import { fetchCompletedProject } from "@/lib/trust/server";
import { projectTitle } from "@/lib/trust/types";

export const revalidate = 300;

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

async function load(id: string) {
  return UUID_RE.test(id) ? fetchCompletedProject(id) : null;
}

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { id } = await params;
  const p = await load(id);
  if (!p) return { title: "المشروع غير موجود", robots: { index: false, follow: true } };
  const title = `${projectTitle(p)} — ${p.governorate}`;
  const description = clampDescription(p.description);
  const url = `${SITE_URL}/projects-gallery/${encodeURIComponent(p.id)}`;
  return {
    title,
    description,
    alternates: { canonical: url },
    openGraph: { type: "article", title, description, url, ...(p.images[0] ? { images: [{ url: p.images[0] }] } : {}) },
  };
}

export default async function CompletedProjectPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const p = await load(id);
  if (!p) notFound();
  const title = projectTitle(p);
  const url = `${SITE_URL}/projects-gallery/${encodeURIComponent(p.id)}`;

  return (
    <div className="min-h-screen pb-16" dir="rtl">
      <JsonLd
        data={{
          "@context": "https://schema.org",
          "@type": "ImageGallery",
          name: title,
          description: clampDescription(p.description, 300),
          url,
          inLanguage: "ar",
          ...(p.completedAt ? { dateCreated: p.completedAt } : {}),
          contentLocation: { "@type": "Place", name: `${p.governorate}، مصر` },
          publisher: { "@id": `${SITE_URL}/#organization`, name: ORG_NAME_AR },
          image: p.images.map((src) => ({ "@type": "ImageObject", contentUrl: src, name: title })),
        }}
      />
      <BreadcrumbJsonLd
        trail={[
          { name: "الرئيسية", url: SITE_URL },
          { name: "مشاريع نفذناها", url: `${SITE_URL}/projects-gallery` },
          { name: title, url },
        ]}
      />
      <div className="container mx-auto max-w-4xl px-3 pt-8 sm:px-5 lg:px-8">
        <Link
          href="/projects-gallery"
          className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground"
        >
          <ArrowRight className="size-4" aria-hidden />
          كل المشاريع
        </Link>
        <h1 className="mt-4 text-2xl font-bold leading-tight tracking-tight text-foreground md:text-3xl">{title}</h1>
        <div className="mt-3">
          <ProjectFacts project={p} />
        </div>
        <p className="mt-6 whitespace-pre-line text-base leading-8 text-foreground">{p.description}</p>
        <ul className="mt-8 grid grid-cols-1 gap-4 sm:grid-cols-2">
          {p.images.map((src, i) => (
            <li key={src + i} className="overflow-hidden rounded-2xl border border-border bg-muted">
              <a href={src} target="_blank" rel="noopener noreferrer">
                <img
                  src={src}
                  alt={`${title} — صورة ${i + 1}`}
                  loading={i === 0 ? "eager" : "lazy"}
                  className="aspect-[4/3] h-full w-full object-cover"
                />
              </a>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
