"use client";

import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import Image from "next/image";
import { useCartStore } from "@/lib/store/cart.store";
import { useAuthStore } from "@/lib/store/auth.store";
import { apiClient } from "@/lib/api/client";
import { Card, CardContent } from "@/components/ui/card";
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
import { Skeleton } from "@/components/ui/skeleton";
import { useI18n } from "@/lib/i18n";
import { formatCurrency } from "@/lib/utils";
import { toast } from "react-hot-toast";
import {
  Truck,
  User,
  Wallet,
  ShieldCheck,
  Lock,
  CheckCircle2,
  Info,
} from "lucide-react";

type PaymentMethod = "CASH_ON_DELIVERY";

export default function CheckoutPage() {
  const router = useRouter();
  const { t, locale } = useI18n();
  const { items, getTotal, clearCart } = useCartStore();
  const { user, token, fetchUser } = useAuthStore();
  const [mounted, setMounted] = useState(false);
  const [loading, setLoading] = useState(false);
  const [orderSubmitted, setOrderSubmitted] = useState(false); // Track if order was just submitted
  const [formData, setFormData] = useState({
    fullName: "",
    phone: "",
    email: "",
    street: "",
    city: "",
    governorate: "",
    postalCode: "",
    destinationSectionId: "",
  });
  const [sections, setSections] = useState<
    Array<{ id: string; name: string; nameAr?: string }>
  >([]);

  // Update form data when user is loaded
  useEffect(() => {
    if (user) {
      setFormData((prev) => ({
        ...prev,
        fullName: user.name || prev.fullName,
        phone: user.phone || prev.phone,
        email: user.email || prev.email,
      }));
    }
  }, [user]);

  useEffect(() => {
    setMounted(true);
  }, []);

  // Load sections (Egypt governorates)
  useEffect(() => {
    const loadSections = async () => {
      try {
        // Try to get all sections first (simpler)
        const allSections = await apiClient.getSections();
        // Filter for Egypt sections (should be all if only Egypt exists)
        setSections(allSections);
      } catch (error) {
        console.error("Failed to load sections:", error);
        // Fallback: try to get by country if we can get country list
        try {
          const apiUrl =
            process.env.NEXT_PUBLIC_API_URL || "http://localhost:4422/api/v1";
          const response = await fetch(`${apiUrl}/sections/countries/all`);
          if (response.ok) {
            const countries = await response.json();
            if (Array.isArray(countries)) {
              const egypt = countries.find((c: any) => c.code === "EG");
              if (egypt) {
                const sectionsData = await apiClient.getSectionsByCountry(
                  egypt.id
                );
                setSections(sectionsData);
              }
            }
          }
        } catch (fallbackError) {
          console.error("Failed to load sections (fallback):", fallbackError);
        }
      }
    };
    loadSections();
  }, []);

  // Wait for hydration before checking auth/items
  useEffect(() => {
    if (!mounted) return;

    // Check if user is logged in (check token first)
    if (!token) {
      router.push("/login?redirect=/checkout");
      return;
    }

    // If token exists but no user, try to fetch user
    if (token && !user) {
      fetchUser().catch(() => {
        router.push("/login?redirect=/checkout");
      });
      return;
    }

    // Check if cart is empty (only after mounted and user is loaded)
    // Don't redirect if order was just submitted (cart will be cleared)
    if (user && items.length === 0 && !orderSubmitted) {
      router.replace("/cart");
      return;
    }
  }, [mounted, items.length, user, token, router, fetchUser, orderSubmitted]);

  const subtotal = getTotal();

  // Loading skeleton while hydrating / checking auth / empty cart
  if (!mounted || !token || (token && !user) || items.length === 0) {
    return (
      <div className="container px-4 py-8 sm:px-6 lg:px-8 lg:py-10">
        <Skeleton className="h-9 w-48" />
        <div className="mt-8 grid gap-6 lg:gap-8 xl:grid-cols-[1fr,380px]">
          <div className="space-y-6">
            <Skeleton className="h-64 w-full rounded-xl" />
            <Skeleton className="h-44 w-full rounded-xl" />
          </div>
          <Skeleton className="h-80 w-full rounded-xl" />
        </div>
      </div>
    );
  }

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const { name, value } = e.target;
    setFormData((prev) => ({ ...prev, [name]: value }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setOrderSubmitted(true); // Mark that order is being submitted
    const toastId = toast.loading(
      locale === "ar" ? "جارٍ إنشاء الطلب…" : "Creating order…"
    );
    try {
      const response = await apiClient.createOrder({
        items: items.map((ci) => ({
          itemId: ci.item.id,
          quantity: ci.quantity,
        })),
        paymentMethod: "CASH_ON_DELIVERY",
        shippingAddress: formData,
        billingAddress: formData,
        shippingCost: 0,
        destinationSectionId: formData.destinationSectionId || undefined,
      });

      toast.success(
        locale === "ar"
          ? "تم إنشاء الطلب بنجاح"
          : "Order created successfully",
        { id: toastId }
      );
      clearCart(); // Clear cart after successful order creation
      router.push("/orders");
    } catch (error: any) {
      setOrderSubmitted(false); // Reset flag on error
      toast.error(
        error?.response?.data?.message ||
          (locale === "ar" ? "فشل إنشاء الطلب" : "Failed to create order"),
        {
          id: toastId,
        }
      );
    } finally {
      setLoading(false);
    }
  };

  const itemName = (ci: (typeof items)[number]) =>
    locale === "ar" ? ci.item.nameAr || ci.item.name : ci.item.name;

  const sectionTitle = (
    icon: React.ReactNode,
    step: number,
    title: string,
    description?: string
  ) => (
    <div className="mb-5 flex items-start gap-3">
      <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-accent text-accent-foreground">
        {icon}
      </div>
      <div>
        <div className="flex items-center gap-2">
          <span className="text-xs font-semibold text-muted-foreground tabular-nums">
            {locale === "ar" ? `الخطوة ${step}` : `Step ${step}`}
          </span>
        </div>
        <h2 className="text-lg font-semibold tracking-tight">{title}</h2>
        {description && (
          <p className="mt-0.5 text-sm text-muted-foreground">{description}</p>
        )}
      </div>
    </div>
  );

  return (
    <div className="container px-4 py-8 sm:px-6 lg:px-8 lg:py-10">
      {/* Header */}
      <div className="mb-8">
        <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">
          {t.cart.checkout}
        </h1>
        <p className="mt-1 text-sm text-muted-foreground">
          {locale === "ar"
            ? "أكمل بيانات الطلب لإتمامه بشكل آمن."
            : "Complete your order details to place it securely."}
        </p>
      </div>

      <form onSubmit={handleSubmit}>
        <div className="grid gap-6 lg:gap-8 xl:grid-cols-[1fr,380px]">
          {/* Left column — form sections */}
          <div className="min-w-0 space-y-6">
            {/* Contact */}
            <Card>
              <CardContent className="p-6">
                {sectionTitle(
                  <User className="h-4 w-4" />,
                  1,
                  locale === "ar" ? "بيانات التواصل" : "Contact details",
                  locale === "ar"
                    ? "سنستخدمها لتأكيد طلبك."
                    : "We'll use these to confirm your order."
                )}
                <div className="space-y-4">
                  <div className="grid gap-4 md:grid-cols-2">
                    <div className="space-y-1.5">
                      <Label htmlFor="fullName">
                        {locale === "ar" ? "الاسم الكامل" : "Full name"}
                      </Label>
                      <Input
                        id="fullName"
                        name="fullName"
                        value={formData.fullName}
                        onChange={handleChange}
                        required
                        placeholder={
                          locale === "ar" ? "محمد أحمد" : "John Doe"
                        }
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="phone">
                        {locale === "ar" ? "رقم الهاتف" : "Phone"}
                      </Label>
                      <Input
                        id="phone"
                        name="phone"
                        type="tel"
                        value={formData.phone}
                        onChange={handleChange}
                        required
                        placeholder={
                          locale === "ar" ? "01xxxxxxxxx" : "01xxxxxxxxx"
                        }
                      />
                    </div>
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="email">
                      {locale === "ar" ? "البريد الإلكتروني" : "Email"}
                    </Label>
                    <Input
                      id="email"
                      name="email"
                      type="email"
                      value={formData.email}
                      onChange={handleChange}
                      required
                      placeholder="name@company.com"
                    />
                  </div>
                </div>
              </CardContent>
            </Card>

            {/* Shipping */}
            <Card>
              <CardContent className="p-6">
                {sectionTitle(
                  <Truck className="h-4 w-4" />,
                  2,
                  locale === "ar" ? "عنوان الشحن" : "Shipping address",
                  locale === "ar"
                    ? "أين نوصّل قطع الغيار؟"
                    : "Where should we deliver the parts?"
                )}
                <div className="space-y-4">
                  <div className="space-y-1.5">
                    <Label htmlFor="street">
                      {locale === "ar" ? "الشارع / العنوان" : "Street address"}
                    </Label>
                    <Input
                      id="street"
                      name="street"
                      value={formData.street}
                      onChange={handleChange}
                      required
                      placeholder={
                        locale === "ar"
                          ? "اسم الشارع، رقم المبنى"
                          : "Street name, building no."
                      }
                    />
                  </div>
                  <div className="grid gap-4 md:grid-cols-2">
                    <div className="space-y-1.5">
                      <Label htmlFor="city">
                        {locale === "ar" ? "المدينة" : "City"}
                      </Label>
                      <Input
                        id="city"
                        name="city"
                        value={formData.city}
                        onChange={handleChange}
                        required
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="destinationSectionId">
                        {locale === "ar"
                          ? "المحافظة / المنطقة"
                          : "Governorate / Section"}
                      </Label>
                      <Select
                        value={formData.destinationSectionId}
                        onValueChange={(value) => {
                          const selectedSection = sections.find(
                            (s) => s.id === value
                          );
                          setFormData((prev) => ({
                            ...prev,
                            destinationSectionId: value,
                            governorate:
                              selectedSection?.name || prev.governorate,
                          }));
                        }}
                        required
                      >
                        <SelectTrigger id="destinationSectionId">
                          <SelectValue
                            placeholder={
                              locale === "ar"
                                ? "اختر المحافظة"
                                : "Select governorate"
                            }
                          />
                        </SelectTrigger>
                        <SelectContent>
                          {sections.map((section) => (
                            <SelectItem key={section.id} value={section.id}>
                              {locale === "ar"
                                ? section.nameAr || section.name
                                : section.name}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="postalCode">
                      {locale === "ar" ? "الرمز البريدي" : "Postal code"}
                      <span className="ms-1 font-normal text-muted-foreground">
                        {locale === "ar" ? "(اختياري)" : "(optional)"}
                      </span>
                    </Label>
                    <Input
                      id="postalCode"
                      name="postalCode"
                      value={formData.postalCode}
                      onChange={handleChange}
                    />
                  </div>
                </div>
              </CardContent>
            </Card>

            {/* Payment method */}
            <Card>
              <CardContent className="p-6">
                {sectionTitle(
                  <Wallet className="h-4 w-4" />,
                  3,
                  locale === "ar" ? "طريقة الدفع" : "Payment method"
                )}
                {/* Single available method, styled like a selected radio option */}
                <div className="flex items-start gap-3 rounded-lg border border-primary bg-accent/40 p-4">
                  <div className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border-2 border-primary">
                    <span className="h-2.5 w-2.5 rounded-full bg-primary" />
                  </div>
                  <div className="flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold">
                        {locale === "ar"
                          ? "الدفع عند الاستلام"
                          : "Cash on delivery"}
                      </span>
                      <CheckCircle2 className="h-4 w-4 text-primary" />
                    </div>
                    <p className="mt-1 text-sm text-muted-foreground">
                      {locale === "ar"
                        ? "يتم تحصيل المبلغ عند وصول طلبك."
                        : "Payment is collected when your order arrives."}
                    </p>
                  </div>
                </div>
              </CardContent>
            </Card>
          </div>

          {/* Right column — sticky summary */}
          <div className="xl:min-w-0">
            <Card className="lg:sticky lg:top-24">
              <CardContent className="p-6">
                <h2 className="text-lg font-semibold tracking-tight">
                  {locale === "ar" ? "ملخص الطلب" : "Order summary"}
                </h2>

                {/* Items */}
                <ul className="mt-5 max-h-64 space-y-3 overflow-auto pe-1">
                  {items.map((ci) => (
                    <li key={ci.item.id} className="flex items-center gap-3">
                      <div className="relative h-12 w-12 shrink-0 overflow-hidden rounded-lg border border-border bg-surface">
                        <Image
                          src={
                            ci.item.images?.[0] || "/placeholder-product.svg"
                          }
                          alt={itemName(ci) || ""}
                          fill
                          sizes="48px"
                          className="object-cover"
                        />
                        <span className="absolute -end-1.5 -top-1.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-primary px-1 text-[11px] font-semibold text-primary-foreground tabular-nums">
                          {ci.quantity}
                        </span>
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-medium">
                          {itemName(ci)}
                        </p>
                        <p className="text-xs text-muted-foreground tabular-nums">
                          {formatCurrency(ci.price || ci.item.finalPrice || 0)}{" "}
                          × {ci.quantity}
                        </p>
                      </div>
                      <span className="shrink-0 text-sm font-medium tabular-nums">
                        {formatCurrency(
                          (ci.price || ci.item.finalPrice || 0) * ci.quantity
                        )}
                      </span>
                    </li>
                  ))}
                </ul>

                {/* Totals */}
                <dl className="mt-5 space-y-3 border-t border-border pt-5 text-sm">
                  <div className="flex items-center justify-between">
                    <dt className="text-muted-foreground">{t.cart.subtotal}</dt>
                    <dd className="font-medium tabular-nums">
                      {formatCurrency(subtotal)}
                    </dd>
                  </div>
                  <div className="flex items-center justify-between">
                    <dt className="text-muted-foreground">{t.cart.shipping}</dt>
                    <dd className="text-muted-foreground">
                      {locale === "ar" ? "يُحدّد لاحقًا" : "Set later"}
                    </dd>
                  </div>
                  <div className="flex items-center justify-between">
                    <dt className="text-muted-foreground">{t.cart.tax}</dt>
                    <dd className="text-muted-foreground">
                      {locale === "ar" ? "غير شامل" : "Not included"}
                    </dd>
                  </div>
                </dl>

                <div className="mt-4 flex items-center justify-between border-t border-border pt-4">
                  <span className="text-sm font-semibold">{t.cart.total}</span>
                  <span className="text-xl font-semibold tabular-nums">
                    {formatCurrency(subtotal)}
                  </span>
                </div>

                {/* Notes */}
                <div className="mt-4 flex items-start gap-2 rounded-lg bg-info-soft px-3 py-2.5 text-xs text-info">
                  <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                  <span className="leading-relaxed">
                    {locale === "ar"
                      ? "السعر غير شامل مصاريف الشحن (تُحدّد لاحقًا) ولا الضريبة."
                      : "Price excludes shipping (set later) and tax."}
                  </span>
                </div>

                <Button
                  type="submit"
                  size="lg"
                  className="mt-6 w-full"
                  disabled={loading}
                >
                  {loading ? (
                    locale === "ar" ? (
                      "جارٍ المعالجة…"
                    ) : (
                      "Processing…"
                    )
                  ) : (
                    <>
                      <Lock className="h-4 w-4" />
                      {locale === "ar" ? "تأكيد الطلب" : "Place order"}
                    </>
                  )}
                </Button>

                {/* Trust microcopy */}
                <div className="mt-5 space-y-2.5 border-t border-border pt-5 text-xs text-muted-foreground">
                  <div className="flex items-center gap-2">
                    <ShieldCheck className="h-4 w-4 shrink-0 text-success" />
                    <span>
                      {locale === "ar"
                        ? "موردون موثّقون ومعتمدون"
                        : "Verified, certified suppliers"}
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <Lock className="h-4 w-4 shrink-0 text-success" />
                    <span>
                      {locale === "ar"
                        ? "بياناتك محميّة وآمنة"
                        : "Your details are protected & secure"}
                    </span>
                  </div>
                </div>
              </CardContent>
            </Card>
          </div>
        </div>
      </form>
    </div>
  );
}
