"use client";

import { useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { RichTextEditor } from "@/components/editor/RichTextEditor";
import { apiClient } from "@/lib/api/client";
import { toast } from "react-hot-toast";
import { Upload, X, ChevronDown } from "lucide-react";
import type { BlogPost, BlogCategory } from "@/lib/types";

const MAX_FILE_SIZE = 5 * 1024 * 1024;
const ACCEPTED_IMAGE_TYPES = ["image/jpeg", "image/jpg", "image/png", "image/webp"];

/** Treat empty / whitespace-only editor HTML as no content. */
function isEmptyHtml(html: string): boolean {
  return !html || html.replace(/<[^>]*>/g, "").trim() === "";
}

function fullImageUrl(path?: string | null) {
  if (!path) return null;
  if (path.startsWith("http")) return path;
  const base = process.env.NEXT_PUBLIC_API_URL || "http://localhost:4422";
  return base.replace("/api/v1", "") + path;
}

interface BlogFormValues {
  title: string;
  titleAr?: string;
  slug?: string;
  excerpt?: string;
  excerptAr?: string;
  author?: string;
  categoryId?: string;
  isFeatured: boolean;
  status: "DRAFT" | "PUBLISHED";
  publishedAt?: string;
  metaTitle?: string;
  metaTitleAr?: string;
  metaDescription?: string;
  metaDescriptionAr?: string;
}

interface BlogFormProps {
  initial?: BlogPost;
  categories: BlogCategory[];
  submitting: boolean;
  submitLabel: string;
  onSubmit: (payload: Record<string, unknown>) => Promise<void>;
}

export function BlogForm({ initial, categories, submitting, submitLabel, onSubmit }: BlogFormProps) {
  const [content, setContent] = useState(initial?.content || "");
  const [contentAr, setContentAr] = useState(initial?.contentAr || "");
  const [coverFile, setCoverFile] = useState<File | null>(null);
  const [coverPreview, setCoverPreview] = useState<string | null>(fullImageUrl(initial?.coverImage));
  const [coverImage, setCoverImage] = useState<string | null>(initial?.coverImage ?? null);
  const [seoOpen, setSeoOpen] = useState(false);

  const {
    register,
    handleSubmit,
    setValue,
    watch,
    formState: { errors },
  } = useForm<BlogFormValues>({
    defaultValues: {
      title: initial?.title ?? "",
      titleAr: initial?.titleAr ?? "",
      slug: initial?.slug ?? "",
      excerpt: initial?.excerpt ?? "",
      excerptAr: initial?.excerptAr ?? "",
      author: initial?.author ?? "",
      categoryId: initial?.categoryId ?? "",
      isFeatured: initial?.isFeatured ?? false,
      status: initial?.status ?? "DRAFT",
      publishedAt: initial?.publishedAt ? initial.publishedAt.slice(0, 10) : "",
      metaTitle: initial?.metaTitle ?? "",
      metaTitleAr: initial?.metaTitleAr ?? "",
      metaDescription: initial?.metaDescription ?? "",
      metaDescriptionAr: initial?.metaDescriptionAr ?? "",
    },
  });

  const isFeatured = watch("isFeatured");
  const status = watch("status");

  useEffect(() => {
    return () => {
      if (coverPreview && coverPreview.startsWith("blob:")) URL.revokeObjectURL(coverPreview);
    };
  }, [coverPreview]);

  const handleCoverChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!ACCEPTED_IMAGE_TYPES.includes(file.type)) {
      toast.error("Only JPG, PNG, and WebP images are allowed.");
      return;
    }
    if (file.size > MAX_FILE_SIZE) {
      toast.error("Image size must be less than 5MB.");
      return;
    }
    setCoverFile(file);
    setCoverPreview(URL.createObjectURL(file));
  };

  const removeCover = () => {
    setCoverFile(null);
    setCoverPreview(null);
    setCoverImage(null);
  };

  const submit = async (values: BlogFormValues) => {
    if (isEmptyHtml(content)) {
      toast.error("English content is required");
      return;
    }

    let coverUrl = coverImage ?? undefined;
    if (coverFile) {
      try {
        const res = await apiClient.uploadImage(coverFile);
        coverUrl = res?.url || res;
      } catch {
        toast.error("Failed to upload cover image");
        return;
      }
    }

    const blank = (v?: string) => (v && v.trim() !== "" ? v.trim() : undefined);

    const payload: Record<string, unknown> = {
      title: values.title.trim(),
      titleAr: blank(values.titleAr),
      slug: blank(values.slug),
      excerpt: blank(values.excerpt),
      excerptAr: blank(values.excerptAr),
      content,
      contentAr: isEmptyHtml(contentAr) ? undefined : contentAr,
      coverImage: coverUrl ?? null,
      author: blank(values.author),
      categoryId: blank(values.categoryId) ?? null,
      isFeatured: values.isFeatured,
      status: values.status,
      publishedAt: blank(values.publishedAt)
        ? new Date(values.publishedAt as string).toISOString()
        : undefined,
      metaTitle: blank(values.metaTitle),
      metaTitleAr: blank(values.metaTitleAr),
      metaDescription: blank(values.metaDescription),
      metaDescriptionAr: blank(values.metaDescriptionAr),
    };

    await onSubmit(payload);
  };

  return (
    <form onSubmit={handleSubmit(submit)} className="grid gap-6 lg:grid-cols-3">
      {/* Main column */}
      <div className="space-y-6 lg:col-span-2">
        <Card>
          <CardHeader>
            <CardTitle>Content</CardTitle>
          </CardHeader>
          <CardContent>
            <Tabs defaultValue="en">
              <TabsList>
                <TabsTrigger value="en">English</TabsTrigger>
                <TabsTrigger value="ar">العربية</TabsTrigger>
              </TabsList>

              <TabsContent value="en" className="space-y-4 pt-4">
                <div className="space-y-2">
                  <Label htmlFor="title">Title *</Label>
                  <Input id="title" {...register("title", { required: "Title is required" })} placeholder="Post title" />
                  {errors.title && <p className="text-sm text-destructive">{errors.title.message}</p>}
                </div>
                <div className="space-y-2">
                  <Label htmlFor="excerpt">Excerpt</Label>
                  <Textarea id="excerpt" rows={2} {...register("excerpt")} placeholder="Short summary shown on cards" />
                </div>
                <div className="space-y-2">
                  <Label>Body *</Label>
                  <RichTextEditor value={content} onChange={setContent} dir="ltr" />
                </div>
              </TabsContent>

              <TabsContent value="ar" className="space-y-4 pt-4" dir="rtl">
                <div className="space-y-2">
                  <Label htmlFor="titleAr">العنوان</Label>
                  <Input id="titleAr" {...register("titleAr")} placeholder="عنوان المقال" dir="rtl" />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="excerptAr">المقتطف</Label>
                  <Textarea id="excerptAr" rows={2} {...register("excerptAr")} placeholder="ملخص قصير" dir="rtl" />
                </div>
                <div className="space-y-2">
                  <Label>المحتوى</Label>
                  <RichTextEditor value={contentAr} onChange={setContentAr} dir="rtl" />
                </div>
              </TabsContent>
            </Tabs>
          </CardContent>
        </Card>

        {/* SEO */}
        <Card>
          <CardHeader className="cursor-pointer" onClick={() => setSeoOpen((v) => !v)}>
            <CardTitle className="flex items-center justify-between text-base">
              SEO (optional)
              <ChevronDown className={`h-4 w-4 transition-transform ${seoOpen ? "rotate-180" : ""}`} />
            </CardTitle>
          </CardHeader>
          {seoOpen && (
            <CardContent className="space-y-4">
              <div className="grid gap-4 md:grid-cols-2">
                <div className="space-y-2">
                  <Label htmlFor="metaTitle">Meta title</Label>
                  <Input id="metaTitle" {...register("metaTitle")} />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="metaTitleAr">Meta title (Arabic)</Label>
                  <Input id="metaTitleAr" {...register("metaTitleAr")} dir="rtl" />
                </div>
              </div>
              <div className="grid gap-4 md:grid-cols-2">
                <div className="space-y-2">
                  <Label htmlFor="metaDescription">Meta description</Label>
                  <Textarea id="metaDescription" rows={2} {...register("metaDescription")} />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="metaDescriptionAr">Meta description (Arabic)</Label>
                  <Textarea id="metaDescriptionAr" rows={2} {...register("metaDescriptionAr")} dir="rtl" />
                </div>
              </div>
            </CardContent>
          )}
        </Card>
      </div>

      {/* Sidebar column */}
      <div className="space-y-6">
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Publish</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="status">Status</Label>
              <select
                id="status"
                {...register("status")}
                className="flex h-9 w-full rounded-md border border-input bg-transparent px-3 py-1 text-sm shadow-sm"
              >
                <option value="DRAFT">Draft</option>
                <option value="PUBLISHED">Published</option>
              </select>
            </div>
            {status === "PUBLISHED" && (
              <div className="space-y-2">
                <Label htmlFor="publishedAt">Publish date</Label>
                <Input id="publishedAt" type="date" {...register("publishedAt")} />
                <p className="text-xs text-muted-foreground">Leave empty to use today.</p>
              </div>
            )}
            <div className="flex items-center gap-2">
              <Checkbox
                id="isFeatured"
                checked={isFeatured}
                onCheckedChange={(c) => setValue("isFeatured", c === true)}
              />
              <Label htmlFor="isFeatured" className="cursor-pointer">Featured</Label>
            </div>
            <Button type="submit" className="w-full" disabled={submitting}>
              {submitting ? "Saving…" : submitLabel}
            </Button>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">Cover image</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            {coverPreview ? (
              <div className="relative">
                <img src={coverPreview} alt="cover" className="w-full rounded-md object-cover" />
                <Button type="button" variant="outline" size="icon" className="absolute top-2 right-2" onClick={removeCover}>
                  <X className="h-4 w-4" />
                </Button>
              </div>
            ) : (
              <label className="flex flex-col items-center justify-center gap-2 rounded-md border border-dashed border-input py-8 text-sm text-muted-foreground cursor-pointer hover:bg-muted/40">
                <Upload className="h-5 w-5" />
                Upload cover image
                <input type="file" accept="image/*" className="hidden" onChange={handleCoverChange} />
              </label>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">Details</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="categoryId">Category</Label>
              <select
                id="categoryId"
                {...register("categoryId")}
                className="flex h-9 w-full rounded-md border border-input bg-transparent px-3 py-1 text-sm shadow-sm"
              >
                <option value="">— None —</option>
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>{c.name}</option>
                ))}
              </select>
            </div>
            <div className="space-y-2">
              <Label htmlFor="author">Author</Label>
              <Input id="author" {...register("author")} placeholder="Byline" />
            </div>
            <div className="space-y-2">
              <Label htmlFor="slug">Slug</Label>
              <Input id="slug" {...register("slug")} placeholder="auto-generated from title" />
            </div>
          </CardContent>
        </Card>
      </div>
    </form>
  );
}
