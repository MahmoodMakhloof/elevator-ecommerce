"use client";

import { useParams } from "next/navigation";
import { Tag } from "lucide-react";

import { apiClient } from "@/lib/api/client";
import { Brand } from "@/lib/types";
import { useAsync } from "@/lib/use-async";
import { formatNumber } from "@/lib/format/format";
import { EmptyState, ErrorState, LoadingState, PageHeader } from "@/components/admin";
import { BrandForm } from "../../BrandForm";

export default function EditBrandPage() {
  const params = useParams();
  const id = params?.id as string;

  const { data: brand, error, loading, reload } = useAsync(
    async () => (id ? ((await apiClient.getBrand(id)) as Brand | null) : null),
    [id],
  );

  const header = (title: string, description?: string) => (
    <PageHeader
      title={title}
      description={description}
      backHref="/dashboard/brands"
      backLabel="العلامات التجارية"
    />
  );

  if (loading && !brand) {
    return (
      <div>
        {header("تعديل العلامة التجارية")}
        <LoadingState variant="detail" />
      </div>
    );
  }

  if (error) {
    return (
      <div>
        {header("تعديل العلامة التجارية")}
        <ErrorState error={error} title="تعذّر تحميل العلامة التجارية" onRetry={reload} />
      </div>
    );
  }

  if (!brand) {
    return (
      <div>
        {header("تعديل العلامة التجارية")}
        <EmptyState
          icon={<Tag />}
          title="العلامة التجارية غير موجودة"
          description="ربما حُذفت. ارجع إلى قائمة العلامات التجارية."
        />
      </div>
    );
  }

  const itemCount = brand._count?.items ?? 0;

  return (
    <div>
      {header(
        brand.name,
        itemCount === 0
          ? "لا توجد أصناف لهذه العلامة التجارية بعد"
          : `${formatNumber(itemCount)} صنف مرتبط بهذه العلامة التجارية`,
      )}
      <BrandForm brand={brand} />
    </div>
  );
}
