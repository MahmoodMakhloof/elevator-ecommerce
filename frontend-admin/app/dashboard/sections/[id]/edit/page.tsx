"use client";

import { useState, useEffect } from "react";
import { useRouter, useParams } from "next/navigation";
import Link from "next/link";
import { apiClient } from "@/lib/api/client";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Save } from "lucide-react";
import { toast } from "react-hot-toast";
import { Checkbox } from "@/components/ui/checkbox";
import { ButtonLoading } from "@/components/ui/loading";
import { apiErrorText } from "@/lib/i18n";
import { ErrorState, LoadingState, PageHeader, Section } from "@/components/admin";

interface Country {
  id: string;
  name: string;
  nameAr?: string;
  code: string;
  isActive: boolean;
}

interface Section {
  id: string;
  name: string;
  nameAr?: string;
  countryId: string;
  latitude: number;
  longitude: number;
  isActive: boolean;
  country?: Country;
}

export default function EditSectionPage() {
  const router = useRouter();
  const params = useParams();
  const sectionId = params.id as string;

  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<unknown>(null);
  const [saving, setSaving] = useState(false);
  const [countries, setCountries] = useState<Country[]>([]);
  const [section, setSection] = useState<Section | null>(null);

  const [formData, setFormData] = useState({
    name: "",
    nameAr: "",
    countryId: "",
    latitude: "",
    longitude: "",
    isActive: true,
  });

  useEffect(() => {
    if (sectionId) {
      loadData();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sectionId]);

  const loadData = async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const [sectionData, countriesData] = await Promise.all([
        apiClient.getSection(sectionId),
        apiClient.getCountries(),
      ]);

      setSection(sectionData);
      setCountries(Array.isArray(countriesData) ? countriesData : []);

      // Populate form
      setFormData({
        name: sectionData.name || "",
        nameAr: sectionData.nameAr || "",
        countryId: sectionData.countryId || "",
        latitude: sectionData.latitude ? String(sectionData.latitude) : "",
        longitude: sectionData.longitude ? String(sectionData.longitude) : "",
        isActive: sectionData.isActive ?? true,
      });
    } catch (error) {
      setLoadError(error);
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (saving) return;

    if (!formData.name || !formData.countryId || !formData.latitude || !formData.longitude) {
      toast.error("الاسم والدولة وخط العرض وخط الطول مطلوبة");
      return;
    }

    const lat = parseFloat(formData.latitude);
    const lon = parseFloat(formData.longitude);

    if (isNaN(lat) || lat < -90 || lat > 90) {
      toast.error("يجب أن يكون خط العرض بين -90 و90");
      return;
    }

    if (isNaN(lon) || lon < -180 || lon > 180) {
      toast.error("يجب أن يكون خط الطول بين -180 و180");
      return;
    }

    setSaving(true);
    try {
      await apiClient.updateSection(sectionId, {
        name: formData.name,
        nameAr: formData.nameAr || undefined,
        countryId: formData.countryId,
        latitude: lat,
        longitude: lon,
        isActive: formData.isActive,
      });

      toast.success("تم تحديث المنطقة");
      router.push("/dashboard/sections");
    } catch (error) {
      toast.error(`تعذّر تحديث المنطقة: ${apiErrorText(error)}`);
    } finally {
      setSaving(false);
    }
  };


  const header = (
    <PageHeader
      title="تعديل المنطقة"
      description={section ? section.nameAr || section.name : "تحديث بيانات المنطقة وإحداثياتها"}
      backHref="/dashboard/sections"
      backLabel="المناطق"
    />
  );

  if (loading) {
    return (
      <div>
        {header}
        <LoadingState variant="detail" />
      </div>
    );
  }

  if (loadError || !section) {
    return (
      <div>
        {header}
        <ErrorState error={loadError} title="تعذّر تحميل المنطقة" onRetry={() => void loadData()} />
      </div>
    );
  }

  return (
    <div>
      {header}

      <form onSubmit={handleSubmit} className="space-y-6">
        <Section title="بيانات المنطقة" contentClassName="space-y-4">
          <div className="grid gap-4 md:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="name">الاسم *</Label>
              <Input
                id="name"
                dir="auto"
                value={formData.name}
                onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                placeholder="مثال: القاهرة"
                required
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="nameAr">الاسم (بالعربية)</Label>
              <Input
                id="nameAr"
                dir="rtl"
                value={formData.nameAr}
                onChange={(e) => setFormData({ ...formData, nameAr: e.target.value })}
                placeholder="مثال: القاهرة"
              />
            </div>
          </div>

          <div className="space-y-2">
            <Label htmlFor="countryId">الدولة *</Label>
            <Select
              value={formData.countryId}
              onValueChange={(value) => setFormData({ ...formData, countryId: value })}
              required
            >
              <SelectTrigger id="countryId" className="w-full">
                <SelectValue placeholder="اختر الدولة" />
              </SelectTrigger>
              <SelectContent>
                {countries.map((country) => (
                  <SelectItem key={country.id} value={country.id}>
                    {country.name} ({country.code})
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="grid gap-4 md:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="latitude">خط العرض *</Label>
              <Input
                id="latitude"
                type="number"
                dir="ltr"
                step="0.0001"
                value={formData.latitude}
                onChange={(e) => setFormData({ ...formData, latitude: e.target.value })}
                placeholder="30.0444"
                aria-describedby="latitude-hint"
                required
              />
              <p id="latitude-hint" className="text-xs text-muted-foreground">
                بين <bdi dir="ltr">-90</bdi> و<bdi dir="ltr">90</bdi>
              </p>
            </div>
            <div className="space-y-2">
              <Label htmlFor="longitude">خط الطول *</Label>
              <Input
                id="longitude"
                type="number"
                dir="ltr"
                step="0.0001"
                value={formData.longitude}
                onChange={(e) => setFormData({ ...formData, longitude: e.target.value })}
                placeholder="31.2357"
                aria-describedby="longitude-hint"
                required
              />
              <p id="longitude-hint" className="text-xs text-muted-foreground">
                بين <bdi dir="ltr">-180</bdi> و<bdi dir="ltr">180</bdi>
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <Checkbox
              id="isActive"
              checked={formData.isActive}
              onCheckedChange={(checked) => setFormData({ ...formData, isActive: checked === true })}
            />
            <Label htmlFor="isActive" className="cursor-pointer">
              نشط (ظاهر في النظام)
            </Label>
          </div>
        </Section>

        <div className="flex flex-wrap justify-end gap-3">
          <Button variant="outline" type="button" asChild>
            <Link href="/dashboard/sections">إلغاء</Link>
          </Button>
          <Button type="submit" disabled={saving}>
            {saving ? <ButtonLoading /> : <Save aria-hidden="true" />}
            {saving ? "جارٍ الحفظ..." : "حفظ التغييرات"}
          </Button>
        </div>
      </form>
    </div>
  );
}
