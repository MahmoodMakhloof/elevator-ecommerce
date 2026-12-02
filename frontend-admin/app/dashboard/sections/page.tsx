"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { MapPin, Pencil, Plus, Trash2, X } from "lucide-react";
import { toast } from "react-hot-toast";

import { apiClient } from "@/lib/api/client";
import { useAsync } from "@/lib/use-async";
import { apiErrorText } from "@/lib/i18n";
import { formatNumber } from "@/lib/format/format";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  EmptyState,
  ErrorState,
  LoadingState,
  PageHeader,
  ResponsiveTable,
  SearchInput,
  StatusBadge,
  useConfirm,
} from "@/components/admin";

interface Section {
  id: string;
  name: string;
  nameAr?: string;
  countryId: string;
  latitude: number;
  longitude: number;
  isActive: boolean;
  country?: {
    id: string;
    name: string;
    nameAr?: string;
    code: string;
  };
}

interface Country {
  id: string;
  name: string;
  nameAr?: string;
  code: string;
  isActive: boolean;
}

export default function SectionsPage() {
  const { confirm, confirmDialog } = useConfirm();
  const { data, error, loading, refreshing, reload } = useAsync(async () => {
    const [countriesData, sectionsData] = await Promise.all([apiClient.getCountries(), apiClient.getSections()]);
    return {
      countries: (Array.isArray(countriesData) ? countriesData : []) as Country[],
      sections: (Array.isArray(sectionsData) ? sectionsData : []) as Section[],
    };
  }, []);
  const countries = useMemo(() => data?.countries ?? [], [data]);
  const sections = useMemo(() => data?.sections ?? [], [data]);
  const [filterCountry, setFilterCountry] = useState<string>("all");
  const [searchTerm, setSearchTerm] = useState("");
  const [deletingId, setDeletingId] = useState<string | null>(null);

  // A failed reload (after a delete) keeps the previous rows; say so.
  useEffect(() => {
    if (error && data) toast.error("تعذّر تحديث القائمة");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [error]);


  const handleDelete = async (section: Section) => {
    const { confirmed } = await confirm({
      title: "حذف المنطقة؟",
      description: `ستُحذف المنطقة «${section.name}». لن تتمكن من التراجع عن هذا الإجراء.`,
      confirmLabel: "حذف",
      tone: "destructive",
    });
    if (!confirmed) return;

    setDeletingId(section.id);
    try {
      await apiClient.deleteSection(section.id);
      toast.success("تم حذف المنطقة");
      void reload();
    } catch (e) {
      toast.error(`تعذّر حذف المنطقة: ${apiErrorText(e)}`);
    } finally {
      setDeletingId(null);
    }
  };

  const filteredSections = sections.filter((section) => {
    const matchesCountry = filterCountry === "all" || section.countryId === filterCountry;
    const matchesSearch =
      section.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
      section.nameAr?.toLowerCase().includes(searchTerm.toLowerCase());
    return matchesCountry && matchesSearch;
  });

  const getCountryName = (countryId: string) => {
    const country = countries.find((c) => c.id === countryId);
    return country?.name || "غير معروف";
  };

  const hasFilters = !!searchTerm || filterCountry !== "all";
  const clearFilters = () => {
    setSearchTerm("");
    setFilterCountry("all");
  };

  const newSectionButton = (label: string, variant: "electric" | "outline") => (
    <Button asChild variant={variant}>
      <Link href="/dashboard/sections/new">
        <Plus aria-hidden="true" />
        {label}
      </Link>
    </Button>
  );

  return (
    <div>
      <PageHeader
        title="المناطق"
        description="المحافظات والأقاليم المستخدمة في حساب تكلفة الشحن"
        actions={newSectionButton("إضافة منطقة", "electric")}
      />
      {/* Geo unification (docs/GEOGRAPHY.md): regions are managed per country now. */}
      <div role="note" className="mb-4 rounded-lg border border-warning/40 bg-warning/10 p-3 text-sm">
        هذه صفحة قديمة. تُدار المحافظات الآن من{" "}
        <Link href="/dashboard/countries/EG" className="font-semibold text-primary hover:underline">
          الدول ← مصر ← المناطق
        </Link>
        ، وكل منطقة هناك مرتبطة بمنطقة التوصيل الخاصة بها هنا. التعديل هنا ما زال يعمل ويُنعكس على المنطقة.
      </div>

      {loading && !data ? (
        <LoadingState variant="table" />
      ) : error && !data ? (
        <ErrorState error={error} onRetry={reload} />
      ) : (
        <>
          <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center">
            <SearchInput
              value={searchTerm}
              onChange={setSearchTerm}
              placeholder="ابحث باسم المنطقة"
              className="sm:max-w-sm sm:flex-1"
            />
            <Select value={filterCountry} onValueChange={setFilterCountry}>
              <SelectTrigger className="sm:w-[220px]" aria-label="تصفية حسب الدولة">
                <SelectValue placeholder="تصفية حسب الدولة" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">جميع الدول</SelectItem>
                {countries.map((country) => (
                  <SelectItem key={country.id} value={country.id}>
                    {country.name} ({country.code})
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div aria-busy={refreshing} className={cn("transition-opacity", refreshing && "opacity-60")}>
            <ResponsiveTable
              data={filteredSections}
              getRowKey={(s) => s.id}
              empty={
                hasFilters && sections.length > 0 ? (
                  <EmptyState
                    icon={<MapPin />}
                    title="لا توجد مناطق مطابقة"
                    description="جرّب تعديل البحث أو اختيار دولة أخرى."
                    action={
                      <Button variant="outline" size="sm" onClick={clearFilters}>
                        <X aria-hidden="true" />
                        مسح الفلاتر
                      </Button>
                    }
                  />
                ) : (
                  <EmptyState
                    icon={<MapPin />}
                    title="لا توجد مناطق"
                    description="أضف المحافظات والأقاليم لتُستخدم في حساب تكلفة الشحن."
                    action={newSectionButton("إنشاء أول منطقة", "outline")}
                  />
                )
              }
              columns={[
                {
                  key: "name",
                  header: "المنطقة",
                  mobile: "title",
                  cell: (section) => (
                    <span className="flex min-w-0 flex-col">
                      <span className="truncate font-medium text-foreground" dir="auto">
                        {section.name}
                      </span>
                      {section.nameAr ? (
                        <span className="truncate text-xs font-normal text-muted-foreground" dir="rtl">
                          {section.nameAr}
                        </span>
                      ) : null}
                    </span>
                  ),
                },
                {
                  key: "status",
                  header: "الحالة",
                  mobile: "badge",
                  cell: (section) => <StatusBadge status={section.isActive ? "ACTIVE" : "INACTIVE"} />,
                },
                {
                  key: "country",
                  header: "الدولة",
                  cell: (section) => getCountryName(section.countryId),
                },
                {
                  key: "coords",
                  header: "الإحداثيات",
                  cell: (section) => (
                    <bdi dir="ltr" className="font-mono text-xs text-muted-foreground">
                      {section.latitude.toFixed(4)}, {section.longitude.toFixed(4)}
                    </bdi>
                  ),
                },
                {
                  key: "actions",
                  header: "الإجراءات",
                  className: "text-end",
                  cell: (section) => (
                    <div className="flex justify-end gap-2">
                      <Button variant="outline" size="icon-sm" asChild>
                        <Link href={`/dashboard/sections/${section.id}/edit`} aria-label={`تعديل ${section.name}`}>
                          <Pencil aria-hidden="true" />
                        </Link>
                      </Button>
                      <Button
                        variant="outline"
                        size="icon-sm"
                        onClick={() => void handleDelete(section)}
                        disabled={refreshing || deletingId !== null}
                        aria-label={`حذف ${section.name}`}
                        title="حذف المنطقة"
                      >
                        <Trash2 className="text-destructive" aria-hidden="true" />
                      </Button>
                    </div>
                  ),
                },
              ]}
            />
          </div>
          {data ? (
            <p className="mt-3 text-sm text-muted-foreground">
              {formatNumber(filteredSections.length)} من {formatNumber(sections.length)} منطقة
            </p>
          ) : null}
        </>
      )}

      {confirmDialog}
    </div>
  );
}
