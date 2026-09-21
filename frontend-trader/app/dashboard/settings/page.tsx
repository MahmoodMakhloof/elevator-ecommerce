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
import { Loader2, Save, Lock, User, Upload, X, Bell } from "lucide-react";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import Image from "next/image";
import { useI18n } from "@/lib/i18n";
import { canUsePortal } from "@/lib/portal-access";
import { WhatsAppNotificationsCard } from "@/components/settings/WhatsAppNotificationsCard";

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
  const { t } = useI18n();
  const { user, checkAuth } = useAuthStore();
  const [loading, setLoading] = useState(true);
  const [trader, setTrader] = useState<any>(null);
  const [savingProfile, setSavingProfile] = useState(false);
  const [savingUser, setSavingUser] = useState(false);
  const [changingPassword, setChangingPassword] = useState(false);
  const [logoFile, setLogoFile] = useState<File | null>(null);
  const [logoPreview, setLogoPreview] = useState<string | null>(null);
  const [uploadingLogo, setUploadingLogo] = useState(false);
  const [sections, setSections] = useState<Array<{ id: string; name: string; nameAr?: string; countryId: string }>>([]);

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

      // Load sections for pickup location dropdown
      await loadSections();
    } catch (error) {
      console.error("Error loading data:", error);
      toast.error(t.common.error);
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
          toast.error(t.common.error);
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
      toast.success(t.settings.companyUpdated);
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
        toast.error(t.common.error);
        return;
      }
      // Validate file size (max 5MB)
      if (file.size > 5 * 1024 * 1024) {
        toast.error(t.common.error);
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
      toast.success(t.settings.profileUpdated);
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
      toast.success(t.settings.passwordChanged);
      passwordForm.reset();
    } catch (error: any) {
      const message = error.response?.data?.message || error.message || "Failed to change password";
      toast.error(message);
    } finally {
      setChangingPassword(false);
    }
  };

  // Both portal audiences (suppliers and cabin factories) get notifications.
  const showNotifications = canUsePortal(user?.role);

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
          {t.settings.title}
        </h1>
        <p className="text-muted-foreground mt-2">{t.settings.profile}</p>
      </div>

      <Tabs defaultValue="trader" className="space-y-6">
        <TabsList className={`grid h-auto w-full ${showNotifications ? "grid-cols-2 sm:grid-cols-4" : "grid-cols-3"}`}>
          <TabsTrigger value="trader">
            <User className="mr-2 h-4 w-4" />
            {t.settings.company}
          </TabsTrigger>
          <TabsTrigger value="account">
            <User className="mr-2 h-4 w-4" />
            {t.settings.profile}
          </TabsTrigger>
          <TabsTrigger value="password">
            <Lock className="mr-2 h-4 w-4" />
            {t.settings.security}
          </TabsTrigger>
          {showNotifications && (
            <TabsTrigger value="notifications">
              <Bell className="mr-2 h-4 w-4" />
              {t.settings.notifications}
            </TabsTrigger>
          )}
        </TabsList>

        {/* Trader Profile Tab */}
        <TabsContent value="trader">
          <Card className="border-2 shadow-lg">
            <CardHeader>
              <CardTitle>{t.settings.company}</CardTitle>
              <CardDescription>{t.settings.companyInfoDescription}</CardDescription>
            </CardHeader>
            <CardContent>
              <form onSubmit={traderForm.handleSubmit(onTraderProfileSubmit)} className="space-y-6">
                {/* Logo Upload */}
                <div className="space-y-2">
                  <Label>{t.settings.companyLogo}</Label>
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
                        {t.settings.uploadLogo}
                      </p>
                    </div>
                  </div>
                </div>

                <div className="grid gap-4 md:grid-cols-2">
                  <div className="space-y-2">
                    <Label htmlFor="companyName">{t.settings.companyName} *</Label>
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
                    <Label htmlFor="phone">{t.settings.phone} *</Label>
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
                    <Label htmlFor="description">{t.settings.companyDescription}</Label>
                    <Textarea
                      id="description"
                      className="min-h-[100px]"
                      {...traderForm.register("description")}
                    />
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="descriptionAr">{t.settings.companyDescription} (عربي)</Label>
                    <Textarea
                      id="descriptionAr"
                      className="min-h-[100px]"
                      {...traderForm.register("descriptionAr")}
                    />
                  </div>
                </div>

                <div className="grid gap-4 md:grid-cols-2">
                  <div className="space-y-2">
                    <Label htmlFor="commercialRecord">{t.settings.commercialRecord}</Label>
                    <Input
                      id="commercialRecord"
                      {...traderForm.register("commercialRecord")}
                    />
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="taxId">{t.settings.taxId}</Label>
                    <Input
                      id="taxId"
                      {...traderForm.register("taxId")}
                    />
                  </div>
                </div>

                <div className="grid gap-4 md:grid-cols-3">
                  <div className="space-y-2">
                    <Label htmlFor="address">{t.settings.address}</Label>
                    <Input
                      id="address"
                      {...traderForm.register("address")}
                    />
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="city">{t.settings.city}</Label>
                    <Input
                      id="city"
                      {...traderForm.register("city")}
                    />
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="governorate">{t.settings.governorate}</Label>
                    <Input
                      id="governorate"
                      {...traderForm.register("governorate")}
                    />
                  </div>
                </div>

                <div className="space-y-2">
                  <Label htmlFor="pickupSectionId">{t.settings.pickupLocation}</Label>
                  <Select
                    value={traderForm.watch("pickupSectionId") || "__none__"}
                    onValueChange={(value) => traderForm.setValue("pickupSectionId", value === "__none__" ? undefined : value)}
                  >
                    <SelectTrigger id="pickupSectionId">
                      <SelectValue placeholder={t.settings.selectPickupLocation} />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="__none__">{t.settings.selectPickupLocation}</SelectItem>
                      {sections.map((section) => (
                        <SelectItem key={section.id} value={section.id}>
                          {section.nameAr || section.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <p className="text-xs text-muted-foreground">
                    {t.settings.selectPickupLocation}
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
                      {t.common.save}
                    </>
                  )}
                </Button>
              </form>
            </CardContent>
          </Card>
        </TabsContent>

        {/* Account Tab */}
        <TabsContent value="account">
          <Card className="border-2 shadow-lg">
            <CardHeader>
              <CardTitle>{t.settings.profile}</CardTitle>
              <CardDescription>{t.settings.profileDescription}</CardDescription>
            </CardHeader>
            <CardContent>
              <form onSubmit={userForm.handleSubmit(onUserProfileSubmit)} className="space-y-6">
                <div className="grid gap-4 md:grid-cols-2">
                  <div className="space-y-2">
                    <Label htmlFor="name">{t.settings.name} *</Label>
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
                    <Label htmlFor="email">{t.settings.email} *</Label>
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
                      {t.common.save}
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
              <CardTitle>{t.settings.changePassword}</CardTitle>
              <CardDescription>{t.settings.securityDescription}</CardDescription>
            </CardHeader>
            <CardContent>
              <form onSubmit={passwordForm.handleSubmit(onPasswordSubmit)} className="space-y-6">
                <div className="space-y-2">
                  <Label htmlFor="currentPassword">{t.settings.currentPassword} *</Label>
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
                    <Label htmlFor="newPassword">{t.settings.newPassword} *</Label>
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
                    <Label htmlFor="confirmPassword">{t.settings.confirmPassword} *</Label>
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
                      {t.settings.changePassword}
                    </>
                  )}
                </Button>
              </form>
            </CardContent>
          </Card>
        </TabsContent>

        {/* Notifications Tab — WhatsApp link for suppliers and cabin factories alike */}
        {showNotifications && (
          <TabsContent value="notifications" className="space-y-6">
            <WhatsAppNotificationsCard />
          </TabsContent>
        )}
      </Tabs>
    </div>
  );
}
