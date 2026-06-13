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
      toast.success("Post created");
      router.push("/dashboard/blogs");
    } catch (error: any) {
      toast.error(error?.response?.data?.message || "Failed to create post");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-4">
        <Button variant="outline" size="icon" asChild>
          <Link href="/dashboard/blogs">
            <ArrowLeft className="h-4 w-4" />
          </Link>
        </Button>
        <h1 className="text-3xl font-bold tracking-tight">New Post</h1>
      </div>

      <BlogForm
        categories={categories}
        submitting={submitting}
        submitLabel="Create Post"
        onSubmit={handleSubmit}
      />
    </div>
  );
}
