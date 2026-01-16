"use client";

import { useState, useEffect } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import * as z from "zod";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Button } from "@/components/ui/button";
import { ButtonLoading } from "@/components/ui/loading";
import { apiClient } from "@/lib/api/client";
import { useAuthStore } from "@/lib/store/auth.store";
import { toast } from "react-hot-toast";
import { Loader2, Save, Lock, User, Upload, X, MapPin } from "lucide-react";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import Image from "next/image";

const traderProfileSchema = z.object({
  companyName: z.string().min(2, "Company name must be at least 2 characters"),
  description: z.string().optional(),
  descriptionAr: z.string().optional(),
  commercialRecord: z.string().optional(),
  taxId: z.string().optional(),
  address: z.string().optional(),
  city: z.string().optional(),
  governorate: z.string().optional(),
  phone: z.string().min(10, "Phone must be at least 10 characters"),
  pickupSectionId: z.string().optional(),
});

const userProfileSchema = z.object({
  name: z.string().min(2, "Name must be at least 2 characters"),
  email: z.string().email("Invalid email address"),
});

const passwordSchema = z.object({
  currentPassword: z.string().min(6, "Current password is required"),
  newPassword: z.string().min(6, "New password must be at least 6 characters"),
  confirmPassword: z.string().min(6, "Please confirm your password"),
}).refine((data) => data.newPassword === data.confirmPassword, {
  message: "Passwords don't match",
  path: ["confirmPassword"],
});

type TraderProfileFormData = z.infer<typeof traderProfileSchema>;
type UserProfileFormData = z.infer<typeof userProfileSchema>;
type PasswordFormData = z.infer<typeof passwordSchema>;

