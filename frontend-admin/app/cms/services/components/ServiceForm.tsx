'use client';

import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Checkbox } from '@/components/ui/checkbox';
import { useToast } from '@/hooks/use-toast';
import { apiClient } from '@/lib/api/client';
import Image from 'next/image';

export interface ServiceFormPayload {
  title: string;
  slug?: string;
  description: string;
  shortDescription?: string;
  icon?: string;
  image?: string;
  isActive?: boolean;
}

interface ServiceFormProps {
  service?: {
    id: string;
    title: string;
    slug?: string;
    description: string;
    shortDescription?: string;
    icon?: string;
    image?: string;
    isActive: boolean;
  };
  onSubmit: (data: ServiceFormPayload) => Promise<void>;
  onCancel: () => void;
}

export default function ServiceForm({ service, onSubmit, onCancel }: ServiceFormProps) {
  const { toast } = useToast();
  const [formData, setFormData] = useState<ServiceFormPayload>({
    title: service?.title || '',
    slug: service?.slug || '',
    description: service?.description || '',
    shortDescription: service?.shortDescription || '',
    icon: service?.icon || '',
    image: service?.image || '',
    isActive: service?.isActive ?? true,
  });
  const [loading, setLoading] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [imagePreview, setImagePreview] = useState<string | null>(service?.image || null);

  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setUploading(true);
    try {
      const formDataToSend = new FormData();
      formDataToSend.append('file', file);

      const response = await fetch('/api/cms/services/upload-image', {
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

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (formData.title.length < 3) {
      toast({
        title: 'Validation Error',
        description: 'Title must be at least 3 characters long',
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
      // Filter out empty strings for optional fields to avoid validation errors
      const payload: ServiceFormPayload = {
        title: formData.title,
        description: formData.description,
      };
      
      // Only include optional fields if they have values
      if (formData.slug) payload.slug = formData.slug;
      if (formData.shortDescription) payload.shortDescription = formData.shortDescription;
      if (formData.icon) payload.icon = formData.icon;
      if (formData.image) payload.image = formData.image;
      if (formData.isActive !== undefined) payload.isActive = formData.isActive;
      
      await onSubmit(payload);
    } finally {
      setLoading(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div className="space-y-2">
        <Label htmlFor="title">Title (English) *</Label>
        <Input
          id="title"
          value={formData.title}
          onChange={(e) => setFormData({ ...formData, title: e.target.value })}
          required
          placeholder="Spare Parts Supply"
        />
      </div>

      <div className="space-y-2">
        <Label htmlFor="slug">Slug (Auto-generated or custom)</Label>
        <Input
          id="slug"
          value={formData.slug || ''}
          onChange={(e) => setFormData({ ...formData, slug: e.target.value })}
          placeholder="spare-parts-supply"
        />
      </div>

      <div className="space-y-2">
        <Label htmlFor="description">Description (English) *</Label>
        <Textarea
          id="description"
          value={formData.description}
          onChange={(e) => setFormData({ ...formData, description: e.target.value })}
          required
          rows={3}
          placeholder="Professional supply of elevator spare parts..."
        />
      </div>

      <div className="space-y-2">
        <Label htmlFor="shortDescription">Short Description</Label>
        <Input
          id="shortDescription"
          value={formData.shortDescription || ''}
          onChange={(e) => setFormData({ ...formData, shortDescription: e.target.value })}
          placeholder="Brief summary for listings..."
        />
      </div>

      <div className="space-y-2">
        <Label htmlFor="icon">Icon (Emoji or Unicode)</Label>
        <Input
          id="icon"
          value={formData.icon || ''}
          onChange={(e) => setFormData({ ...formData, icon: e.target.value })}
          placeholder="🔧"
          maxLength={2}
        />
        <p className="text-sm text-muted-foreground">
          Enter an emoji or leave blank
        </p>
      </div>

      <div className="space-y-2">
        <Label htmlFor="image">Service Image *</Label>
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
                alt="Service image preview"
                fill
                className="object-cover rounded-lg"
              />
            </div>
          )}
          <p className="text-sm text-muted-foreground">
            {uploading ? 'Uploading...' : 'Upload a service image (JPG, PNG)'}
          </p>
        </div>
      </div>

      <div className="flex items-center space-x-2">
        <Checkbox
          id="isActive"
          checked={formData.isActive}
          onCheckedChange={(checked) =>
            setFormData({ ...formData, isActive: checked as boolean })
          }
        />
        <Label htmlFor="isActive" className="font-normal">
          Active (visible on landing page)
        </Label>
      </div>

      <div className="flex gap-2 justify-end">
        <Button type="button" variant="outline" onClick={onCancel} disabled={loading}>
          Cancel
        </Button>
        <Button type="submit" disabled={loading}>
          {loading ? 'Saving...' : service ? 'Update' : 'Create'}
        </Button>
      </div>
    </form>
  );
}
