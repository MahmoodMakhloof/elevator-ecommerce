'use client';

import { useState } from 'react';
import type { ChangeEvent, FormEvent } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Checkbox } from '@/components/ui/checkbox';
import { useToast } from '@/hooks/use-toast';
import Image from 'next/image';

type PortfolioFormInitialData = {
  id?: string;
  title?: string;
  slug?: string;
  description?: string;
  shortDescription?: string;
  location?: string;
  image?: string;
  order?: number;
  isActive?: boolean;
  elevatorType?: string;
  seoTitle?: string;
  seoDescription?: string;
};

type PortfolioFormValues = {
  title: string;
  slug: string;
  description: string;
  shortDescription: string;
  location: string;
  image: string;
  order: number;
  isActive: boolean;
  elevatorType: string;
  seoTitle: string;
  seoDescription: string;
};

export type PortfolioFormPayload = {
  title: string;
  slug: string;
  description: string;
  shortDescription?: string;
  location?: string;
  image?: string;
  order?: number;
  isActive?: boolean;
  elevatorType?: string;
  seoTitle?: string;
  seoDescription?: string;
};

interface PortfolioFormProps {
  item?: PortfolioFormInitialData;
  onSubmit: (data: PortfolioFormPayload) => Promise<void>;
  onCancel: () => void;
}

