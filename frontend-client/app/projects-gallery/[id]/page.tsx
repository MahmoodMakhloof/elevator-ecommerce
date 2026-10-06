import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { JsonLd } from "@/components/seo/JsonLd";
import { BreadcrumbJsonLd } from "@/components/seo/BreadcrumbJsonLd";
import { Card } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/page-header";
import { ProjectFactsList } from "@/components/projects-gallery/ProjectCard";
import { ProjectImage } from "@/components/projects-gallery/ProjectImage";
import { ProjectCtaPanel, ProjectStickyActions } from "@/components/projects-gallery/ProjectActions";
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

  const [cover, ...rest] = p.images;

  return (
    <div className="min-h-screen">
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
      <div className="container px-4 pb-6 pt-6 sm:px-6 md:pb-24 md:pt-8 lg:px-8">
        <PageHeader
          size="detail"
          breadcrumb={
            <Link
              href="/projects-gallery"
              className="-ms-1 inline-flex min-h-11 items-center gap-1.5 rounded px-1 text-small text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <ArrowLeft className="h-4 w-4 rtl:rotate-180" aria-hidden />
              كل المشاريع
            </Link>
          }
          title={title}
          description={`${p.governorate} · ${p.buildingType}`}
        />
        <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_340px] lg:gap-10">
          <div className="min-w-0">
            {cover ? (
              <a
                href={cover}
                target="_blank"
                rel="noopener noreferrer"
                className="relative block aspect-[4/3] overflow-hidden rounded-lg border border-border bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring lg:aspect-[16/10]"
              >
                <ProjectImage src={cover} alt={`${title} — صورة 1`} priority sizes="(min-width:1024px) 60vw, 100vw" />
              </a>
            ) : (
              <div className="relative aspect-[4/3] overflow-hidden rounded-lg border border-border bg-muted lg:aspect-[16/10]">
                <ProjectImage src={undefined} alt="" sizes="100vw" />
              </div>
            )}
            {rest.length > 0 ? (
              <ul className="mt-3 grid grid-cols-2 gap-3 md:mt-4 md:grid-cols-3 md:gap-4">
                {rest.map((src, j) => (
                  <li key={src + (j + 1)}>
                    <a
                      href={src}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="relative block aspect-[4/3] overflow-hidden rounded-lg border border-border bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    >
                      <ProjectImage
                        src={src}
                        alt={`${title} — صورة ${j + 2}`}
                        sizes="(min-width:1024px) 20vw, (min-width:768px) 33vw, 50vw"
                        className="transition-transform duration-500 hover:scale-[1.03]"
                      />
                    </a>
                  </li>
                ))}
              </ul>
            ) : null}
            <Card className="mt-6 p-5 lg:hidden">
              <ProjectFactsList project={p} />
            </Card>
            <h2 className="mt-8 text-h3 text-foreground md:mt-10">عن المشروع</h2>
            <p className="mt-3 max-w-[68ch] whitespace-pre-line text-body leading-8 text-foreground">{p.description}</p>
          </div>
          <aside className="hidden flex-col gap-5 md:flex lg:sticky lg:top-24 lg:self-start">
            <Card className="hidden p-5 md:p-6 lg:block">
              <h2 className="mb-4 text-h3 text-foreground">تفاصيل المشروع</h2>
              <ProjectFactsList project={p} />
            </Card>
            <ProjectCtaPanel projectTitle={title} hideOnPhones />
          </aside>
        </div>
      </div>
      <ProjectStickyActions projectTitle={title} />
    </div>
  );
}
