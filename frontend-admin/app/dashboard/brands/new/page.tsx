"use client";

import Link from "next/link";
import { Button } from "@/components/ui/button";
import { ArrowLeft } from "lucide-react";
import { BrandForm } from "../BrandForm";

export default function NewBrandPage() {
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
            علامة تجارية جديدة
          </h1>
          <p className="text-muted-foreground text-base md:text-lg mt-2">
            أضف شركة مصنعة لربط المنتجات بها
          </p>
        </div>
      </div>

      <BrandForm />
    </div>
  );
}
