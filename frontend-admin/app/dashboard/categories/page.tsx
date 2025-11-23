"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
import { Category } from "@/lib/types";
import { apiClient } from "@/lib/api/client";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Loader2, FolderTree, Plus, Edit, Trash2 } from "lucide-react";
import { toast } from "react-hot-toast";
import Image from "next/image";

export default function CategoriesPage() {
  const [categories, setCategories] = useState<Category[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    loadCategories();
  }, []);

  const loadCategories = async () => {
    setLoading(true);
    try {
      const data = await apiClient.getParentCategories();
      setCategories(data || []);
    } catch (error) {
      console.error("Error loading categories:", error);
      toast.error("Failed to load categories");
    } finally {
      setLoading(false);
    }
  };

  const handleDelete = async (categoryId: string, categoryName: string) => {
    if (!confirm(`Are you sure you want to delete "${categoryName}"?`)) {
      return;
    }

    try {
      await apiClient.deleteCategory(categoryId);
      toast.success("Category deleted successfully");
      loadCategories();
    } catch (error) {
      console.error("Error deleting category:", error);
      toast.error("Failed to delete category");
    }
  };

  const renderCategory = (category: Category, level: number = 0) => {
    const indent = level * 24;
    const categoryImage = (category as any).image;
    const getFullImageUrl = (path: string) => {
      if (!path) return null;
      if (path.startsWith("http")) return path;
      const apiBaseUrl = process.env.NEXT_PUBLIC_API_URL || "http://localhost:4422";
      return apiBaseUrl.replace("/api/v1", "") + path;
    };
    const imageUrl = categoryImage ? getFullImageUrl(categoryImage) : null;

    return (
      <div key={category.id} className="border-b last:border-0">
        <div
          className="flex items-center justify-between p-4 hover:bg-muted/50 transition-colors"
          style={{ paddingLeft: `${indent + 16}px` }}
        >
          <div className="flex items-center gap-3">
            {imageUrl ? (
              <div className="relative h-12 w-12 rounded-lg overflow-hidden border-2 border-primary/20 flex-shrink-0 bg-muted">
                {imageUrl.startsWith("http") || imageUrl.startsWith("/") ? (
                  <img
                    src={imageUrl}
                    alt={category.name}
                    className="w-full h-full object-cover"
                    onError={(e) => {
                      console.error("Failed to load image:", imageUrl);
                      e.currentTarget.style.display = "none";
                    }}
                  />
                ) : (
                  <Image
                    src={imageUrl}
                    alt={category.name}
                    fill
                    className="object-cover"
                    unoptimized
                  />
                )}
              </div>
            ) : (
              <FolderTree className="h-5 w-5 text-primary" />
            )}
            <div>
              <p className="font-medium">{category.name}</p>
              {category.nameAr && (
                <p className="text-sm text-muted-foreground">{category.nameAr}</p>
              )}
              {category.children && category.children.length > 0 && (
                <Badge variant="outline" className="mt-1">
                  {category.children.length} subcategories
                </Badge>
              )}
            </div>
          </div>
          <div className="flex gap-2">
            <Button variant="outline" size="icon" asChild>
              <Link href={`/dashboard/categories/${category.id}/edit`}>
                <Edit className="h-4 w-4" />
              </Link>
            </Button>
            <Button
              variant="outline"
              size="icon"
              onClick={() => handleDelete(category.id, category.name)}
              className="hover:bg-destructive/10 hover:text-destructive"
            >
              <Trash2 className="h-4 w-4" />
            </Button>
          </div>
        </div>
        {category.children?.map((child) => renderCategory(child, level + 1))}
      </div>
    );
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center py-12">
        <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl md:text-4xl font-bold tracking-tight bg-gradient-to-r from-foreground to-foreground/70 bg-clip-text text-transparent">
            Categories Management
          </h1>
          <p className="text-muted-foreground text-base md:text-lg mt-2">
            Manage product categories and subcategories
          </p>
        </div>
        <Button asChild>
          <Link href="/dashboard/categories/new">
            <Plus className="mr-2 h-4 w-4" />
            New Category
          </Link>
        </Button>
      </div>

      {categories.length === 0 ? (
        <Card className="border-2 shadow-lg">
          <CardContent className="flex flex-col items-center justify-center py-16">
            <FolderTree className="h-16 w-16 text-muted-foreground/50 mb-4" />
            <p className="text-lg text-muted-foreground">No categories found</p>
            <Button asChild className="mt-4">
              <Link href="/dashboard/categories/new">
                <Plus className="mr-2 h-4 w-4" />
                Create First Category
              </Link>
            </Button>
          </CardContent>
        </Card>
      ) : (
        <Card className="border-2 shadow-lg">
          <CardContent className="p-0">
            {categories.map((category) => renderCategory(category))}
          </CardContent>
        </Card>
      )}
    </div>
  );
}

