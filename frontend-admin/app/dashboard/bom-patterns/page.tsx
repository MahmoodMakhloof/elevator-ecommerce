"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { apiClient } from "@/lib/api/client";
import type { BomPattern } from "@/lib/types";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { Plus, Filter } from "lucide-react";

export default function BomPatternsPage() {
  const [patterns, setPatterns] = useState<BomPattern[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const load = async () => {
      setLoading(true);
      try {
        const data = await apiClient.getBomPatterns();
        setPatterns(data || []);
      } finally {
        setLoading(false);
      }
    };
    load();
  }, []);

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold">قوالب قوائم المواد</h1>
          <p className="text-muted-foreground mt-1">
            حدد قوالب قوائم مواد قابلة لإعادة الاستخدام في مشاريع تركيب المصاعد.
          </p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" size="sm" className="gap-2">
            <Filter className="h-4 w-4" />
            تصفية
          </Button>
          <Link href="/dashboard/bom-patterns/coverage">
            <Button variant="outline" size="sm">التغطية</Button>
          </Link>
          <Link href="/dashboard/bom-patterns/new">
            <Button className="gap-2">
              <Plus className="h-4 w-4" />
              قالب جديد
            </Button>
          </Link>
        </div>
      </div>

      {loading ? (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {Array.from({ length: 4 }).map((_, idx) => (
            <Skeleton key={idx} className="h-40 rounded-xl" />
          ))}
        </div>
      ) : patterns.length === 0 ? (
        <Card>
          <CardContent className="py-10 text-center text-muted-foreground">
            <p className="font-medium">لا توجد قوالب قوائم مواد بعد.</p>
            <p className="mt-2 text-sm">
              أنشئ أول قالب لتحديد طريقة إنشاء أصناف قائمة المواد حسب مواصفات المشروع.
            </p>
            <Link href="/dashboard/bom-patterns/new">
              <Button className="mt-4">إنشاء قالب</Button>
            </Link>
          </CardContent>
        </Card>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {patterns.map((pattern) => (
            <Link key={pattern.id} href={`/dashboard/bom-patterns/${pattern.id}`}>
              <Card className="h-full cursor-pointer border border-border/60 transition hover:border-primary/60 hover:shadow-md">
                <CardContent className="flex h-full flex-col justify-between p-5">
                  <div className="space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <h2 className="text-lg font-semibold">{pattern.name}</h2>
                      <Badge
                        variant={pattern.isActive ? "default" : "secondary"}
                        className="uppercase text-[11px]"
                      >
                        {pattern.isActive ? "نشط" : "غير نشط"}
                      </Badge>
                    </div>
                    {pattern.description && (
                      <p className="text-sm text-muted-foreground line-clamp-2">
                        {pattern.description}
                      </p>
                    )}
                  </div>
                  <div className="mt-4 flex items-center justify-between text-xs text-muted-foreground">
                    <span>
                      الأصناف:{" "}
                      <span className="font-semibold">
                        {pattern.items?.length ?? 0}
                      </span>
                    </span>
                    <span>
                      الأولوية:{" "}
                      <span className="font-semibold">{pattern.priority}</span>
                    </span>
                  </div>
                </CardContent>
              </Card>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}


