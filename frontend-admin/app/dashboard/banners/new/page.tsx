"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import * as z from "zod";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { apiClient } from "@/lib/api/client";
import { toast } from "react-hot-toast";
import { ArrowLeft, Save, Upload, X } from "lucide-react";

const bannerSchema = z
  .object({
    title: z.string().min(2, "Title must be at least 2 characters"),
    titleAr: z.string().optional(),
    description: z.string().optional(),
    descriptionAr: z.string().optional(),
    image: z.string().optional(),
    link: z.string().url("Invalid URL").optional().or(z.literal("")),
    order: z.number().int().min(0).optional(),
    isActive: z.boolean(),
  })
  .refine(
    (data) => {
      // Image will be validated in onSubmit by checking imageFile
      return true;
    },
    {
      message: "Image is required",
      path: ["image"],
    }
  );

type BannerFormData = z.infer<typeof bannerSchema>;

const MAX_FILE_SIZE = 5 * 1024 * 1024; // 5MB
const ACCEPTED_IMAGE_TYPES = [
  "image/jpeg",
  "image/jpg",
  "image/png",
  "image/webp",
];

export default function NewBannerPage() {
  const router = useRouter();
  const [saving, setSaving] = useState(false);
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [imagePreview, setImagePreview] = useState<string | null>(null);
  const [uploadingImage, setUploadingImage] = useState(false);

  const {
    register,
    handleSubmit,
    setValue,
    watch,
    formState: { errors },
  } = useForm<BannerFormData>({
    resolver: zodResolver(bannerSchema),
    defaultValues: {
      isActive: true,
      order: 0,
    },
  });

  const isActive = watch("isActive");

  const handleImageChange = (e: React.ChangeEvent<HTMLInputElement>) => {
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

    setImageFile(file);
    setImagePreview(URL.createObjectURL(file));
    // Set a temporary value to pass validation
    setValue("image", file.name, { shouldValidate: true });
  };

  const removeImage = () => {
    setImageFile(null);
    setImagePreview(null);
    setValue("image", "");
  };

  const onSubmit = async (data: BannerFormData) => {
    // Validate that an image is selected
    if (!imageFile && !data.image) {
      toast.error("Please select an image");
      return;
    }

    setSaving(true);
    try {
      let imageUrl: string = "";

      // Upload image if a new file is selected
      if (imageFile) {
        setUploadingImage(true);
        try {
          const uploadResult = await apiClient.uploadImage(imageFile);
          imageUrl = uploadResult?.url || uploadResult;
        } catch (uploadError) {
          console.error("Failed to upload image:", uploadError);
          toast.error("Failed to upload image");
          setUploadingImage(false);
          setSaving(false);
          return;
        } finally {
          setUploadingImage(false);
        }
      } else if (data.image) {
        // Use existing image URL if provided
        imageUrl = data.image;
      }

      if (!imageUrl) {
        toast.error("Please select an image");
        setSaving(false);
        return;
      }

      await apiClient.createBanner({
        title: data.title,
        titleAr: data.titleAr,
        description: data.description,
        descriptionAr: data.descriptionAr,
        image: imageUrl,
        link: data.link || undefined,
        order: data.order,
        isActive: data.isActive,
      });
      toast.success("Banner created successfully");
      router.push("/dashboard/banners");
    } catch (error: any) {
      const message =
        error.response?.data?.message ||
        error.message ||
        "Failed to create banner";
      toast.error(message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-4">
        <Button variant="outline" size="icon" asChild>
          <Link href="/dashboard/banners">
            <ArrowLeft className="h-4 w-4" />
          </Link>
        </Button>
        <div>
          <h1 className="text-3xl md:text-4xl font-bold tracking-tight">
            New Banner
          </h1>
          <p className="text-muted-foreground mt-1">
            Create a new homepage banner
          </p>
        </div>
      </div>

      <form onSubmit={handleSubmit(onSubmit)}>
        <div className="grid gap-6 md:grid-cols-2">
          <Card>
            <CardHeader>
              <CardTitle>Banner Information</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="title">Title *</Label>
                <Input
                  id="title"
                  {...register("title")}
                  placeholder="Banner title"
                />
                {errors.title && (
                  <p className="text-sm text-destructive">
                    {errors.title.message}
                  </p>
                )}
              </div>

              <div className="space-y-2">
                <Label htmlFor="titleAr">Title (Arabic)</Label>
                <Input
                  id="titleAr"
                  {...register("titleAr")}
                  placeholder="عنوان البانر"
                />
                {errors.titleAr && (
                  <p className="text-sm text-destructive">
                    {errors.titleAr.message}
                  </p>
                )}
              </div>

              <div className="space-y-2">
                <Label htmlFor="description">Description</Label>
                <Textarea
                  id="description"
                  {...register("description")}
                  placeholder="Banner description"
                  rows={3}
                />
                {errors.description && (
                  <p className="text-sm text-destructive">
                    {errors.description.message}
                  </p>
                )}
              </div>

              <div className="space-y-2">
                <Label htmlFor="descriptionAr">Description (Arabic)</Label>
                <Textarea
                  id="descriptionAr"
                  {...register("descriptionAr")}
                  placeholder="وصف البانر"
                  rows={3}
                />
                {errors.descriptionAr && (
                  <p className="text-sm text-destructive">
                    {errors.descriptionAr.message}
                  </p>
                )}
              </div>

              <div className="space-y-2">
                <Label htmlFor="link">Link URL</Label>
                <Input
                  id="link"
                  type="url"
                  {...register("link")}
                  placeholder="https://example.com"
                />
                {errors.link && (
                  <p className="text-sm text-destructive">
                    {errors.link.message}
                  </p>
                )}
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label htmlFor="order">Display Order</Label>
                  <Input
                    id="order"
                    type="number"
                    {...register("order", { valueAsNumber: true })}
                    placeholder="0"
                    min={0}
                  />
                  {errors.order && (
                    <p className="text-sm text-destructive">
                      {errors.order.message}
                    </p>
                  )}
                </div>

                <div className="space-y-2">
                  <Label>Status</Label>
                  <div className="flex items-center space-x-2 pt-2">
                    <Checkbox
                      id="isActive"
                      checked={isActive}
                      onCheckedChange={(checked) =>
                        setValue("isActive", checked === true)
                      }
                    />
                    <Label
                      htmlFor="isActive"
                      className="font-normal cursor-pointer"
                    >
                      Active
                    </Label>
                  </div>
                </div>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Banner Image</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="image">Image *</Label>
                <div className="flex items-center gap-2">
                  <Input
                    id="image"
                    type="file"
                    accept="image/jpeg,image/jpg,image/png,image/webp"
                    onChange={handleImageChange}
                    className="cursor-pointer"
                  />
                  {imagePreview && (
                    <Button
                      type="button"
                      variant="outline"
                      size="icon"
                      onClick={removeImage}
                    >
                      <X className="h-4 w-4" />
                    </Button>
                  )}
                </div>
                {errors.image && (
                  <p className="text-sm text-destructive">
                    {errors.image.message}
                  </p>
                )}
              </div>

              {imagePreview && (
                <div className="relative w-full h-64 rounded-lg overflow-hidden border-2 border-border">
                  <img
                    src={imagePreview}
                    alt="Preview"
                    className="w-full h-full object-cover"
                  />
                </div>
              )}

              {!imagePreview && !imageFile && (
                <div className="flex items-center justify-center w-full h-64 rounded-lg border-2 border-dashed border-border bg-muted/50">
                  <div className="text-center">
                    <Upload className="h-12 w-12 text-muted-foreground mx-auto mb-2" />
                    <p className="text-sm text-muted-foreground">
                      No image selected
                    </p>
                  </div>
                </div>
              )}
            </CardContent>
          </Card>
        </div>

        <div className="flex items-center justify-end gap-4 mt-6">
          <Button type="button" variant="outline" asChild>
            <Link href="/dashboard/banners">Cancel</Link>
          </Button>
          <Button type="submit" disabled={saving || uploadingImage}>
            {saving || uploadingImage ? (
              <>
                <Save className="h-4 w-4 mr-2 animate-spin" />
                {uploadingImage ? "Uploading..." : "Saving..."}
              </>
            ) : (
              <>
                <Save className="h-4 w-4 mr-2" />
                Create Banner
              </>
            )}
          </Button>
        </div>
      </form>
    </div>
  );
}
