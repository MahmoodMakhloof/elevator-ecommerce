"use client";

import { PageHeader } from "@/components/admin";
import { BrandForm } from "../BrandForm";

export default function NewBrandPage() {
  return (
    <div>
      <PageHeader
        title="علامة تجارية جديدة"
        description="أضف شركة مصنّعة لربط الأصناف بها"
        backHref="/dashboard/brands"
        backLabel="العلامات التجارية"
      />
      <BrandForm />
    </div>
  );
}
