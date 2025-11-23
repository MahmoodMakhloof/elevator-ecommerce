"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
import { Banner } from "@/lib/types";
import { apiClient } from "@/lib/api/client";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Loader2, Image as ImageIcon, Plus, Edit, Trash2, Eye, EyeOff } from "lucide-react";
import { toast } from "react-hot-toast";

export default function BannersPage() {
  const [banners, setBanners] = useState<Banner[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    loadBanners();
  }, []);

  const loadBanners = async () => {
    setLoading(true);
    try {
      const data = await apiClient.getBanners();
      // Sort by order if available, otherwise by createdAt
      const sorted = (data || []).sort((a: Banner, b: Banner) => {
        if (a.order !== undefined && b.order !== undefined) {
          return a.order - b.order;
        }
        return new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime();
      });
      setBanners(sorted);
    } catch (error) {
      console.error("Error loading banners:", error);
      toast.error("Failed to load banners");
    } finally {
      setLoading(false);
    }
  };

  const handleDelete = async (bannerId: string, bannerTitle: string) => {
    if (!confirm(`Are you sure you want to delete "${bannerTitle}"?`)) {
      return;
    }

    try {
      await apiClient.deleteBanner(bannerId);
      toast.success("Banner deleted successfully");
      loadBanners();
    } catch (error) {
      console.error("Error deleting banner:", error);
      toast.error("Failed to delete banner");
    }
  };

  const handleToggleStatus = async (bannerId: string, currentStatus: boolean) => {
    try {
      await apiClient.updateBanner(bannerId, { isActive: !currentStatus });
      toast.success(`Banner ${!currentStatus ? "activated" : "deactivated"} successfully`);
      loadBanners();
    } catch (error) {
      console.error("Error updating banner:", error);
      toast.error("Failed to update banner");
    }
  };

  const getFullImageUrl = (path: string) => {
    if (!path) return null;
    if (path.startsWith("http")) return path;
    const apiBaseUrl = process.env.NEXT_PUBLIC_API_URL || "http://localhost:4422";
    return apiBaseUrl.replace("/api/v1", "") + path;
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-[400px]">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold">Banners</h1>
          <p className="text-muted-foreground mt-1">Manage homepage banners</p>
        </div>
        <Link href="/dashboard/banners/new">
          <Button>
            <Plus className="h-4 w-4 mr-2" />
            Add Banner
          </Button>
        </Link>
      </div>

      {banners.length === 0 ? (
        <Card>
          <CardContent className="flex flex-col items-center justify-center py-12">
            <ImageIcon className="h-12 w-12 text-muted-foreground mb-4" />
            <p className="text-muted-foreground">No banners found</p>
            <Link href="/dashboard/banners/new" className="mt-4">
              <Button variant="outline">
                <Plus className="h-4 w-4 mr-2" />
                Create First Banner
              </Button>
            </Link>
          </CardContent>
        </Card>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {banners.map((banner) => {
            const imageUrl = getFullImageUrl(banner.image);
            return (
              <Card key={banner.id} className="overflow-hidden">
                <div className="relative h-48 w-full bg-muted overflow-hidden">
                  {imageUrl ? (
                    <img
                      src={imageUrl}
                      alt={banner.title}
                      className="w-full h-full object-cover"
                      onError={(e) => {
                        console.error("Failed to load image:", imageUrl);
                        e.currentTarget.style.display = "none";
                      }}
                    />
                  ) : (
                    <div className="flex items-center justify-center h-full">
                      <ImageIcon className="h-12 w-12 text-muted-foreground" />
                    </div>
                  )}
                  <div className="absolute top-2 right-2">
                    <Badge variant={banner.isActive ? "default" : "secondary"}>
                      {banner.isActive ? "Active" : "Inactive"}
                    </Badge>
                  </div>
                </div>
                <CardContent className="p-4">
                  <h3 className="font-semibold text-lg mb-1">{banner.title}</h3>
                  {banner.titleAr && (
                    <p className="text-sm text-muted-foreground mb-2">{banner.titleAr}</p>
                  )}
                  {banner.description && (
                    <p className="text-sm text-muted-foreground line-clamp-2 mb-3">
                      {banner.description}
                    </p>
                  )}
                  {banner.link && (
                    <a
                      href={banner.link}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-xs text-primary hover:underline"
                    >
                      {banner.link}
                    </a>
                  )}
                  {banner.order !== undefined && (
                    <p className="text-xs text-muted-foreground mt-2">Order: {banner.order}</p>
                  )}
                  <div className="flex items-center gap-2 mt-4">
                    <Link href={`/dashboard/banners/${banner.id}/edit`} className="flex-1">
                      <Button variant="outline" size="sm" className="w-full">
                        <Edit className="h-4 w-4 mr-2" />
                        Edit
                      </Button>
                    </Link>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => handleToggleStatus(banner.id, banner.isActive)}
                    >
                      {banner.isActive ? (
                        <EyeOff className="h-4 w-4" />
                      ) : (
                        <Eye className="h-4 w-4" />
                      )}
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => handleDelete(banner.id, banner.title)}
                    >
                      <Trash2 className="h-4 w-4 text-destructive" />
                    </Button>
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}

