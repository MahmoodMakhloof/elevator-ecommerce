"use client";

import { useEffect, useState } from "react";
import { useRouter, useParams } from "next/navigation";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { ArrowLeft, Loader2 } from "lucide-react";
import { apiClient } from "@/lib/api/client";
import { toast } from "react-hot-toast";
import { BlogForm } from "../../BlogForm";
import type { BlogPost, BlogCategory } from "@/lib/types";

export default function EditBlogPostPage() {
  const router = useRouter();
  const params = useParams();
  const id = params?.id as string;

  const [post, setPost] = useState<BlogPost | null>(null);
  const [categories, setCategories] = useState<BlogCategory[]>([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    Promise.all([apiClient.getBlogPost(id), apiClient.getBlogCategoriesAdmin()])
      .then(([p, cats]) => {
        setPost(p);
        setCategories(cats || []);
      })
      .catch(() => {
        toast.error("تعذر تحميل المقال");
        router.push("/dashboard/blogs");
      })
      .finally(() => setLoading(false));
  }, [id, router]);

  const handleSubmit = async (payload: Record<string, unknown>) => {
    setSubmitting(true);
    try {
      await apiClient.updateBlogPost(id, payload);
      toast.success("تم تحديث المقال");
      router.push("/dashboard/blogs");
    } catch (error: any) {
      toast.error(error?.response?.data?.message || "تعذر تحديث المقال");
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-[400px]">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  if (!post) return null;

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-4">
        <Button variant="outline" size="icon" asChild>
          <Link href="/dashboard/blogs">
            <ArrowLeft className="h-4 w-4 rtl:rotate-180" />
          </Link>
        </Button>
        <h1 className="text-3xl font-bold tracking-tight">تعديل المقال</h1>
      </div>

      <BlogForm
        initial={post}
        categories={categories}
        submitting={submitting}
        submitLabel="حفظ التغييرات"
        onSubmit={handleSubmit}
      />
    </div>
  );
}
