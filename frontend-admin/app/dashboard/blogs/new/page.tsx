"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "react-hot-toast";

import { apiClient } from "@/lib/api/client";
import { apiErrorText } from "@/lib/i18n";
import type { BlogCategory } from "@/lib/types";
import { PageHeader } from "@/components/admin";
import { BlogForm } from "../BlogForm";

export default function NewBlogPostPage() {
  const router = useRouter();
  const [submitting, setSubmitting] = useState(false);
  const [categories, setCategories] = useState<BlogCategory[]>([]);

  useEffect(() => {
    // Categories are optional for a post; a failed load leaves the list empty.
    apiClient
      .getBlogCategoriesAdmin()
      .then((data) => setCategories(data || []))
      .catch(() => setCategories([]));
  }, []);

  const handleSubmit = async (payload: Record<string, unknown>) => {
    setSubmitting(true);
    try {
      await apiClient.createBlogPost(payload);
      toast.success("تم إنشاء المقال");
      router.push("/dashboard/blogs");
    } catch (error) {
      toast.error(`تعذّر إنشاء المقال: ${apiErrorText(error)}`);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div>
      <PageHeader
        title="مقال جديد"
        description="اكتب المقال واختر حالته قبل الحفظ"
        backHref="/dashboard/blogs"
        backLabel="المدونة"
      />

      <BlogForm
        categories={categories}
        submitting={submitting}
        submitLabel="إنشاء المقال"
        onSubmit={handleSubmit}
      />
    </div>
  );
}
