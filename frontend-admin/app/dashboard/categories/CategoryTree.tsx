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
import { formatNumber } from "@/lib/format/format";

interface CategoryTreeProps {
  tree: CategoryTreeNode[];
  onDelete: (category: CategoryTreeNode) => void;
  /** Pauses the delete buttons while the tree is being refreshed. */
  disabled?: boolean;
}

/**
 * The admin taxonomy view.
 *
 * Item counts here are DIRECT, not rolled up the way the storefront shows them:
 * a main category with a non-zero count is holding products itself, which makes
 * them unbrowsable. That is flagged rather than hidden, with a link straight to
 * the items table's ⚠ filter so they can be bulk re-categorized.
 */
export function CategoryTree({ tree, onDelete, disabled = false }: CategoryTreeProps) {
  const [collapsed, setCollapsed] = useState<Set<string>>(new Set());

  const toggle = (id: string) =>
    setCollapsed((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  return (
    <div className="divide-y divide-border overflow-hidden rounded-md border border-border bg-card shadow-sm">
      {tree.map((main) => {
        const isCollapsed = collapsed.has(main.id);
        const children = main.children ?? [];
        const holdsProductsDirectly = (main._count?.items ?? 0) > 0;

        return (
          <div key={main.id}>
            <div className="flex flex-wrap items-center gap-3 p-3">
              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                onClick={() => toggle(main.id)}
                className="text-muted-foreground"
                aria-label={isCollapsed ? `توسيع ${main.name}` : `طيّ ${main.name}`}
                aria-expanded={!isCollapsed}
              >
                {isCollapsed ? <ChevronRight className="rtl:rotate-180" /> : <ChevronDown />}
              </Button>

              <Link
                href={`/dashboard/categories/${main.id}`}
                className="group flex min-w-0 flex-1 items-center gap-3 rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <span className={`flex size-10 shrink-0 items-center justify-center overflow-hidden rounded ${main.image ? "bg-photo" : "bg-muted text-muted-foreground"}`}>
                  {main.image ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={main.image} alt="" loading="lazy" className="size-full object-contain" />
                  ) : (
                    <FolderTree className="size-4" aria-hidden="true" />
                  )}
                </span>
                <span className="min-w-0">
                  <span className="block font-medium group-hover:underline">{main.name}</span>
                  {main.nameAr && (
                    <span className="block text-sm text-muted-foreground" dir="rtl">
                      {main.nameAr}
                    </span>
                  )}
                </span>
              </Link>

              <Badge variant="outline">
                {formatNumber(children.length)} تصنيف فرعي
              </Badge>

              {holdsProductsDirectly && (
                <Link
                  href="/dashboard/items?orphan=1"
                  className="rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <Badge variant="danger">
                    <TriangleAlert aria-hidden="true" />
                    {formatNumber(main._count.items)} صنف هنا مباشرة
                  </Badge>
                </Link>
              )}

              {!main.isActive && <Badge variant="neutral">غير نشط</Badge>}

              <div className="flex gap-1">
                <Button variant="ghost" size="sm" asChild>
                  <Link href={`/dashboard/categories/new?parentId=${main.id}`}>
                    <Plus aria-hidden="true" />
                    فرعي
                  </Link>
                </Button>
                <Button variant="ghost" size="sm" asChild>
                  <Link href={`/dashboard/categories/${main.id}/edit`}>
                    <Edit aria-hidden="true" />
                    <span className="sr-only">تعديل {main.name}</span>
                  </Link>
                </Button>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => onDelete(main)}
                  disabled={disabled}
                >
                  <Trash2 className="text-destructive" aria-hidden="true" />
                  <span className="sr-only">حذف {main.name}</span>
                </Button>
              </div>
            </div>

            {!isCollapsed && children.length > 0 && (
              <div className="divide-y divide-border border-t border-border bg-surface">
                {children.map((sub) => (
                  <div
                    key={sub.id}
                    className="flex flex-wrap items-center gap-3 py-2 ps-12 pe-3"
                  >
                    <Link
                      href={`/dashboard/categories/${sub.id}`}
                      className="group min-w-0 flex-1 rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    >
                      <span className="block text-sm font-medium group-hover:underline">{sub.name}</span>
                      {sub.nameAr && (
                        <span className="block text-xs text-muted-foreground" dir="rtl">
                          {sub.nameAr}
                        </span>
                      )}
                    </Link>

                    <Badge variant="outline">
                      {formatNumber(sub._count?.items ?? 0)} صنف
                    </Badge>

                    {!sub.isActive && <Badge variant="neutral">غير نشط</Badge>}

                    <Button variant="ghost" size="sm" asChild>
                      <Link href={`/dashboard/categories/${sub.id}/edit`}>
                        <Edit aria-hidden="true" />
                        <span className="sr-only">تعديل {sub.name}</span>
                      </Link>
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => onDelete(sub)}
                      disabled={disabled}
                    >
                      <Trash2 className="text-destructive" aria-hidden="true" />
                      <span className="sr-only">حذف {sub.name}</span>
                    </Button>
                  </div>
                ))}
              </div>
            )}

            {!isCollapsed && children.length === 0 && (
              <div className="border-t border-border bg-surface py-3 ps-12 pe-3 text-sm text-muted-foreground">
                لا توجد تصنيفات فرعية بعد. أضف تصنيفًا فرعيًا أولًا لإضافة الأصناف إليه.
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