export default function PortfolioForm({
  item,
  onSubmit,
  onCancel,
}: PortfolioFormProps) {
  const { toast } = useToast();
  const [loading, setLoading] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [imagePreview, setImagePreview] = useState<string | null>(item?.image || null);
  const [formData, setFormData] = useState<PortfolioFormValues>({
    title: item?.title ?? '',
    slug: item?.slug ?? '',
    description: item?.description ?? '',
    shortDescription: item?.shortDescription ?? '',
    location: item?.location ?? '',
    image: item?.image ?? '',
    order: item?.order ?? 0,
    isActive: item?.isActive ?? true,
    elevatorType: item?.elevatorType ?? '',
    seoTitle: item?.seoTitle ?? '',
    seoDescription: item?.seoDescription ?? '',
  });

  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setUploading(true);
    try {
      const formDataToSend = new FormData();
      formDataToSend.append('file', file);

      const response = await fetch('/api/cms/portfolio/upload-image', {
        method: 'POST',
        body: formDataToSend,
        headers: {
          Authorization: `Bearer ${localStorage.getItem('token')}`,
        },
      });

      if (!response.ok) {
        throw new Error('Failed to upload image');
      }

      const data = await response.json();
      setFormData({ ...formData, image: data.url });
      setImagePreview(data.url);
      toast({
        title: 'Success',
        description: 'Image uploaded successfully',
      });
    } catch (error) {
      toast({
        title: 'Error',
        description: 'Failed to upload image',
        variant: 'destructive',
      });
    } finally {
      setUploading(false);
    }
  };

  const handleChange = (
    e: ChangeEvent<HTMLInputElement | HTMLTextAreaElement>
  ) => {
    const { name, value } = e.target;
    setFormData((prev: PortfolioFormValues) => ({
      ...prev,
      [name]: name === 'order' ? parseInt(value, 10) : value,
    }));
  };

  const handleCheckboxChange = (checked: boolean) => {
    setFormData((prev: PortfolioFormValues) => ({
      ...prev,
      isActive: checked,
    }));
  };

  const generateSlug = () => {
    const slug = formData.title
      .toLowerCase()
      .replace(/[^\w\s-]/g, '')
      .replace(/\s+/g, '-')
      .replace(/-+/g, '-');
    setFormData((prev: PortfolioFormValues) => ({
      ...prev,
      slug,
    }));
  };

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();

    if (!formData.title.trim()) {
      toast({
        title: 'Error',
        description: 'Title is required',
        variant: 'destructive',
      });
      return;
    }

    if (formData.title.length < 3) {
      toast({
        title: 'Validation Error',
        description: 'Title must be at least 3 characters long',
        variant: 'destructive',
      });
      return;
    }

    if (!formData.slug.trim()) {
      toast({
        title: 'Error',
        description: 'Slug is required',
        variant: 'destructive',
      });
      return;
    }

    if (!formData.description.trim()) {
      toast({
        title: 'Error',
        description: 'Description is required',
        variant: 'destructive',
      });
      return;
    }

    if (formData.description.length < 10) {
      toast({
        title: 'Validation Error',
        description: 'Description must be at least 10 characters long',
        variant: 'destructive',
      });
      return;
    }

    setLoading(true);
    try {
      const payload: PortfolioFormPayload = {
        title: formData.title.trim(),
        slug: formData.slug.trim(),
        description: formData.description.trim(),
        shortDescription: formData.shortDescription.trim() || undefined,
        location: formData.location.trim() || undefined,
        image: formData.image.trim() || undefined,
        order: Number.isNaN(formData.order) ? undefined : formData.order,
        isActive: formData.isActive,
        elevatorType: formData.elevatorType.trim() || undefined,
        seoTitle: formData.seoTitle.trim() || undefined,
        seoDescription: formData.seoDescription.trim() || undefined,
      };

      await onSubmit(payload);
    } finally {
      setLoading(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-6">
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <div className="space-y-2">
          <Label htmlFor="title">Project Title *</Label>
          <Input
            id="title"
            name="title"
            value={formData.title}
            onChange={handleChange}
            placeholder="Project title"
            required
          />
        </div>

        <div className="space-y-2">
          <Label htmlFor="slug">Slug *</Label>
          <div className="flex gap-2">
            <Input
              id="slug"
              name="slug"
              value={formData.slug}
              onChange={handleChange}
              placeholder="project-slug"
              required
            />
            <Button
              type="button"
              variant="outline"
              onClick={generateSlug}
            >
              Generate
            </Button>
          </div>
        </div>
      </div>

      <div className="space-y-2">
        <Label htmlFor="description">Description *</Label>
        <Textarea
          id="description"
          name="description"
          value={formData.description}
          onChange={handleChange}
          placeholder="Project details"
          rows={4}
          required
        />
      </div>

      <div className="space-y-2">
        <Label htmlFor="shortDescription">Short Description</Label>
        <Textarea
          id="shortDescription"
          name="shortDescription"
          value={formData.shortDescription}
          onChange={handleChange}
          placeholder="Brief summary"
          rows={2}
        />
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <div className="space-y-2">
          <Label htmlFor="location">Location</Label>
          <Input
            id="location"
            name="location"
            value={formData.location}
            onChange={handleChange}
            placeholder="Project location"
          />
        </div>

        <div className="space-y-2">
          <Label htmlFor="elevatorType">Elevator Type</Label>
          <Input
            id="elevatorType"
            name="elevatorType"
            value={formData.elevatorType}
            onChange={handleChange}
            placeholder="Type of elevator"
          />
        </div>
      </div>

      <div className="space-y-2">
        <Label htmlFor="image">Main Image *</Label>
        <div className="space-y-2">
          <Input
            id="image"
            type="file"
            accept="image/*"
            onChange={handleImageUpload}
            disabled={uploading}
          />
          {imagePreview && (
            <div className="relative w-full h-48">
              <Image
                src={imagePreview}
                alt="Portfolio image preview"
                fill
                className="object-cover rounded-lg"
              />
            </div>
          )}
          <p className="text-sm text-muted-foreground">
            {uploading ? 'Uploading...' : 'Upload portfolio image (JPG, PNG)'}
          </p>
        </div>
      </div>

      <div className="border-t pt-6 space-y-4">
        <h3 className="font-semibold">SEO Settings</h3>
        <div className="space-y-2">
          <Label htmlFor="seoTitle">SEO Title</Label>
          <Input
            id="seoTitle"
            name="seoTitle"
            value={formData.seoTitle}
            onChange={handleChange}
            placeholder="SEO page title"
          />
        </div>

        <div className="space-y-2">
          <Label htmlFor="seoDescription">SEO Description</Label>
          <Textarea
            id="seoDescription"
            name="seoDescription"
            value={formData.seoDescription}
            onChange={handleChange}
            placeholder="SEO meta description"
            rows={2}
          />
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6 border-t pt-6">
        <div className="space-y-2">
          <Label htmlFor="order">Order</Label>
          <Input
            id="order"
            name="order"
            type="number"
            value={formData.order}
            onChange={handleChange}
            min="0"
          />
        </div>

        <div className="flex items-end">
          <div className="flex items-center space-x-2">
            <Checkbox
              id="isActive"
              checked={formData.isActive}
              onCheckedChange={handleCheckboxChange}
            />
            <Label htmlFor="isActive" className="cursor-pointer">
              Active
            </Label>
          </div>
        </div>
      </div>

      <div className="flex gap-2 justify-end border-t pt-6">
        <Button type="button" variant="outline" onClick={onCancel}>
          Cancel
        </Button>
        <Button type="submit" disabled={loading}>
          {loading ? 'Saving...' : item ? 'Update' : 'Create'}
        </Button>
      </div>
    </form>
  );
}
