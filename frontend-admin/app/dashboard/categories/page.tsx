"use client";

import { useEffect } from "react";
import Link from "next/link";
import { FolderTree, Plus } from "lucide-react";
import { toast } from "react-hot-toast";

import { CategoryTreeNode } from "@/lib/types";
import { apiClient } from "@/lib/api/client";
import { useAsync } from "@/lib/use-async";
import { cn } from "@/lib/utils";
import { apiErrorText } from "@/lib/i18n";
import { Button } from "@/components/ui/button";
import {
  EmptyState,
  ErrorState,
  LoadingState,
  PageHeader,
  useConfirm,
} from "@/components/admin";
import { CategoryTree } from "./CategoryTree";

export default function CategoriesPage() {
  const { confirm, confirmDialog } = useConfirm();
  // The admin tree: inactive categories included, and DIRECT item counts
  // so a main category holding items itself is visible rather than
  // hidden behind a rolled-up total.
  const { data, error, loading, refreshing, reload } = useAsync(
    async () => ((await apiClient.getCategoryTree()) as CategoryTreeNode[] | null) ?? [],
    [],
  );

  // A failed reload keeps the rows on screen; say they may be stale.
  useEffect(() => {
    if (error && data) toast.error("تعذّر تحديث القائمة");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [error]);

  const tree = data ?? [];

  const handleDelete = async (category: CategoryTreeNode) => {
    const { confirmed } = await confirm({
      title: "حذف التصنيف؟",
      description: `سيُحذف التصنيف «${category.name}». لن تتمكن من التراجع عن هذا الإجراء.`,
      confirmLabel: "حذف",
      tone: "destructive",
    });
    if (!confirmed) return;

    try {
      await apiClient.deleteCategory(category.id);
      toast.success("تم حذف التصنيف بنجاح");
      void reload();
    } catch (e) {
      toast.error(`تعذّر حذف التصنيف: ${apiErrorText(e)}`);
    }
  };

  const newCategoryButton = (label: string, variant: "electric" | "outline") => (
    <Button asChild variant={variant}>
      <Link href="/dashboard/categories/new">
        <Plus aria-hidden="true" />
        {label}
      </Link>
    </Button>
  );

  return (
    <div>
      <PageHeader
        title="التصنيفات"
        description="التصنيفات الرئيسية تنظّم الكتالوج، والأصناف تُضاف إلى التصنيفات الفرعية"
        actions={newCategoryButton("تصنيف جديد", "electric")}
      />

      {loading && !data ? (
        <LoadingState variant="list" />
      ) : error && !data ? (
        <ErrorState error={error} onRetry={reload} />
      ) : tree.length === 0 ? (
        <EmptyState
          icon={<FolderTree />}
          title="لا توجد تصنيفات"
          description="أنشئ تصنيفًا رئيسيًا، ثم أضف إليه تصنيفات فرعية لتضع فيها الأصناف."
          action={newCategoryButton("إنشاء أول تصنيف", "outline")}
        />
      ) : (
        <div aria-busy={refreshing} className={cn("transition-opacity", refreshing && "opacity-60")}>
          <CategoryTree tree={tree} onDelete={handleDelete} disabled={refreshing} />
        </div>
      )}

      {confirmDialog}
    </div>
  );
}
