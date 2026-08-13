"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import * as z from "zod";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { apiClient } from "@/lib/api/client";
import { ButtonLoading } from "@/components/ui/loading";
import { toast } from "react-hot-toast";
import { ArrowLeft } from "lucide-react";

// Password floor matches the backend DTO (@MinLength(8)); anything shorter is
// rejected server-side with a field list.
const createFactorySchema = z.object({
  name: z.string().min(2, "Name must be at least 2 characters"),
  email: z.string().email("Invalid email address"),
  password: z.string().min(8, "Password must be at least 8 characters"),
  phone: z.string().min(10, "Phone number must be at least 10 characters"),
  companyName: z.string().min(2, "Company name must be at least 2 characters"),
  description: z.string().optional(),
  commercialRecord: z.string().optional(),
  taxId: z.string().optional(),
  address: z.string().optional(),
  city: z.string().optional(),
  governorate: z.string().optional(),
});

type CreateFactoryFormData = z.infer<typeof createFactorySchema>;

export default function NewCabinManufacturerPage() {
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<CreateFactoryFormData>({
    resolver: zodResolver(createFactorySchema),
  });

  const onSubmit = async (data: CreateFactoryFormData) => {
    setError(null);
    setLoading(true);
    try {
      await apiClient.createCabinManufacturer(data);
      toast.success("Cabin factory created");
      router.push("/dashboard/cabin-manufacturers");
    } catch (err: any) {
      // Validation failures come back as an array of field messages.
      const raw = err?.response?.data?.message;
      const message = Array.isArray(raw)
        ? raw.join(", ")
        : raw || "Failed to create the cabin factory. Please try again.";
      toast.error(message);
      setError(message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-4">
        <Button variant="outline" size="icon" asChild>
          <Link href="/dashboard/cabin-manufacturers">
            <ArrowLeft className="h-4 w-4" />
          </Link>
        </Button>
        <div>
          <h1 className="text-3xl md:text-4xl font-bold tracking-tight">
            New Cabin Factory
          </h1>
          <p className="text-muted-foreground text-base md:text-lg mt-2">
            Create the factory account and its company profile
          </p>
        </div>
      </div>

      <Card className="border-2 shadow-lg">
        <CardHeader>
          <CardTitle>Factory Information</CardTitle>
          <CardDescription>
            The owner signs in to the supplier portal with this email and password
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
            {error && (
              <div className="rounded-md bg-destructive/15 p-3 text-sm text-destructive">
                {error}
              </div>
            )}

            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="name">Owner Name *</Label>
                <Input id="name" {...register("name")} placeholder="Ahmed Mohamed" />
                {errors.name && (
                  <p className="text-sm text-destructive">{errors.name.message}</p>
                )}
              </div>

              <div className="space-y-2">
                <Label htmlFor="email">Email *</Label>
                <Input
                  id="email"
                  type="email"
                  {...register("email")}
                  placeholder="factory@example.com"
                />
                {errors.email && (
                  <p className="text-sm text-destructive">{errors.email.message}</p>
                )}
              </div>

              <div className="space-y-2">
                <Label htmlFor="phone">Phone Number *</Label>
                <Input id="phone" {...register("phone")} placeholder="01000000000" />
                {errors.phone && (
                  <p className="text-sm text-destructive">{errors.phone.message}</p>
                )}
              </div>

              <div className="space-y-2">
                <Label htmlFor="password">Password *</Label>
                <Input id="password" type="password" {...register("password")} />
                {errors.password && (
                  <p className="text-sm text-destructive">{errors.password.message}</p>
                )}
              </div>
            </div>

            <div className="space-y-2">
              <Label htmlFor="companyName">Company Name *</Label>
              <Input
                id="companyName"
                {...register("companyName")}
                placeholder="مصنع الكبائن"
              />
              {errors.companyName && (
                <p className="text-sm text-destructive">
                  {errors.companyName.message}
                </p>
              )}
            </div>

            <div className="space-y-2">
              <Label htmlFor="description">Description</Label>
              <Textarea id="description" rows={3} {...register("description")} />
            </div>

            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="commercialRecord">Commercial Record</Label>
                <Input id="commercialRecord" {...register("commercialRecord")} />
              </div>

              <div className="space-y-2">
                <Label htmlFor="taxId">Tax ID</Label>
                <Input id="taxId" {...register("taxId")} />
              </div>
            </div>

            <div className="space-y-2">
              <Label htmlFor="address">Address</Label>
              <Input id="address" {...register("address")} />
            </div>

            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="city">City</Label>
                <Input id="city" {...register("city")} placeholder="Cairo" />
              </div>

              <div className="space-y-2">
                <Label htmlFor="governorate">Governorate</Label>
                <Input id="governorate" {...register("governorate")} placeholder="Cairo" />
              </div>
            </div>

            <p className="text-sm text-muted-foreground">
              The factory sets up its own materials, floors, door styles and pricing
              from the supplier portal. It stays hidden from customers until it is
              verified and has pricing.
            </p>

            <div className="flex justify-end gap-2 pt-2">
              <Button variant="outline" type="button" asChild>
                <Link href="/dashboard/cabin-manufacturers">Cancel</Link>
              </Button>
              <Button type="submit" disabled={loading}>
                {loading ? <ButtonLoading /> : "Create Factory"}
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
