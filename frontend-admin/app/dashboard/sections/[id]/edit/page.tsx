"use client";

import { useState, useEffect } from "react";
import { useRouter, useParams } from "next/navigation";
import Link from "next/link";
import { apiClient } from "@/lib/api/client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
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
import { ArrowLeft, Loader2 } from "lucide-react";
import { toast } from "react-hot-toast";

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
  }, [sectionId]);

  const loadData = async () => {
    setLoading(true);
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
    } catch (error: any) {
      console.error("Error loading data:", error);
      toast.error(error?.response?.data?.message || "Failed to load section");
      router.push("/dashboard/sections");
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!formData.name || !formData.countryId || !formData.latitude || !formData.longitude) {
      toast.error("Name, country, latitude, and longitude are required");
      return;
    }

    const lat = parseFloat(formData.latitude);
    const lon = parseFloat(formData.longitude);

    if (isNaN(lat) || lat < -90 || lat > 90) {
      toast.error("Latitude must be between -90 and 90");
      return;
    }

    if (isNaN(lon) || lon < -180 || lon > 180) {
      toast.error("Longitude must be between -180 and 180");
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

      toast.success("Section updated successfully");
      router.push("/dashboard/sections");
    } catch (error: any) {
      console.error("Error updating section:", error);
      toast.error(error?.response?.data?.message || "Failed to update section");
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-[400px]">
        <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
      </div>
    );
  }

  if (!section) {
    return null;
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-3">
        <Button variant="outline" size="icon" asChild>
          <Link href="/dashboard/sections">
            <ArrowLeft className="h-4 w-4" />
          </Link>
        </Button>
        <div>
          <h1 className="text-3xl font-bold">Edit Section</h1>
          <p className="text-muted-foreground mt-1">
            Update section information and coordinates
          </p>
        </div>
      </div>

      <form onSubmit={handleSubmit}>
        <Card>
          <CardHeader>
            <CardTitle>Section Information</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid gap-4 md:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="name">Name *</Label>
                <Input
                  id="name"
                  value={formData.name}
                  onChange={(e) =>
                    setFormData({ ...formData, name: e.target.value })
                  }
                  required
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="nameAr">Name (Arabic)</Label>
                <Input
                  id="nameAr"
                  value={formData.nameAr}
                  onChange={(e) =>
                    setFormData({ ...formData, nameAr: e.target.value })
                  }
                />
              </div>
            </div>

            <div className="space-y-2">
              <Label htmlFor="countryId">Country *</Label>
              <Select
                value={formData.countryId}
                onValueChange={(value) =>
                  setFormData({ ...formData, countryId: value })
                }
                required
              >
                <SelectTrigger>
                  <SelectValue placeholder="Select country" />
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
                <Label htmlFor="latitude">Latitude *</Label>
                <Input
                  id="latitude"
                  type="number"
                  step="0.0001"
                  value={formData.latitude}
                  onChange={(e) =>
                    setFormData({ ...formData, latitude: e.target.value })
                  }
                  required
                />
                <p className="text-xs text-muted-foreground">
                  Between -90 and 90
                </p>
              </div>
              <div className="space-y-2">
                <Label htmlFor="longitude">Longitude *</Label>
                <Input
                  id="longitude"
                  type="number"
                  step="0.0001"
                  value={formData.longitude}
                  onChange={(e) =>
                    setFormData({ ...formData, longitude: e.target.value })
                  }
                  required
                />
                <p className="text-xs text-muted-foreground">
                  Between -180 and 180
                </p>
              </div>
            </div>

            <div className="flex items-center space-x-2">
              <input
                type="checkbox"
                id="isActive"
                checked={formData.isActive}
                onChange={(e) =>
                  setFormData({ ...formData, isActive: e.target.checked })
                }
                className="rounded border-gray-300"
              />
              <Label htmlFor="isActive" className="cursor-pointer">
                Active (visible in system)
              </Label>
            </div>
          </CardContent>
        </Card>

        <div className="flex justify-end gap-2">
          <Button variant="outline" type="button" asChild>
            <Link href="/dashboard/sections">Cancel</Link>
          </Button>
          <Button type="submit" disabled={saving}>
            {saving ? (
              <>
                <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                Saving...
              </>
            ) : (
              "Save Changes"
            )}
          </Button>
        </div>
      </form>
    </div>
  );
}
