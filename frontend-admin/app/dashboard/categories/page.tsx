"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
import { CategoryTreeNode } from "@/lib/types";
import { apiClient } from "@/lib/api/client";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Loader2, FolderTree, Plus } from "lucide-react";
import { toast } from "react-hot-toast";
import { CategoryTree } from "./CategoryTree";

export default function CategoriesPage() {
  const [tree, setTree] = useState<CategoryTreeNode[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    loadCategories();
  }, []);

  const loadCategories = async () => {
    setLoading(true);
    try {
      // The admin tree: inactive categories included, and DIRECT item counts
      // so a main category holding products itself is visible rather than
      // hidden behind a rolled-up total.
      const data = await apiClient.getCategoryTree();
      setTree(data || []);
    } catch (error) {
      console.error("Error loading categories:", error);
      toast.error("Failed to load categories");
    } finally {
      setLoading(false);
    }
  };

  const handleDelete = async (category: CategoryTreeNode) => {
    if (!confirm(`Are you sure you want to delete "${category.name}"?`)) {
      return;
    }

    try {
      await apiClient.deleteCategory(category.id);
      toast.success("Category deleted successfully");
      loadCategories();
    } catch (error) {
      console.error("Error deleting category:", error);
      toast.error("Failed to delete category");
    }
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
            Main categories group the catalog; products live in their
            sub-categories
          </p>
        </div>
        <Button asChild>
          <Link href="/dashboard/categories/new">
            <Plus className="mr-2 h-4 w-4" />
            New Category
          </Link>
        </Button>
      </div>

      {tree.length === 0 ? (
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
        <CategoryTree tree={tree} onDelete={handleDelete} />
      )}
    </div>
  );
}

