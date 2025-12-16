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

type BlogFormInitialData = {
  id?: string;
  title?: string;
  slug?: string;
  excerpt?: string;
  content?: string;
  featuredImage?: string;
  author?: string;
  tags?: string[];
  published?: boolean;
  seoTitle?: string;
  seoDescription?: string;
  seoKeywords?: string;
};

export type BlogFormPayload = {
  title: string;
  slug: string;
  content: string;
  excerpt?: string;
  featuredImage?: string;
  author?: string;
  tags?: string[];
  published?: boolean;
  seoTitle?: string;
  seoDescription?: string;
  seoKeywords?: string;
};

type BlogFormState = {
  title: string;
  slug: string;
  excerpt: string;
  content: string;
  featuredImage: string;
  author: string;
  tags: string;
  published: boolean;
  seoTitle: string;
  seoDescription: string;
  seoKeywords: string;
};

interface BlogFormProps {
  post?: BlogFormInitialData;
  onSubmit: (
    data: BlogFormPayload
  ) => Promise<void>;
  onCancel: () => void;
}

export default function BlogForm({ post, onSubmit, onCancel }: BlogFormProps) {
  const { toast } = useToast();
  const [loading, setLoading] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [imagePreview, setImagePreview] = useState<string | null>(post?.featuredImage || null);
  const [formData, setFormData] = useState<BlogFormState>({
    title: post?.title ?? '',
    slug: post?.slug ?? '',
    excerpt: post?.excerpt ?? '',
    content: post?.content ?? '',
    featuredImage: post?.featuredImage ?? '',
    author: post?.author ?? '',
    tags: (post?.tags ?? []).join(', '),
    published: post?.published ?? false,
    seoTitle: post?.seoTitle ?? '',
    seoDescription: post?.seoDescription ?? '',
    seoKeywords: post?.seoKeywords ?? '',
  });

  const generateSlug = () => {
    const slug = formData.title
      .toLowerCase()
      .replace(/[^a-z0-9\s-]/g, '')
      .replace(/\s+/g, '-')
      .replace(/-+/g, '-')
      .replace(/^-+|-+$/g, '');
    setFormData((prev: BlogFormState) => ({ ...prev, slug }));
  };

  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setUploading(true);
    try {
      const formDataToSend = new FormData();
      formDataToSend.append('file', file);

      const response = await fetch('/api/cms/blog/upload-image', {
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
      setFormData({ ...formData, featuredImage: data.url });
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

  const handleChange = <Field extends keyof BlogFormState>(
    field: Field,
    value: BlogFormState[Field]
  ) => {
    setFormData((prev: BlogFormState) => ({
      ...prev,
      [field]: value,
    }));
  };

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();

    if (formData.title.length < 3) {
      toast({
        title: 'Validation Error',
        description: 'Title must be at least 3 characters long',
        variant: 'destructive',
      });
      return;
    }

    if (formData.content.length < 10) {
      toast({
        title: 'Validation Error',
        description: 'Content must be at least 10 characters long',
        variant: 'destructive',
      });
      return;
    }

    setLoading(true);
    try {
      const normalizedTags = formData.tags
        .split(',')
        .map((tag: string) => tag.trim())
        .filter((tag: string) => tag.length > 0);

      await onSubmit({
        title: formData.title.trim(),
        slug: formData.slug.trim().toLowerCase().replace(/[^a-z0-9-]/g, '').replace(/-+/g, '-').replace(/^-+|-+$/g, ''),
        content: formData.content,
        excerpt: formData.excerpt.trim() || undefined,
        featuredImage: formData.featuredImage.trim() || undefined,
        author: formData.author.trim() || undefined,
        tags: normalizedTags.length > 0 ? normalizedTags : undefined,
        published: formData.published,
        seoTitle: formData.seoTitle.trim() || undefined,
        seoDescription: formData.seoDescription.trim() || undefined,
        seoKeywords: formData.seoKeywords.trim() || undefined,
      });
    } finally {
      setLoading(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-6">
      <div>
        <Label htmlFor="title">Title</Label>
        <Input
          id="title"
          value={formData.title}
          onChange={(e: ChangeEvent<HTMLInputElement>) =>
            handleChange('title', e.target.value)
          }
          placeholder="e.g., How to Choose the Right Elevator"
          required
        />
      </div>

      <div>
        <Label htmlFor="slug">Slug (URL-friendly)</Label>
        <div className="flex gap-2">
          <Input
            id="slug"
            value={formData.slug}
            onChange={(e: ChangeEvent<HTMLInputElement>) =>
              handleChange('slug', e.target.value)
            }
            placeholder="how-to-choose-right-elevator"
            required
          />
          <Button
            type="button"
            variant="outline"
            onClick={generateSlug}
            disabled={!formData.title}
          >
            Generate
          </Button>
        </div>
      </div>

      <div>
        <Label htmlFor="excerpt">Excerpt</Label>
        <Textarea
          id="excerpt"
          value={formData.excerpt}
          onChange={(e: ChangeEvent<HTMLTextAreaElement>) =>
            handleChange('excerpt', e.target.value)
          }
          placeholder="Brief summary (optional)"
          rows={3}
        />
      </div>

      <div>
        <Label htmlFor="content">Content</Label>
        <Textarea
          id="content"
          value={formData.content}
          onChange={(e: ChangeEvent<HTMLTextAreaElement>) =>
            handleChange('content', e.target.value)
          }
          placeholder="Full blog post content (supports HTML or markdown)"
          rows={8}
          required
        />
      </div>

      <div>
        <Label htmlFor="featuredImage">Featured Image *</Label>
        <div className="space-y-2">
          <Input
            id="featuredImage"
            type="file"
            accept="image/*"
            onChange={handleImageUpload}
            disabled={uploading}
          />
          {imagePreview && (
            <div className="relative w-full h-48">
              <Image
                src={imagePreview}
                alt="Blog featured image preview"
                fill
                className="object-cover rounded-lg"
              />
            </div>
          )}
          <p className="text-sm text-muted-foreground">
            {uploading ? 'Uploading...' : 'Upload a featured image (JPG, PNG)'}
          </p>
        </div>
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        <div>
          <Label htmlFor="author">Author</Label>
          <Input
            id="author"
            value={formData.author}
            onChange={(e: ChangeEvent<HTMLInputElement>) =>
              handleChange('author', e.target.value)
            }
            placeholder="Author name"
          />
        </div>

        <div>
          <Label htmlFor="tags">Tags</Label>
          <Input
            id="tags"
            value={formData.tags}
            onChange={(e: ChangeEvent<HTMLInputElement>) =>
              handleChange('tags', e.target.value)
            }
            placeholder="Comma separated tags"
          />
        </div>
      </div>

      <div className="grid gap-4 md:grid-cols-3">
        <div>
          <Label htmlFor="seoTitle">SEO Title</Label>
          <Input
            id="seoTitle"
            value={formData.seoTitle}
            onChange={(e: ChangeEvent<HTMLInputElement>) =>
              handleChange('seoTitle', e.target.value)
            }
            placeholder="Custom SEO title"
          />
        </div>
        <div>
          <Label htmlFor="seoDescription">SEO Description</Label>
          <Input
            id="seoDescription"
            value={formData.seoDescription}
            onChange={(e: ChangeEvent<HTMLInputElement>) =>
              handleChange('seoDescription', e.target.value)
            }
            placeholder="Short SEO description"
          />
        </div>
        <div>
          <Label htmlFor="seoKeywords">SEO Keywords</Label>
          <Input
            id="seoKeywords"
            value={formData.seoKeywords}
            onChange={(e: ChangeEvent<HTMLInputElement>) =>
              handleChange('seoKeywords', e.target.value)
            }
            placeholder="Comma separated keywords"
          />
        </div>
      </div>

      <div className="flex items-center gap-2">
        <Checkbox
          id="published"
          checked={formData.published}
          onCheckedChange={(checked) =>
            handleChange('published', Boolean(checked))
          }
        />
        <Label htmlFor="published" className="cursor-pointer">
          Publish immediately
        </Label>
      </div>

      <div className="flex gap-2 justify-end pt-6 border-t">
        <Button type="button" variant="outline" onClick={onCancel} disabled={loading}>
          Cancel
        </Button>
        <Button type="submit" disabled={loading}>
          {loading ? 'Saving...' : post ? 'Update Post' : 'Create Post'}
        </Button>
      </div>
    </form>
  );
}
