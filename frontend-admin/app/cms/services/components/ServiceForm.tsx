'use client';

import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Checkbox } from '@/components/ui/checkbox';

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

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    try {
      await onSubmit(formData);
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
        <Label htmlFor="image">Image URL</Label>
        <Input
          id="image"
          type="url"
          value={formData.image || ''}
          onChange={(e) => setFormData({ ...formData, image: e.target.value })}
          placeholder="https://example.com/image.jpg"
        />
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
