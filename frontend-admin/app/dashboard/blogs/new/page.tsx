"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { ArrowLeft } from "lucide-react";
import { apiClient } from "@/lib/api/client";
import { toast } from "react-hot-toast";
import { BlogForm } from "../BlogForm";
import type { BlogCategory } from "@/lib/types";

export default function NewBlogPostPage() {
  const router = useRouter();
  const [submitting, setSubmitting] = useState(false);
  const [categories, setCategories] = useState<BlogCategory[]>([]);

  useEffect(() => {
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
    } catch (error: any) {
      toast.error(error?.response?.data?.message || "تعذر إنشاء المقال");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-4">
        <Button variant="outline" size="icon" asChild>
          <Link href="/dashboard/blogs">
            <ArrowLeft className="h-4 w-4 rtl:rotate-180" />
          </Link>
        </Button>
        <h1 className="text-3xl font-bold tracking-tight">مقال جديد</h1>
      </div>

      <BlogForm
        categories={categories}
        submitting={submitting}
        submitLabel="إنشاء المقال"
        onSubmit={handleSubmit}
      />
    </div>
  );
}
