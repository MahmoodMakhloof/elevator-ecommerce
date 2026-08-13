"use client";

import { useState } from "react";
import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  ChevronDown,
  ChevronRight,
  Edit,
  FolderTree,
  Plus,
  Trash2,
  TriangleAlert,
} from "lucide-react";
import { CategoryTreeNode } from "@/lib/types";

interface CategoryTreeProps {
  tree: CategoryTreeNode[];
  onDelete: (category: CategoryTreeNode) => void;
}

/**
 * The admin taxonomy view.
 *
 * Item counts here are DIRECT, not rolled up the way the storefront shows them:
 * a main category with a non-zero count is holding products itself, which makes
 * them unbrowsable. That is flagged rather than hidden, with a link straight to
 * the product table's ⚠ filter so they can be bulk re-categorized.
 */
export function CategoryTree({ tree, onDelete }: CategoryTreeProps) {
  const [collapsed, setCollapsed] = useState<Set<string>>(new Set());

  const toggle = (id: string) =>
    setCollapsed((prev) => {
      const next = new Set(prev);
      next.has(id) ? next.delete(id) : next.add(id);
      return next;
    });

  return (
    <div className="divide-y rounded-md border">
      {tree.map((main) => {
        const isCollapsed = collapsed.has(main.id);
        const children = main.children ?? [];
        const holdsProductsDirectly = (main._count?.items ?? 0) > 0;

        return (
          <div key={main.id}>
            <div className="flex flex-wrap items-center gap-3 p-3">
              <button
                type="button"
                onClick={() => toggle(main.id)}
                className="text-muted-foreground hover:text-foreground"
                aria-label={isCollapsed ? "Expand" : "Collapse"}
                aria-expanded={!isCollapsed}
              >
                {isCollapsed ? (
                  <ChevronRight className="h-4 w-4" />
                ) : (
                  <ChevronDown className="h-4 w-4" />
                )}
              </button>

              <FolderTree className="h-4 w-4 text-muted-foreground" />

              <div className="min-w-0 flex-1">
                <div className="font-medium">{main.name}</div>
                {main.nameAr && (
                  <div className="text-sm text-muted-foreground" dir="rtl">
                    {main.nameAr}
                  </div>
                )}
              </div>

              <Badge variant="outline">
                {children.length} sub-categor{children.length === 1 ? "y" : "ies"}
              </Badge>

              {holdsProductsDirectly && (
                <Link href="/dashboard/items?orphan=1">
                  <Badge variant="destructive" className="gap-1">
                    <TriangleAlert className="h-3 w-3" />
                    {main._count.items} product
                    {main._count.items === 1 ? "" : "s"} directly here
                  </Badge>
                </Link>
              )}

              {!main.isActive && <Badge variant="secondary">Inactive</Badge>}

              <div className="flex gap-1">
                <Button variant="ghost" size="sm" asChild>
                  <Link href={`/dashboard/categories/new?parentId=${main.id}`}>
                    <Plus className="mr-1 h-4 w-4" />
                    Sub
                  </Link>
                </Button>
                <Button variant="ghost" size="sm" asChild>
                  <Link href={`/dashboard/categories/${main.id}/edit`}>
                    <Edit className="h-4 w-4" />
                    <span className="sr-only">Edit {main.name}</span>
                  </Link>
                </Button>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => onDelete(main)}
                >
                  <Trash2 className="h-4 w-4 text-destructive" />
                  <span className="sr-only">Delete {main.name}</span>
                </Button>
              </div>
            </div>

            {!isCollapsed && children.length > 0 && (
              <div className="divide-y border-t bg-muted/30">
                {children.map((sub) => (
                  <div
                    key={sub.id}
                    className="flex flex-wrap items-center gap-3 py-2 pl-12 pr-3"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="text-sm font-medium">{sub.name}</div>
                      {sub.nameAr && (
                        <div className="text-xs text-muted-foreground" dir="rtl">
                          {sub.nameAr}
                        </div>
                      )}
                    </div>

                    <Badge variant="outline">
                      {sub._count?.items ?? 0} product
                      {(sub._count?.items ?? 0) === 1 ? "" : "s"}
                    </Badge>

                    {!sub.isActive && <Badge variant="secondary">Inactive</Badge>}

                    <Button variant="ghost" size="sm" asChild>
                      <Link href={`/dashboard/categories/${sub.id}/edit`}>
                        <Edit className="h-4 w-4" />
                        <span className="sr-only">Edit {sub.name}</span>
                      </Link>
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => onDelete(sub)}
                    >
                      <Trash2 className="h-4 w-4 text-destructive" />
                      <span className="sr-only">Delete {sub.name}</span>
                    </Button>
                  </div>
                ))}
              </div>
            )}

            {!isCollapsed && children.length === 0 && (
              <div className="border-t bg-muted/30 py-3 pl-12 pr-3 text-sm text-muted-foreground">
                No sub-categories yet. Products cannot be added to a main
                category — add a sub-category first.
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
