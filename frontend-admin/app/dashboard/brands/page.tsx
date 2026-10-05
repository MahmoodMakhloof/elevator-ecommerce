"use client";

import { useEffect } from "react";
import Link from "next/link";
import { ImageOff, Pencil, Plus, Tag, Trash2 } from "lucide-react";
import { toast } from "react-hot-toast";

import { Brand } from "@/lib/types";
import { apiClient } from "@/lib/api/client";
import { useAsync } from "@/lib/use-async";
import { cn } from "@/lib/utils";
import { apiErrorText } from "@/lib/i18n";
import { formatNumber } from "@/lib/format/format";
import { Button } from "@/components/ui/button";
import {
  EmptyState,
  ErrorState,
  LoadingState,
  PageHeader,
  ResponsiveTable,
  StatusBadge,
  useConfirm,
} from "@/components/admin";

export default function BrandsPage() {
  const { confirm, confirmDialog } = useConfirm();
  // Inactive brands are included: the admin must be able to see and
  // re-enable the ones they hid.
  const { data, error, loading, refreshing, reload } = useAsync(
    async () => ((await apiClient.getBrands(true)) as Brand[] | null) ?? [],
    [],
  );

  // A failed reload keeps the rows on screen; say they may be stale.
  useEffect(() => {
    if (error && data) toast.error("تعذّر تحديث القائمة");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [error]);

  const brands = data ?? [];

  const handleDelete = async (brand: Brand) => {
    const { confirmed } = await confirm({
      title: "حذف العلامة التجارية؟",
      description: `ستُحذف العلامة التجارية «${brand.name}». لن تتمكن من التراجع عن هذا الإجراء.`,
      confirmLabel: "حذف",
      tone: "destructive",
    });
    if (!confirmed) return;

    try {
      await apiClient.deleteBrand(brand.id);
      toast.success("تم حذف العلامة التجارية");
      void reload();
    } catch (e) {
      // The API refuses while items are still linked; surface its reason.
      toast.error(`تعذّر حذف العلامة التجارية: ${apiErrorText(e)}`);
    }
  };

  const linked = brands.filter((b) => (b._count?.items ?? 0) > 0).length;

  const newBrandButton = (label: string, variant: "electric" | "outline") => (
    <Button asChild variant={variant}>
      <Link href="/dashboard/brands/new">
        <Plus aria-hidden="true" />
        {label}
      </Link>
    </Button>
  );

  return (
    <div>
      <PageHeader
        title="العلامات التجارية"
        description={
          data
            ? `${formatNumber(brands.length)} شركة مصنّعة، ${formatNumber(linked)} منها لديها أصناف`
            : "الشركات المصنّعة التي تُربط بها الأصناف"
        }
        actions={newBrandButton("علامة تجارية جديدة", "electric")}
      />

      {loading && !data ? (
        <LoadingState variant="table" />
      ) : error && !data ? (
        <ErrorState error={error} onRetry={reload} />
      ) : (
        <div aria-busy={refreshing} className={cn("transition-opacity", refreshing && "opacity-60")}>
          <ResponsiveTable
            data={brands}
            getRowKey={(b) => b.id}
            empty={
              <EmptyState
                icon={<Tag />}
                title="لا توجد علامات تجارية"
                description="أضف الشركات المصنّعة لتربط بها الأصناف."
                action={newBrandButton("إنشاء أول علامة تجارية", "outline")}
              />
            }
            columns={[
              {
                key: "name",
                header: "العلامة التجارية",
                mobile: "title",
                cell: (brand) => (
                  <span className="flex min-w-0 items-center gap-3">
                    {brand.logo ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={brand.logo}
                        alt=""
                        className="size-10 shrink-0 rounded border border-border bg-card object-contain"
                      />
                    ) : (
                      <span className="flex size-10 shrink-0 items-center justify-center rounded border border-dashed border-border bg-muted">
                        <ImageOff className="size-4 text-muted-foreground" aria-hidden="true" />
                      </span>
                    )}
                    <span className="flex min-w-0 flex-col">
                      <span className="truncate text-start font-medium text-foreground" dir="auto">
                        {brand.name}
                      </span>
                      {brand.nameAr ? (
                        <span className="truncate text-xs font-normal text-muted-foreground" dir="rtl">
                          {brand.nameAr}
                        </span>
                      ) : null}
                    </span>
                  </span>
                ),
              },
              {
                key: "status",
                header: "الحالة",
                mobile: "badge",
                cell: (brand) => <StatusBadge status={brand.isActive ? "ACTIVE" : "INACTIVE"} />,
              },
              {
                key: "slug",
                header: "الرابط المختصر",
                cell: (brand) => (
                  <bdi dir="ltr" className="font-mono text-xs text-muted-foreground">
                    {brand.slug}
                  </bdi>
                ),
              },
              {
                key: "items",
                header: "الأصناف",
                cell: (brand) => {
                  const itemCount = brand._count?.items ?? 0;
                  return itemCount > 0 ? (
                    <Link
                      href={`/dashboard/items?brandId=${brand.id}`}
                      className="numeric rounded-sm text-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    >
                      {formatNumber(itemCount)}
                    </Link>
                  ) : (
                    <span className="numeric text-muted-foreground">{formatNumber(0)}</span>
                  );
                },
              },
              {
                key: "actions",
                header: "الإجراءات",
                className: "text-end",
                cell: (brand) => {
                  const itemCount = brand._count?.items ?? 0;
                  return (
                    <div className="flex justify-end gap-2">
                      <Button variant="outline" size="icon-sm" asChild>
                        <Link
                          href={`/dashboard/brands/${brand.id}/edit`}
                          aria-label={`تعديل ${brand.name}`}
                        >
                          <Pencil aria-hidden="true" />
                        </Link>
                      </Button>
                      <Button
                        variant="outline"
                        size="icon-sm"
                        onClick={() => void handleDelete(brand)}
                        // Deleting would unlink every item, so the API
                        // refuses; disabling here says so before the click.
                        disabled={itemCount > 0 || refreshing}
                        aria-label={`حذف ${brand.name}`}
                        title={
                          itemCount > 0
                            ? `${formatNumber(itemCount)} صنف لا يزال مرتبطًا بهذه العلامة التجارية`
                            : "حذف العلامة التجارية"
                        }
                      >
                        <Trash2 className="text-destructive" aria-hidden="true" />
                      </Button>
                    </div>
                  );
                },
              },
            ]}
          />
        </div>
      )}

      {confirmDialog}
    </div>
  );
}
