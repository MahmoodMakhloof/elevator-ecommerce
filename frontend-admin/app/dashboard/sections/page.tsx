"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
import { apiClient } from "@/lib/api/client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Loader2, Plus, Edit, Trash2, MapPin } from "lucide-react";
import { toast } from "react-hot-toast";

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
  const [sections, setSections] = useState<Section[]>([]);
  const [countries, setCountries] = useState<Country[]>([]);
  const [loading, setLoading] = useState(true);
  const [filterCountry, setFilterCountry] = useState<string>("all");
  const [searchTerm, setSearchTerm] = useState("");

  useEffect(() => {
    loadData();
  }, []);

  const loadData = async () => {
    setLoading(true);
    try {
      // Load countries and sections
      const [countriesData, sectionsData] = await Promise.all([
        apiClient.getCountries(),
        apiClient.getSections(),
      ]);

      setCountries(Array.isArray(countriesData) ? countriesData : []);
      setSections(Array.isArray(sectionsData) ? sectionsData : []);
    } catch (error) {
      console.error("Error loading data:", error);
      toast.error("Failed to load sections");
    } finally {
      setLoading(false);
    }
  };

  const handleDelete = async (sectionId: string, sectionName: string) => {
    if (!confirm(`Are you sure you want to delete "${sectionName}"?`)) {
      return;
    }

    try {
      await apiClient.deleteSection(sectionId);
      toast.success("Section deleted successfully");
      loadData();
    } catch (error: any) {
      console.error("Error deleting section:", error);
      toast.error(error?.response?.data?.message || "Failed to delete section");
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
    return country?.name || "Unknown";
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-[400px]">
        <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold">Sections (Governorates/Regions)</h1>
          <p className="text-muted-foreground mt-1">
            Manage shipping sections and regions for different countries
          </p>
        </div>
        <Button asChild>
          <Link href="/dashboard/sections/new">
            <Plus className="h-4 w-4 mr-2" />
            Add Section
          </Link>
        </Button>
      </div>

      <div className="grid gap-4 md:grid-cols-[1fr,200px]">
        <Input
          placeholder="Search sections..."
          value={searchTerm}
          onChange={(e) => setSearchTerm(e.target.value)}
        />
        <Select value={filterCountry} onValueChange={setFilterCountry}>
          <SelectTrigger>
            <SelectValue placeholder="Filter by country" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All Countries</SelectItem>
            {countries.map((country) => (
              <SelectItem key={country.id} value={country.id}>
                {country.name} ({country.code})
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      {filteredSections.length === 0 ? (
        <Card>
          <CardContent className="flex flex-col items-center justify-center py-12">
            <MapPin className="h-12 w-12 text-muted-foreground mb-4" />
            <p className="text-muted-foreground">No sections found</p>
            {searchTerm || filterCountry !== "all" ? (
              <Button
                variant="outline"
                className="mt-4"
                onClick={() => {
                  setSearchTerm("");
                  setFilterCountry("all");
                }}
              >
                Clear filters
              </Button>
            ) : (
              <Button asChild className="mt-4">
                <Link href="/dashboard/sections/new">Create first section</Link>
              </Button>
            )}
          </CardContent>
        </Card>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {filteredSections.map((section) => (
            <Card key={section.id}>
              <CardHeader>
                <div className="flex items-start justify-between">
                  <div>
                    <CardTitle className="text-lg">{section.name}</CardTitle>
                    {section.nameAr && (
                      <p className="text-sm text-muted-foreground mt-1">{section.nameAr}</p>
                    )}
                  </div>
                  <Badge variant={section.isActive ? "default" : "secondary"}>
                    {section.isActive ? "Active" : "Inactive"}
                  </Badge>
                </div>
              </CardHeader>
              <CardContent className="space-y-3">
                <div className="text-sm space-y-1">
                  <p>
                    <span className="text-muted-foreground">Country:</span>{" "}
                    {getCountryName(section.countryId)}
                  </p>
                  <p>
                    <span className="text-muted-foreground">Coordinates:</span>{" "}
                    {section.latitude.toFixed(4)}, {section.longitude.toFixed(4)}
                  </p>
                </div>
                <div className="flex gap-2 pt-2">
                  <Button variant="outline" size="sm" className="flex-1" asChild>
                    <Link href={`/dashboard/sections/${section.id}/edit`}>
                      <Edit className="h-4 w-4 mr-2" />
                      Edit
                    </Link>
                  </Button>
                  <Button
                    variant="destructive"
                    size="sm"
                    onClick={() => handleDelete(section.id, section.name)}
                  >
                    <Trash2 className="h-4 w-4" />
                  </Button>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
