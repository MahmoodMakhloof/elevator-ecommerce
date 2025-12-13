'use client';

import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Checkbox } from '@/components/ui/checkbox';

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
  const [loading, setLoading] = useState(false);
  const [formData, setFormData] = useState<Client>({
    name: client?.name || '',
    logo: client?.logo || '',
    website: client?.website || '',
    active: client?.active !== undefined ? client.active : true,
    order: client?.order || 0,
  });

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

      {/* Logo URL */}
      <div>
        <Label htmlFor="logo">Logo URL</Label>
        <Input
          id="logo"
          value={formData.logo}
          onChange={(e) => handleChange('logo', e.target.value)}
          placeholder="https://example.com/logo.png"
          type="url"
          required
        />
        {formData.logo && (
          <div className="mt-2">
            <p className="text-sm text-muted-foreground mb-2">Preview:</p>
            <img
              src={formData.logo}
              alt="Logo preview"
              className="h-12 w-auto max-w-xs object-cover rounded border"
              onError={(e) => {
                e.currentTarget.src = 'data:image/svg+xml,%3Csvg xmlns="http://www.w3.org/2000/svg" width="100" height="50"%3E%3Crect fill="%23f0f0f0" width="100" height="50"/%3E%3Ctext x="50" y="25" text-anchor="middle" dy=".3em" font-size="12" fill="%23999"%3EInvalid URL%3C/text%3E%3C/svg%3E';
              }}
            />
          </div>
        )}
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
