"use client";

import { useState } from "react";
import { useRouter, useParams } from "next/navigation";
import { BookOpen } from "lucide-react";
import { toast } from "react-hot-toast";

import { apiClient } from "@/lib/api/client";
import { useAsync } from "@/lib/use-async";
import { apiErrorText } from "@/lib/i18n";
import type { BlogPost, BlogCategory } from "@/lib/types";
import { EmptyState, ErrorState, LoadingState, PageHeader } from "@/components/admin";
import { BlogForm } from "../../BlogForm";

export default function EditBlogPostPage() {
  const router = useRouter();
  const params = useParams();
  const id = params?.id as string;

  const { data, error, loading, reload } = useAsync(async () => {
    const [post, categories] = await Promise.all([apiClient.getBlogPost(id), apiClient.getBlogCategoriesAdmin()]);
    return { post: (post as BlogPost | null) ?? null, categories: ((categories as BlogCategory[] | null) ?? []) };
  }, [id]);
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (payload: Record<string, unknown>) => {
    setSubmitting(true);
    try {
      await apiClient.updateBlogPost(id, payload);
      toast.success("تم تحديث المقال");
      router.push("/dashboard/blogs");
    } catch (error) {
      toast.error(`تعذّر تحديث المقال: ${apiErrorText(error)}`);
    } finally {
      setSubmitting(false);
    }
  };

  const header = (description?: string) => (
    <PageHeader title="تعديل المقال" description={description} backHref="/dashboard/blogs" backLabel="المدونة" />
  );

  if (loading && !data) {
    return (
      <div>
        {header()}
        <LoadingState variant="detail" />
      </div>
    );
  }

  if (error && !data) {
    return (
      <div>
        {header()}
        <ErrorState error={error} title="تعذّر تحميل المقال" onRetry={reload} />
      </div>
    );
  }

  const post = data?.post;
  if (!post) {
    return (
      <div>
        {header()}
        <EmptyState icon={<BookOpen />} title="المقال غير موجود" description="ربما حُذف. ارجع إلى قائمة المقالات." />
      </div>
    );
  }

  return (
    <div>
      {header(post.titleAr || post.title)}

      <BlogForm
        initial={post}
        categories={data.categories}
        submitting={submitting}
        submitLabel="حفظ التغييرات"
        onSubmit={handleSubmit}
      />
    </div>
  );
}