export default function SettingsPage() {
  const { user, checkAuth } = useAuthStore();
  const [loading, setLoading] = useState(true);
  const [trader, setTrader] = useState<any>(null);
  const [savingProfile, setSavingProfile] = useState(false);
  const [savingUser, setSavingUser] = useState(false);
  const [changingPassword, setChangingPassword] = useState(false);
  const [savingSections, setSavingSections] = useState(false);
  const [logoFile, setLogoFile] = useState<File | null>(null);
  const [logoPreview, setLogoPreview] = useState<string | null>(null);
  const [uploadingLogo, setUploadingLogo] = useState(false);
  const [sections, setSections] = useState<Array<{ id: string; name: string; nameAr?: string; countryId: string }>>([]);
  const [mySections, setMySections] = useState<string[]>([]);
  const [selectedSectionIds, setSelectedSectionIds] = useState<string[]>([]);

  const traderForm = useForm<TraderProfileFormData>({
    resolver: zodResolver(traderProfileSchema),
  });

  const userForm = useForm<UserProfileFormData>({
    resolver: zodResolver(userProfileSchema),
  });

  const passwordForm = useForm<PasswordFormData>({
    resolver: zodResolver(passwordSchema),
  });

  useEffect(() => {
    loadData();
  }, []);

  const loadData = async () => {
    setLoading(true);
    try {
      const traderData = await apiClient.getMyTraderProfile();
      setTrader(traderData);
      
      // Set form defaults
      traderForm.reset({
        companyName: traderData.companyName || "",
        description: traderData.description || "",
        descriptionAr: traderData.descriptionAr || "",
        commercialRecord: traderData.commercialRecord || "",
        taxId: traderData.taxId || "",
        address: traderData.address || "",
        city: traderData.city || "",
        governorate: traderData.governorate || "",
        phone: traderData.user?.phone || traderData.phone || "",
        pickupSectionId: traderData.pickupSectionId || "",
      });

      // Set logo preview if exists
      if (traderData.logo) {
        // Handle both full URLs and relative paths
        let logoUrl = traderData.logo;
        if (logoUrl.startsWith("/uploads/")) {
          const apiBaseUrl = process.env.NEXT_PUBLIC_API_URL || "http://localhost:4422";
          logoUrl = apiBaseUrl.replace("/api/v1", "") + logoUrl;
        }
        setLogoPreview(logoUrl);
      } else {
        setLogoPreview(null);
      }

      if (traderData.user) {
        userForm.reset({
          name: traderData.user.name || "",
          email: traderData.user.email || "",
        });
      }

      // Load sections
      await loadSections();
      
      // Load my sections
      try {
        const mySectionsData = await apiClient.getMySections();
        const sectionIds = Array.isArray(mySectionsData) 
          ? mySectionsData.map((s: any) => s.sectionId || s.section?.id || s.id).filter(Boolean)
          : [];
        setMySections(sectionIds);
        setSelectedSectionIds(sectionIds);
      } catch (error) {
        console.error("Error loading trader sections:", error);
        // Continue without sections - not critical
      }
    } catch (error) {
      console.error("Error loading data:", error);
      toast.error("Failed to load settings");
    } finally {
      setLoading(false);
    }
  };

  const loadSections = async () => {
    try {
      const sectionsData = await apiClient.getSections();
      setSections(Array.isArray(sectionsData) ? sectionsData : []);
    } catch (error) {
      console.error("Error loading sections:", error);
    }
  };

  const handleSectionToggle = (sectionId: string) => {
    setSelectedSectionIds((prev) =>
      prev.includes(sectionId)
        ? prev.filter((id) => id !== sectionId)
        : [...prev, sectionId]
    );
  };

  const handleSaveSections = async () => {
    setSavingSections(true);
    try {
      await apiClient.updateMySections(selectedSectionIds);
      toast.success("Service areas updated successfully");
      setMySections(selectedSectionIds);
      loadData(); // Reload to sync
    } catch (error: any) {
      const message = error.response?.data?.message || error.message || "Failed to update service areas";
      toast.error(message);
    } finally {
      setSavingSections(false);
    }
  };

  const onTraderProfileSubmit = async (data: TraderProfileFormData) => {
    setSavingProfile(true);
    try {
      let logoUrl = logoPreview;

      // Upload logo if a new file is selected
      if (logoFile) {
        setUploadingLogo(true);
        try {
          const uploadResult = await apiClient.uploadImage(logoFile);
          logoUrl = uploadResult?.url || uploadResult;
        } catch (uploadError) {
          toast.error("Failed to upload logo");
          setUploadingLogo(false);
          setSavingProfile(false);
          return;
        } finally {
          setUploadingLogo(false);
        }
      }

      await apiClient.updateTraderProfile({
        ...data,
        logo: logoUrl || undefined,
      });
      toast.success("Trader profile updated successfully");
      setLogoFile(null);
      loadData();
    } catch (error: any) {
      const message = error.response?.data?.message || error.message || "Failed to update profile";
      toast.error(message);
    } finally {
      setSavingProfile(false);
    }
  };

  const handleLogoChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      // Validate file type
      if (!file.type.startsWith("image/")) {
        toast.error("Please select an image file");
        return;
      }
      // Validate file size (max 5MB)
      if (file.size > 5 * 1024 * 1024) {
        toast.error("Image size should be less than 5MB");
        return;
      }
      setLogoFile(file);
      setLogoPreview(URL.createObjectURL(file));
    }
  };

  const removeLogo = () => {
    setLogoFile(null);
    setLogoPreview(null);
  };

  const onUserProfileSubmit = async (data: UserProfileFormData) => {
    setSavingUser(true);
    try {
      await apiClient.updateUserProfile(data);
      toast.success("User profile updated successfully");
      await checkAuth();
      loadData();
    } catch (error: any) {
      const message = error.response?.data?.message || error.message || "Failed to update profile";
      toast.error(message);
    } finally {
      setSavingUser(false);
    }
  };

  const onPasswordSubmit = async (data: PasswordFormData) => {
    setChangingPassword(true);
    try {
      await apiClient.changePassword({
        currentPassword: data.currentPassword,
        newPassword: data.newPassword,
      });
      toast.success("Password changed successfully");
      passwordForm.reset();
    } catch (error: any) {
      const message = error.response?.data?.message || error.message || "Failed to change password";
      toast.error(message);
    } finally {
      setChangingPassword(false);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center py-12">
        <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-bold tracking-tight bg-gradient-to-r from-foreground to-foreground/70 bg-clip-text text-transparent">
          Settings
        </h1>
        <p className="text-muted-foreground mt-2">Manage your account and trader profile</p>
      </div>

      <Tabs defaultValue="trader" className="space-y-6">
        <TabsList className="grid w-full grid-cols-4">
          <TabsTrigger value="trader">
            <User className="mr-2 h-4 w-4" />
            Trader Profile
          </TabsTrigger>
          <TabsTrigger value="sections">
            <MapPin className="mr-2 h-4 w-4" />
            Service Areas
          </TabsTrigger>
          <TabsTrigger value="account">
            <User className="mr-2 h-4 w-4" />
            Account
          </TabsTrigger>
          <TabsTrigger value="password">
            <Lock className="mr-2 h-4 w-4" />
            Password
          </TabsTrigger>
        </TabsList>

        {/* Trader Profile Tab */}
        <TabsContent value="trader">
          <Card className="border-2 shadow-lg">
            <CardHeader>
              <CardTitle>Trader Profile</CardTitle>
              <CardDescription>Update your company information</CardDescription>
            </CardHeader>
            <CardContent>
              <form onSubmit={traderForm.handleSubmit(onTraderProfileSubmit)} className="space-y-6">
                {/* Logo Upload */}
                <div className="space-y-2">
                  <Label>Company Logo</Label>
                  <div className="flex items-center gap-4">
                    {logoPreview ? (
                      <div className="relative">
                        <div className="relative h-24 w-24 rounded-lg overflow-hidden border-2 border-primary/20 bg-muted">
                          {logoPreview.startsWith("http") || logoPreview.startsWith("/") ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img
                              src={logoPreview}
                              alt="Company logo"
                              className="w-full h-full object-cover"
                              onError={(e) => {
                                console.error("Failed to load logo:", logoPreview);
                                e.currentTarget.style.display = "none";
                              }}
                            />
                          ) : (
                            <Image
                              src={logoPreview}
                              alt="Company logo"
                              fill
                              className="object-cover"
                              unoptimized
                              onError={() => {
                                console.error("Failed to load logo:", logoPreview);
                              }}
                            />
                          )}
                        </div>
                        <Button
                          type="button"
                          variant="destructive"
                          size="icon"
                          className="absolute -top-2 -right-2 h-6 w-6 rounded-full"
                          onClick={removeLogo}
                        >
                          <X className="h-4 w-4" />
                        </Button>
                      </div>
                    ) : (
                      <div className="h-24 w-24 rounded-lg border-2 border-dashed border-muted-foreground/25 flex items-center justify-center bg-muted/50">
                        <Upload className="h-8 w-8 text-muted-foreground/50" />
                      </div>
                    )}
                    <div className="flex-1">
                      <Input
                        type="file"
                        accept="image/*"
                        onChange={handleLogoChange}
                        className="cursor-pointer"
                        disabled={uploadingLogo}
                      />
                      <p className="text-xs text-muted-foreground mt-1">
                        Recommended: Square image, max 5MB (JPG, PNG)
                      </p>
                    </div>
                  </div>
                </div>

                <div className="grid gap-4 md:grid-cols-2">
                  <div className="space-y-2">
                    <Label htmlFor="companyName">Company Name *</Label>
                    <Input
                      id="companyName"
                      {...traderForm.register("companyName")}
                    />
                    {traderForm.formState.errors.companyName && (
                      <p className="text-sm text-destructive">
                        {traderForm.formState.errors.companyName.message}
                      </p>
                    )}
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="phone">Phone *</Label>
                    <Input
                      id="phone"
                      type="tel"
                      {...traderForm.register("phone")}
                    />
                    {traderForm.formState.errors.phone && (
                      <p className="text-sm text-destructive">
                        {traderForm.formState.errors.phone.message}
                      </p>
                    )}
                  </div>
                </div>

                <div className="grid gap-4 md:grid-cols-2">
                  <div className="space-y-2">
                    <Label htmlFor="description">Description</Label>
                    <Textarea
                      id="description"
                      className="min-h-[100px]"
                      {...traderForm.register("description")}
                    />
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="descriptionAr">Description (Arabic)</Label>
                    <Textarea
                      id="descriptionAr"
                      className="min-h-[100px]"
                      {...traderForm.register("descriptionAr")}
                    />
                  </div>
                </div>

                <div className="grid gap-4 md:grid-cols-2">
                  <div className="space-y-2">
                    <Label htmlFor="commercialRecord">Commercial Record</Label>
                    <Input
                      id="commercialRecord"
                      {...traderForm.register("commercialRecord")}
                    />
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="taxId">Tax ID</Label>
                    <Input
                      id="taxId"
                      {...traderForm.register("taxId")}
                    />
                  </div>
                </div>

                <div className="grid gap-4 md:grid-cols-3">
                  <div className="space-y-2">
                    <Label htmlFor="address">Address</Label>
                    <Input
                      id="address"
                      {...traderForm.register("address")}
                    />
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="city">City</Label>
                    <Input
                      id="city"
                      {...traderForm.register("city")}
                    />
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="governorate">Governorate</Label>
                    <Input
                      id="governorate"
                      {...traderForm.register("governorate")}
                    />
                  </div>
                </div>

                <div className="space-y-2">
                  <Label htmlFor="pickupSectionId">Pickup Location (Governorate)</Label>
                  <Select
                    value={traderForm.watch("pickupSectionId") || "__none__"}
                    onValueChange={(value) => traderForm.setValue("pickupSectionId", value === "__none__" ? undefined : value)}
                  >
                    <SelectTrigger id="pickupSectionId">
                      <SelectValue placeholder="Select pickup location" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="__none__">None (will use first service area)</SelectItem>
                      {sections.map((section) => (
                        <SelectItem key={section.id} value={section.id}>
                          {section.nameAr || section.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <p className="text-xs text-muted-foreground">
                    Your primary warehouse/pickup location. Used for calculating shipping distances.
                  </p>
                </div>

                <Button
                  type="submit"
                  disabled={savingProfile}
                  className="shadow-lg hover:shadow-xl transition-all duration-300"
                >
                  {savingProfile ? (
                    <ButtonLoading />
                  ) : (
                    <>
                      <Save className="mr-2 h-4 w-4" />
                      Save Changes
                    </>
                  )}
                </Button>
              </form>
            </CardContent>
          </Card>
        </TabsContent>

        {/* Sections Tab */}
        <TabsContent value="sections">
          <Card className="border-2 shadow-lg">
            <CardHeader>
              <CardTitle>Service Areas (Governorates/Regions)</CardTitle>
              <CardDescription>
                Select the areas where you can provide delivery service. This affects order assignment and shipping cost calculation.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <div className="space-y-6">
                {sections.length === 0 ? (
                  <div className="text-center py-8 text-muted-foreground">
                    <Loader2 className="h-8 w-8 animate-spin mx-auto mb-2" />
                    <p>Loading sections...</p>
                  </div>
                ) : (
                  <div className="space-y-4">
                    <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
                      {sections.map((section) => (
                        <div
                          key={section.id}
                          className="flex items-center space-x-2 p-3 border rounded-lg hover:bg-muted/50 transition-colors"
                        >
                          <input
                            type="checkbox"
                            id={`section-${section.id}`}
                            checked={selectedSectionIds.includes(section.id)}
                            onChange={() => handleSectionToggle(section.id)}
                            className="h-4 w-4 rounded border-gray-300 text-primary focus:ring-primary"
                          />
                          <Label
                            htmlFor={`section-${section.id}`}
                            className="flex-1 cursor-pointer font-medium"
                          >
                            {section.nameAr || section.name}
                            {section.nameAr && (
                              <span className="text-xs text-muted-foreground ml-1">
                                ({section.name})
                              </span>
                            )}
                          </Label>
                        </div>
                      ))}
                    </div>

                    {selectedSectionIds.length > 0 && (
                      <div className="p-4 bg-muted/50 rounded-lg">
                        <p className="text-sm font-medium mb-1">
                          Selected: {selectedSectionIds.length} {selectedSectionIds.length === 1 ? "area" : "areas"}
                        </p>
                        <p className="text-xs text-muted-foreground">
                          You will receive orders from customers in these areas based on availability and pricing.
                        </p>
                      </div>
                    )}

                    <Button
                      onClick={handleSaveSections}
                      disabled={savingSections}
                      className="shadow-lg hover:shadow-xl transition-all duration-300"
                    >
                      {savingSections ? (
                        <ButtonLoading />
                      ) : (
                        <>
                          <Save className="mr-2 h-4 w-4" />
                          Save Service Areas
                        </>
                      )}
                    </Button>
                  </div>
                )}
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        {/* Account Tab */}
        <TabsContent value="account">
          <Card className="border-2 shadow-lg">
            <CardHeader>
              <CardTitle>Account Information</CardTitle>
              <CardDescription>Update your personal information</CardDescription>
            </CardHeader>
            <CardContent>
              <form onSubmit={userForm.handleSubmit(onUserProfileSubmit)} className="space-y-6">
                <div className="grid gap-4 md:grid-cols-2">
                  <div className="space-y-2">
                    <Label htmlFor="name">Full Name *</Label>
                    <Input
                      id="name"
                      {...userForm.register("name")}
                    />
                    {userForm.formState.errors.name && (
                      <p className="text-sm text-destructive">
                        {userForm.formState.errors.name.message}
                      </p>
                    )}
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="email">Email *</Label>
                    <Input
                      id="email"
                      type="email"
                      {...userForm.register("email")}
                    />
                    {userForm.formState.errors.email && (
                      <p className="text-sm text-destructive">
                        {userForm.formState.errors.email.message}
                      </p>
                    )}
                  </div>
                </div>

                <Button
                  type="submit"
                  disabled={savingUser}
                  className="shadow-lg hover:shadow-xl transition-all duration-300"
                >
                  {savingUser ? (
                    <ButtonLoading />
                  ) : (
                    <>
                      <Save className="mr-2 h-4 w-4" />
                      Save Changes
                    </>
                  )}
                </Button>
              </form>
            </CardContent>
          </Card>
        </TabsContent>

        {/* Password Tab */}
        <TabsContent value="password">
          <Card className="border-2 shadow-lg">
            <CardHeader>
              <CardTitle>Change Password</CardTitle>
              <CardDescription>Update your password to keep your account secure</CardDescription>
            </CardHeader>
            <CardContent>
              <form onSubmit={passwordForm.handleSubmit(onPasswordSubmit)} className="space-y-6">
                <div className="space-y-2">
                  <Label htmlFor="currentPassword">Current Password *</Label>
                  <Input
                    id="currentPassword"
                    type="password"
                    {...passwordForm.register("currentPassword")}
                  />
                  {passwordForm.formState.errors.currentPassword && (
                    <p className="text-sm text-destructive">
                      {passwordForm.formState.errors.currentPassword.message}
                    </p>
                  )}
                </div>

                <div className="grid gap-4 md:grid-cols-2">
                  <div className="space-y-2">
                    <Label htmlFor="newPassword">New Password *</Label>
                    <Input
                      id="newPassword"
                      type="password"
                      {...passwordForm.register("newPassword")}
                    />
                    {passwordForm.formState.errors.newPassword && (
                      <p className="text-sm text-destructive">
                        {passwordForm.formState.errors.newPassword.message}
                      </p>
                    )}
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="confirmPassword">Confirm New Password *</Label>
                    <Input
                      id="confirmPassword"
                      type="password"
                      {...passwordForm.register("confirmPassword")}
                    />
                    {passwordForm.formState.errors.confirmPassword && (
                      <p className="text-sm text-destructive">
                        {passwordForm.formState.errors.confirmPassword.message}
                      </p>
                    )}
                  </div>
                </div>

                <Button
                  type="submit"
                  disabled={changingPassword}
                  className="shadow-lg hover:shadow-xl transition-all duration-300"
                >
                  {changingPassword ? (
                    <ButtonLoading />
                  ) : (
                    <>
                      <Lock className="mr-2 h-4 w-4" />
                      Change Password
                    </>
                  )}
                </Button>
              </form>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}
