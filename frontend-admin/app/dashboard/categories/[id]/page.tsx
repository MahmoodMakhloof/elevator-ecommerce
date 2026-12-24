"use client";

/** One category: its picture (upload or make a professional one), its data and its sub-categories. */
import Link from "next/link";
import { useParams } from "next/navigation";
import { ExternalLink, FileText, FolderTree, ImageIcon, Package, Pencil } from "lucide-react";

import { ErrorState, InfoList, InfoRow, LoadingState, PageHeader, Section, StatusBadge } from "@/components/admin";
import { PicturesCard } from "@/components/pictures/PicturesCard";
import { Button } from "@/components/ui/button";
import { apiClient } from "@/lib/api/client";
import { formatNumber } from "@/lib/format/format";
import { arabicName } from "@/lib/i18n";
import { siteOrigin } from "@/lib/site-origin";
import type { CategoryTreeNode } from "@/lib/types";
import { useAsync } from "@/lib/use-async";

export default function CategoryPage() {
  const { id } = useParams<{ id: string }>();
  const { data: category, error, reload, setData } = useAsync(() => apiClient.getCategory(id) as Promise<CategoryTreeNode>, [id]);

  if (!category || category.id !== id) {
    return (
      <div>
        <PageHeader title="التصنيف" backHref="/dashboard/categories" backLabel="التصنيفات" />
        {error ? <ErrorState error={error} title="تعذّر تحميل التصنيف" onRetry={reload} /> : <LoadingState variant="detail" />}
      </div>
    );
  }

  const name = arabicName(category);
  const products = `/dashboard/items?${category.parentId ? "sub" : "main"}=${category.id}`;
  return (
    <div>
      <PageHeader
        title={name}
        description={category.nameAr && category.nameAr !== category.name ? <bdi dir="ltr">{category.name}</bdi> : undefined}
        backHref="/dashboard/categories"
        backLabel="التصنيفات"
        meta={category.isActive ? undefined : <StatusBadge status="INACTIVE" />}
        actions={
          <>
            <Button variant="outline" asChild>
              <a href={`${siteOrigin()}/categories/${encodeURIComponent(category.slug || category.id)}`} target="_blank" rel="noopener noreferrer">
                <ExternalLink aria-hidden="true" />
                عرض في الموقع
              </a>
            </Button>
            <Button variant="outline" asChild>
              <Link href={`/dashboard/categories/${category.id}/edit`}>
                <Pencil aria-hidden="true" />
                تعديل البيانات
              </Link>
            </Button>
          </>
        }
      />

      <div className="grid items-start gap-4 lg:grid-cols-5">
        <div className="lg:col-span-2">
          <PicturesCard
            kind="CATEGORY"
            id={category.id}
            name={name}
            pictures={category.image ? [category.image] : []}
            onChange={(pictures) => setData((prev) => (prev ? { ...prev, image: pictures[0] ?? null } : prev))}
          />
        </div>
        <div className="space-y-4 lg:col-span-3">
          <Section title="بيانات التصنيف" icon={<FileText />}>
            <InfoList className="-my-3">
              <InfoRow
                label="التصنيف الرئيسي"
                value={
                  category.parent ? (
                    <Link href={`/dashboard/categories/${category.parent.id}`} className="text-primary hover:underline">
                      {arabicName(category.parent)}
                    </Link>
                  ) : (
                    "هو تصنيف رئيسي"
                  )
                }
              />
              <InfoRow label="الرابط المختصر" value={category.slug} ltr copyable />
              <InfoRow
                label="الأصناف"
                icon={<Package />}
                value={
                  <Link href={products} className="text-primary hover:underline">
                    {category.parentId ? `${formatNumber(category._count?.items ?? 0)} صنف` : "عرض كل أصنافه"}
                  </Link>
                }
              />
              {category.descriptionAr || category.description ? <InfoRow label="الوصف" value={category.descriptionAr || category.description} stacked /> : null}
            </InfoList>
          </Section>

          {category.children?.length ? (
            <Section title="التصنيفات الفرعية" icon={<FolderTree />} description={`${formatNumber(category.children.length)} تصنيف فرعي`}>
              <ul className="grid gap-2 sm:grid-cols-2">
                {category.children.map((c) => (
                  <li key={c.id}>
                    <Link
                      href={`/dashboard/categories/${c.id}`}
                      className="flex min-h-14 items-center gap-3 rounded-md border border-border p-2 transition-colors hover:bg-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    >
                      <Thumb src={c.image} />
                      <span className="min-w-0 truncate text-sm font-medium">{arabicName(c)}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            </Section>
          ) : null}
        </div>
      </div>
    </div>
  );
}

function Thumb({ src }: { src?: string | null }) {
  return (
    <span className={`flex size-10 shrink-0 items-center justify-center overflow-hidden rounded ${src ? "bg-photo" : "bg-muted text-muted-foreground"}`}>
      {src ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={src} alt="" className="size-full object-contain" />
      ) : (
        <ImageIcon className="size-4" aria-hidden="true" />
      )}
    </span>
  );
}
