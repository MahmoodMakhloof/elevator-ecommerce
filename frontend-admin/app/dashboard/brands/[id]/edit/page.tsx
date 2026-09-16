"use client";

import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { ArrowLeft, Loader2 } from "lucide-react";
import { toast } from "react-hot-toast";
import { apiClient } from "@/lib/api/client";
import { Brand } from "@/lib/types";
import { BrandForm } from "../../BrandForm";

export default function EditBrandPage() {
  const params = useParams();
  const id = params?.id as string;

  const [brand, setBrand] = useState<Brand | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!id) return;
    let cancelled = false;

    (async () => {
      try {
        const data = await apiClient.getBrand(id);
        if (!cancelled) setBrand(data);
      } catch (error) {
        console.error("Error loading brand:", error);
        if (!cancelled) toast.error("تعذر تحميل العلامة التجارية");
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [id]);

  if (loading) {
    return (
      <div className="flex items-center justify-center py-12">
        <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
      </div>
    );
  }

  if (!brand) {
    return (
      <div className="space-y-4">
        <p className="text-muted-foreground">العلامة التجارية غير موجودة.</p>
        <Button asChild variant="outline">
          <Link href="/dashboard/brands">العودة إلى العلامات التجارية</Link>
        </Button>
      </div>
    );
  }

  const itemCount = brand._count?.items ?? 0;

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-4">
        <Button variant="outline" size="icon" asChild>
          <Link href="/dashboard/brands">
            <ArrowLeft className="h-4 w-4 rtl:rotate-180" />
          </Link>
        </Button>
        <div>
          <h1 className="text-3xl md:text-4xl font-bold tracking-tight bg-gradient-to-r from-foreground to-foreground/70 bg-clip-text text-transparent">
            {brand.name}
          </h1>
          <p className="text-muted-foreground text-base md:text-lg mt-2">
            {itemCount === 0
              ? "لا توجد منتجات لهذه العلامة التجارية بعد"
              : `${itemCount} منتج مرتبط بهذه العلامة التجارية`}
          </p>
        </div>
      </div>

      <BrandForm brand={brand} />
    </div>
  );
}
