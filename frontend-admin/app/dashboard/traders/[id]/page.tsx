"use client";

import { useState, useEffect } from "react";
import { useParams, useRouter } from "next/navigation";
import Link from "next/link";
import { TraderProfile } from "@/lib/types";
import { apiClient } from "@/lib/api/client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Loader2, ArrowLeft, CheckCircle2, XCircle } from "lucide-react";
import { toast } from "react-hot-toast";
import Image from "next/image";

export default function TraderDetailsPage() {
  const params = useParams();
  const router = useRouter();
  const id = params.id as string;
  const [trader, setTrader] = useState<TraderProfile | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (id) {
      loadTrader();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  const loadTrader = async () => {
    setLoading(true);
    try {
      const data = await apiClient.getTrader(id);
      setTrader(data);
    } catch (error) {
      console.error("Error loading trader:", error);
      toast.error("Failed to load trader details");
      router.push("/dashboard/traders");
    } finally {
      setLoading(false);
    }
  };

  const handleToggleStatus = async () => {
    if (!trader) return;
    try {
      await apiClient.updateTrader(trader.id, {
        isActive: !(trader.isActive ?? true),
      });
      toast.success(
        `Trader ${
          !(trader.isActive ?? true) ? "activated" : "deactivated"
        } successfully`
      );
      loadTrader();
    } catch (error: unknown) {
      const e = error as {
        response?: { data?: { message?: string } };
        message?: string;
      };
      const message =
        e.response?.data?.message || e.message || "Failed to update trader";
      toast.error(message);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center py-12">
        <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
      </div>
    );
  }

  if (!trader) {
    return (
      <div className="text-center py-12">
        <p className="text-muted-foreground text-lg">Trader not found</p>
        <Button asChild className="mt-4">
          <Link href="/dashboard/traders">Back to Traders</Link>
        </Button>
      </div>
    );
  }

  const logoUrl = trader.logo || null;

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-4">
        <Button variant="outline" size="icon" asChild>
          <Link href="/dashboard/traders">
            <ArrowLeft className="h-4 w-4" />
          </Link>
        </Button>
        <div>
          <h1 className="text-3xl md:text-4xl font-bold tracking-tight bg-gradient-to-r from-foreground to-foreground/70 bg-clip-text text-transparent">
            {trader.companyName}
          </h1>
          <p className="text-muted-foreground text-base md:text-lg mt-2">
            Trader Details
          </p>
        </div>
      </div>

      <div className="grid gap-6 md:grid-cols-2">
        <Card className="border-2 shadow-lg">
          <CardHeader>
            <CardTitle>Company Information</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            {logoUrl && (
              <div className="relative h-32 w-32 rounded-lg overflow-hidden border-2 border-primary/20 bg-muted">
                {logoUrl.startsWith("http") || logoUrl.startsWith("/") ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={logoUrl}
                    alt={trader.companyName}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <Image
                    src={logoUrl}
                    alt={trader.companyName}
                    fill
                    className="object-cover"
                    unoptimized
                  />
                )}
              </div>
            )}
            <div>
              <p className="text-sm text-muted-foreground">Company Name</p>
              <p className="font-medium">{trader.companyName}</p>
            </div>
            {trader.description && (
              <div>
                <p className="text-sm text-muted-foreground">Description</p>
                <p className="font-medium">{trader.description}</p>
              </div>
            )}
            <div className="flex items-center gap-2">
              <Badge
                variant={trader.isActive !== false ? "default" : "secondary"}
              >
                {trader.isActive !== false ? "Active" : "Inactive"}
              </Badge>
              {trader.isVerified && (
                <Badge variant="outline" className="bg-green-50">
                  Verified
                </Badge>
              )}
            </div>
          </CardContent>
        </Card>

        <Card className="border-2 shadow-lg">
          <CardHeader>
            <CardTitle>Contact Information</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div>
              <p className="text-sm text-muted-foreground">Owner Name</p>
              <p className="font-medium">{trader.user?.name}</p>
            </div>
            <div>
              <p className="text-sm text-muted-foreground">Email</p>
              <p className="font-medium">{trader.user?.email}</p>
            </div>
            {trader.user?.phone && (
              <div>
                <p className="text-sm text-muted-foreground">Phone</p>
                <p className="font-medium">{trader.user.phone}</p>
              </div>
            )}
            {trader.address && (
              <div>
                <p className="text-sm text-muted-foreground">Address</p>
                <p className="font-medium">{trader.address}</p>
              </div>
            )}
            {(trader.city || trader.governorate) && (
              <div>
                <p className="text-sm text-muted-foreground">Location</p>
                <p className="font-medium">
                  {trader.city}
                  {trader.city && trader.governorate && ", "}
                  {trader.governorate}
                </p>
              </div>
            )}
            {trader.commercialRecord && (
              <div>
                <p className="text-sm text-muted-foreground">
                  Commercial Record
                </p>
                <p className="font-medium">{trader.commercialRecord}</p>
              </div>
            )}
            {trader.taxId && (
              <div>
                <p className="text-sm text-muted-foreground">Tax ID</p>
                <p className="font-medium">{trader.taxId}</p>
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      <Card className="border-2 shadow-lg">
        <CardHeader>
          <CardTitle>Actions</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="flex gap-2">
            <Button variant="outline" onClick={handleToggleStatus}>
              {trader.isActive !== false ? (
                <>
                  <XCircle className="mr-2 h-4 w-4" />
                  Deactivate Trader
                </>
              ) : (
                <>
                  <CheckCircle2 className="mr-2 h-4 w-4" />
                  Activate Trader
                </>
              )}
            </Button>
            <Button variant="outline" asChild>
              <Link href={`/dashboard/products?traderId=${trader.id}`}>
                View Products
              </Link>
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
