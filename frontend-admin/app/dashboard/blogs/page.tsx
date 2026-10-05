"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { BookOpen, Pencil, Plus, Star, Trash2 } from "lucide-react";
import { toast } from "react-hot-toast";

import type { BlogPost } from "@/lib/types";
import { apiClient } from "@/lib/api/client";
import { useAsync } from "@/lib/use-async";
import { apiErrorText } from "@/lib/i18n";
import { formatNumber } from "@/lib/format/format";
import { fullImageUrl } from "@/lib/content";
import { cn } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  DateText,
  EmptyState,
  ErrorState,
  LoadingState,
  PageHeader,
  ResponsiveTable,
  StatusBadge,
  useConfirm,
} from "@/components/admin";

function Cover({ post }: { post: BlogPost }) {
  const [failed, setFailed] = useState(false);
  const src = failed ? null : fullImageUrl(post.coverImage);
  return (
    <span className="flex h-12 w-16 shrink-0 items-center justify-center overflow-hidden rounded border border-border bg-muted">
      {src ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={src} alt="" className="h-full w-full object-cover" onError={() => setFailed(true)} />
      ) : (
        <BookOpen className="size-4 text-muted-foreground" aria-hidden="true" />
      )}
    </span>
  );
}

export default function BlogsPage() {
  const { confirm, confirmDialog } = useConfirm();
  const { data, error, loading, reload } = useAsync(
    async () => ((await apiClient.getBlogPostsAdmin({ limit: 100 })) as { items?: BlogPost[] } | null)?.items ?? [],
    [],
  );
  const posts = useMemo(() => data ?? [], [data]);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  // A failed reload (after a delete) keeps the previous rows; say so.
  useEffect(() => {
    if (error && data) toast.error("تعذّر تحديث القائمة");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [error]);

  const refreshing = loading && !!data;

  const handleDelete = async (post: BlogPost) => {
    const { confirmed } = await confirm({
      title: "حذف المقال؟",
      description: `سيُحذف المقال «${post.title}» من المدونة. لن تتمكن من التراجع عن هذا الإجراء.`,
      confirmLabel: "حذف",
      tone: "destructive",
    });
    if (!confirmed) return;

    setDeletingId(post.id);
    try {
      await apiClient.deleteBlogPost(post.id);
      toast.success("تم حذف المقال");
      void reload();
    } catch (e) {
      toast.error(`تعذّر حذف المقال: ${apiErrorText(e)}`);
    } finally {
      setDeletingId(null);
    }
  };

  const newPostButton = (label: string, variant: "electric" | "outline") => (
    <Button asChild variant={variant}>
      <Link href="/dashboard/blogs/new">
        <Plus aria-hidden="true" />
        {label}
      </Link>
    </Button>
  );

  const published = posts.filter((p) => p.status === "PUBLISHED").length;

  return (
    <div>
      <PageHeader
        title="المدونة"
        description={
          posts.length > 0
            ? `${formatNumber(posts.length)} مقال، ${formatNumber(published)} منها منشور`
            : "إنشاء المقالات وإدارتها"
        }
        actions={newPostButton("مقال جديد", "electric")}
      />

      {loading && !data ? (
        <LoadingState variant="table" />
      ) : error && !data ? (
        <ErrorState error={error} onRetry={reload} />
      ) : (
        <div aria-busy={refreshing} className={cn("transition-opacity", refreshing && "opacity-60")}>
          <ResponsiveTable
            data={posts}
            getRowKey={(p) => p.id}
            empty={
              <EmptyState
                icon={<BookOpen />}
                title="لا توجد مقالات بعد"
                description="تظهر المقالات المنشورة في مدونة المتجر."
                action={newPostButton("اكتب أول مقال", "outline")}
              />
            }
            columns={[
              {
                key: "post",
                header: "المقال",
                mobile: "title",
                className: "max-w-[26rem]",
                cell: (post) => (
                  <span className="flex min-w-0 items-center gap-3">
                    <Cover post={post} />
                    <span className="flex min-w-0 flex-col">
                      <span className="flex min-w-0 items-center gap-1.5">
                        <span className="truncate font-medium text-foreground" dir="auto">
                          {post.title}
                        </span>
                        {post.isFeatured ? (
                          <Star className="size-4 shrink-0 fill-warning text-warning" aria-label="مميز" />
                        ) : null}
                      </span>
                      <bdi dir="ltr" className="truncate text-start text-xs font-normal text-muted-foreground">
                        /{post.slug}
                      </bdi>
                    </span>
                  </span>
                ),
              },
              {
                key: "status",
                header: "الحالة",
                mobile: "badge",
                cell: (post) => <StatusBadge status={post.status} />,
              },
              {
                key: "category",
                header: "التصنيف",
                cell: (post) =>
                  post.category ? (
                    <Badge variant="neutral">{post.category.name}</Badge>
                  ) : (
                    <span className="text-muted-foreground">—</span>
                  ),
              },
              {
                key: "publishedAt",
                header: "تاريخ النشر",
                cell: (post) => <DateText value={post.publishedAt} fallback="—" className="text-muted-foreground" />,
              },
              {
                key: "actions",
                header: "الإجراءات",
                className: "text-end",
                cell: (post) => (
                  <div className="flex justify-end gap-2">
                    <Button variant="outline" size="icon-sm" asChild>
                      <Link href={`/dashboard/blogs/${post.id}/edit`} aria-label={`تعديل ${post.title}`}>
                        <Pencil aria-hidden="true" />
                      </Link>
                    </Button>
                    <Button
                      variant="outline"
                      size="icon-sm"
                      onClick={() => void handleDelete(post)}
                      disabled={refreshing || deletingId !== null}
                      aria-label={`حذف ${post.title}`}
                      title="حذف المقال"
                    >
                      <Trash2 className="text-destructive" aria-hidden="true" />
                    </Button>
                  </div>
                ),
              },
            ]}
          />
        </div>
      )}

      {confirmDialog}
    </div>
  );
}
