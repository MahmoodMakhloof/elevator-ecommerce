'use client';

import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Checkbox } from '@/components/ui/checkbox';
import { useToast } from '@/hooks/use-toast';
import Image from 'next/image';

interface Client {
  id?: string;
  name: string;
  logo: string;
  website?: string;
  active?: boolean;
  order?: number;
}

interface ClientFormProps {
  client?: Client;
  onSubmit: (data: any) => Promise<void>;
  onCancel: () => void;
}

export default function ClientForm({ client, onSubmit, onCancel }: ClientFormProps) {
  const { toast } = useToast();
  const [loading, setLoading] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [logoPreview, setLogoPreview] = useState<string | null>(client?.logo || null);
  const [formData, setFormData] = useState<Client>({
    name: client?.name || '',
    logo: client?.logo || '',
    website: client?.website || '',
    active: client?.active !== undefined ? client.active : true,
    order: client?.order || 0,
  });

  const handleLogoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setUploading(true);
    try {
      const formDataToSend = new FormData();
      formDataToSend.append('file', file);

      const response = await fetch('/api/cms/clients/upload-image', {
        method: 'POST',
        body: formDataToSend,
        headers: {
          Authorization: `Bearer ${localStorage.getItem('token')}`,
        },
      });

      if (!response.ok) {
        throw new Error('Failed to upload logo');
      }

      const data = await response.json();
      setFormData({ ...formData, logo: data.url });
      setLogoPreview(data.url);
      toast({
        title: 'Success',
        description: 'Logo uploaded successfully',
      });
    } catch (error) {
      toast({
        title: 'Error',
        description: 'Failed to upload logo',
        variant: 'destructive',
      });
    } finally {
      setUploading(false);
    }
  };

  const handleChange = (field: string, value: any) => {
    setFormData((prev) => ({
      ...prev,
      [field]: value,
    }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    try {
      const payload: any = {
        name: formData.name.trim(),
        isActive: formData.active,
      };
      if (formData.logo?.trim()) payload.logo = formData.logo.trim();
      if (formData.website?.trim()) payload.website = formData.website.trim();
      
      await onSubmit(payload);
    } finally {
      setLoading(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-6">
      {/* Name */}
      <div>
        <Label htmlFor="name">Client Name</Label>
        <Input
          id="name"
          value={formData.name}
          onChange={(e) => handleChange('name', e.target.value)}
          placeholder="e.g., ABC Building Services"
          required
        />
      </div>

      {/* Logo */}
      <div>
        <Label htmlFor="logo">Client Logo *</Label>
        <div className="space-y-2">
          <Input
            id="logo"
            type="file"
            accept="image/*"
            onChange={handleLogoUpload}
            disabled={uploading}
          />
          {logoPreview && (
            <div className="relative w-full h-24">
              <Image
                src={logoPreview}
                alt="Client logo preview"
                fill
                className="object-contain rounded"
              />
            </div>
          )}
          <p className="text-sm text-muted-foreground">
            {uploading ? 'Uploading...' : 'Upload client logo (JPG, PNG)'}
          </p>
        </div>
      </div>

      {/* Website */}
      <div>
        <Label htmlFor="website">Website (optional)</Label>
        <Input
          id="website"
          value={formData.website}
          onChange={(e) => handleChange('website', e.target.value)}
          placeholder="https://example.com"
          type="url"
        />
      </div>

      {/* Display Order */}
      <div>
        <Label htmlFor="order">Display Order</Label>
        <Input
          id="order"
          type="number"
          value={formData.order}
          onChange={(e) => handleChange('order', parseInt(e.target.value) || 0)}
          placeholder="0"
          min="0"
        />
        <p className="text-xs text-muted-foreground mt-1">
          Lower numbers appear first
        </p>
      </div>

      {/* Active Toggle */}
      <div className="flex items-center gap-2">
        <Checkbox
          id="active"
          checked={formData.active}
          onCheckedChange={(checked) =>
            handleChange('active', checked)
          }
        />
        <Label htmlFor="active" className="cursor-pointer">
          Display this client (visible on website)
        </Label>
      </div>

      {/* Form Actions */}
      <div className="flex gap-2 justify-end pt-6 border-t">
        <Button type="button" variant="outline" onClick={onCancel} disabled={loading}>
          Cancel
        </Button>
        <Button type="submit" disabled={loading}>
          {loading ? 'Saving...' : client ? 'Update Client' : 'Add Client'}
        </Button>
      </div>
    </form>
  );
}
