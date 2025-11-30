export const dynamic = "force-dynamic";

import Link from "next/link";
import { fetchFromApi } from "@/lib/api/server";
import type { Category } from "@/lib/types";
import { Card, CardContent } from "@/components/ui/card";

async function getCategories() {
  return fetchFromApi<Category[]>("/categories?includeChildren=true");
}

export default async function CategoriesPage() {
  const categories = await getCategories();

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <p className="text-sm uppercase tracking-[0.3em] text-primary">
            Categories
          </p>
          <h1 className="text-3xl font-semibold">Explore by application</h1>
        </div>
      </div>

      <div className="grid gap-6 md:grid-cols-2">
        {categories.map((category) => (
          <Card key={category.id} className="border border-border/70 p-0">
            <CardContent className="space-y-4 p-6">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="text-xl font-semibold">{category.name}</h2>
                  <p className="text-sm text-muted-foreground">
                    {category.description}
                  </p>
                </div>
                <Link
                  href={`/items?category=${category.id}`}
                  className="text-sm font-medium text-primary"
                >
                  View items →
                </Link>
              </div>

              {category.children && category.children.length > 0 && (
                <div className="flex flex-wrap gap-2">
                  {category.children.map((child) => (
                    <Link
                      key={child.id}
                      href={`/items?subcategory=${child.id}`}
                      className="rounded-full border border-border px-3 py-1 text-xs text-muted-foreground hover:border-primary hover:text-primary"
                    >
                      {child.name}
                    </Link>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        ))}
        {categories.length === 0 && (
          <div className="rounded-3xl border border-dashed border-border/70 p-10 text-center text-muted-foreground">
            No categories found.
          </div>
        )}
      </div>
    </div>
  );
}

