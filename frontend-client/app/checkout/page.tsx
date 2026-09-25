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
import { GuidancePanel } from "@/components/ui/guidance-panel";
import { ProductImagePlaceholder } from "@/components/product/ProductImagePlaceholder";
import { useI18n } from "@/lib/i18n";
import { formatCurrency, tFmt } from "@/lib/utils";
import {
  LoyaltyCard,
  useLoyalty,
  useLoyaltyTierName,
} from "@/components/loyalty/LoyaltyCard";
import { toast } from "react-hot-toast";
import {
  Truck,
  User,
  Wallet,
  Landmark,
  ShieldCheck,
  Lock,
  Info,
  Loader2,
  Check,
} from "lucide-react";
import { MontraGuarantee } from "@/components/shared/MontraGuarantee";
import { toGaItem, trackEvent } from "@/lib/analytics/track";
import { CONVERSION_EVENTS } from "@/lib/analytics/config";

type PaymentMethod = "CASH_ON_DELIVERY" | "BANK_TRANSFER";

export default function CheckoutPage() {
  const router = useRouter();
  const { t, locale } = useI18n();
  const { items, getTotal, clearCart, checkAvailability, applyServerShortfalls } =
    useCartStore();
  const { user, fetchUser, sessionState } = useAuthStore();
  const [mounted, setMounted] = useState(false);
  const [loading, setLoading] = useState(false);
  const [orderSubmitted, setOrderSubmitted] = useState(false); // Track if order was just submitted
  // Selectable again. This was pinned to COD, which left the entire
  // bank-transfer path — receipt upload, admin verification, the 100%
  // prepayment branch — unreachable from the storefront even though the API
  // fully supports it. Large orders already force a deposit and the same
  // admin receipt check, so nothing new is being asked of operations.
  const [paymentMethod, setPaymentMethod] =
    useState<PaymentMethod>("CASH_ON_DELIVERY");
  const [bankTransferAmount, setBankTransferAmount] = useState<"FULL" | "DEPOSIT">(
    "FULL",
  );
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
  const [savedAddresses, setSavedAddresses] = useState<Awaited<ReturnType<typeof apiClient.getSavedAddresses>>>([]);
  const [savingAddress, setSavingAddress] = useState(false);
  const [addressLabel, setAddressLabel] = useState("");
  useEffect(() => {
    if (user?.id) apiClient.getSavedAddresses().then(setSavedAddresses).catch(() => {});
  }, [user?.id]);
  const saveCurrentAddress = async () => {
    if (!formData.street.trim() || !formData.city.trim() || !formData.governorate) {
      toast.error(locale === "ar" ? "أدخل الشارع والمدينة والمحافظة أولًا" : "Enter street, city and governorate first");
      return;
    }
    setSavingAddress(true);
    try {
      await apiClient.saveAddress({ label: addressLabel.trim() || (locale === "ar" ? "عنواني" : "My address"), street: formData.street.trim(), city: formData.city.trim(), governorate: formData.governorate, zipCode: formData.postalCode, phone: formData.phone, isDefault: savedAddresses.length === 0 });
      setSavedAddresses(await apiClient.getSavedAddresses());
      toast.success(locale === "ar" ? "تم حفظ العنوان" : "Address saved");
    } catch { toast.error(locale === "ar" ? "تعذر حفظ العنوان" : "Could not save address"); }
    finally { setSavingAddress(false); }
  };
  const [sections, setSections] = useState<
    Array<{ id: string; name: string; nameAr?: string }>
  >([]);
  const [shippingEstimate, setShippingEstimate] = useState<{
    cost: number;
    minCost?: number;
    maxCost?: number;
    breakdown?: any;
  } | null>(null);
  // Loyalty profile (fetched once; null for guests / disabled program)
  const { profile: loyalty } = useLoyalty();
  const tierName = useLoyaltyTierName();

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

  // Load sections (Egypt governorates) — only ones Montra ships parts orders
  // to. `ordersEnabled` is distinct from a services governorate: a section
  // can stay open for service bookings while closed for parts shipping, or
  // vice versa, so this list must never reuse the booking wizard's coverage
  // list (see `components/services/booking/StepAddress.tsx`).
  useEffect(() => {
    const loadSections = async () => {
      try {
        const allSections = await apiClient.getSections(undefined, true);
        setSections(allSections);
      } catch (error) {
        console.error("Failed to load sections:", error);
        // Fallback: try to get by country if we can get country list. This
        // endpoint has no `ordersEnabled` filter, so filter client-side —
        // a closed governorate must never reach the checkout dropdown even
        // on this rarely-hit path.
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
                setSections(
                  Array.isArray(sectionsData)
                    ? sectionsData.filter((s: { ordersEnabled?: boolean }) => s.ordersEnabled !== false)
                    : sectionsData
                );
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

  // Estimate real shipping cost once the destination is known.
  useEffect(() => {
    if (!formData.destinationSectionId || items.length === 0) {
      setShippingEstimate(null);
      return;
    }

    let cancelled = false;
    const estimate = async () => {
      try {
        const result = await apiClient.estimateOrderShippingCost({
          items: items.map((ci) => ({
            itemId: ci.item.id,
            quantity: ci.quantity,
          })),
          destinationSectionId: formData.destinationSectionId,
        });
        if (!cancelled) {
          setShippingEstimate({ cost: result.cost || 0, breakdown: result.breakdown });
        }
      } catch (error) {
        console.error("Failed to estimate shipping:", error);
        if (!cancelled) {
          setShippingEstimate(null);
        }
      }
    };

    estimate();
    return () => {
      cancelled = true;
    };
  }, [formData.destinationSectionId, items]);

  // Wait for hydration before checking auth/items
  useEffect(() => {
    if (!mounted) return;

    // Check if user is logged in. The access token lives in an httpOnly cookie
    // and cannot be read by the client; we use the loaded user as the auth signal.
    if (!user) {
      // fetchUser never rejects; decide from the session state instead.
      if (sessionState === "anonymous") router.push("/login?redirect=/checkout");
      else if (sessionState !== "authenticated") void fetchUser();
      return;
    }

    // Check if cart is empty (only after mounted and user is loaded)
    // Don't redirect if order was just submitted (cart will be cleared)
    if (user && items.length === 0 && !orderSubmitted) {
      router.replace("/cart");
      return;
    }
  }, [mounted, items.length, user, router, fetchUser, sessionState, orderSubmitted]);

  const subtotal = getTotal();

  // Estimated loyalty discount (confirmed server-side at order creation)
  const loyaltyPercent =
    loyalty?.enabled && loyalty.discountPercent > 0
      ? loyalty.discountPercent
      : 0;
  const estimatedLoyaltyDiscount =
    loyaltyPercent > 0 && loyalty
      ? Math.min(
          (subtotal * loyaltyPercent) / 100,
          loyalty.monthlyCapRemaining ?? Number.POSITIVE_INFINITY
        )
      : 0;

  // Loading skeleton while hydrating / checking auth / empty cart
  if (!mounted || !user || items.length === 0) {
    return (
      <div className="container px-4 py-8 sm:px-6 lg:px-8 lg:py-10">
        <div className="space-y-2 border-b border-border pb-6">
          <Skeleton className="h-9 w-48" />
          <Skeleton className="h-4 w-72" />
        </div>
        <Skeleton className="mt-6 h-12 w-full max-w-xl rounded-full" />
        <div className="mt-8 grid gap-6 lg:gap-8 xl:grid-cols-[1fr,380px]">
          <div className="space-y-6">
            <Skeleton className="h-64 w-full rounded-md" />
            <Skeleton className="h-64 w-full rounded-md" />
            <Skeleton className="h-32 w-full rounded-md" />
            <Skeleton className="h-24 w-full rounded-md" />
          </div>
          <Skeleton className="h-96 w-full rounded-md" />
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

    // Last look at live stock before charging anything: the cart may have been
    // sitting on this page while another customer took the last unit. Sending
    // the shopper back to the cart is the only place the lines can be fixed.
    const stockIssues = await checkAvailability();
    if (stockIssues.length > 0) {
      setOrderSubmitted(false);
      setLoading(false);
      toast.error(t.cart.stockIssueTitle, { id: toastId });
      router.push("/cart");
      return;
    }

    try {
      const response = await apiClient.createOrder({
        items: items.map((ci) => ({
          itemId: ci.item.id,
          quantity: ci.quantity,
        })),
        paymentMethod,
        ...(paymentMethod === "BANK_TRANSFER" ? { bankTransferAmount } : {}),
        shippingAddress: formData,
        billingAddress: formData,
        shippingCost: shippingEstimate?.cost || 0,
        destinationSectionId: formData.destinationSectionId || undefined,
      });

      const order = response.order || response;

      const gaItems = items.map((ci) => toGaItem(ci.item, ci.quantity, ci.price));
      trackEvent(CONVERSION_EVENTS.purchase, {
        transaction_id: order.orderNumber || order.id,
        currency: "EGP",
        value: Number(order.total) || gaItems.reduce((s, i) => s + (i.price ?? 0) * (i.quantity ?? 1), 0) || undefined,
        shipping: shippingEstimate?.cost || undefined,
        payment_type: paymentMethod,
        items: gaItems,
      });

      toast.success(
        locale === "ar" ? "تم إنشاء الطلب بنجاح" : "Order created successfully",
        { id: toastId }
      );

      clearCart(); // Clear cart after successful order creation

      if (order.depositRequired || order.depositStatus === "PENDING") {
        router.push(`/orders/${order.id}`);
        return;
      }

      router.push("/orders");
    } catch (error: any) {
      setOrderSubmitted(false); // Reset flag on error
      const data = error?.response?.data;

      // Stock ran out between the check above and the commit (another order won
      // the race). Record what the server says is left, tell the customer in
      // their own language, and send them back to the cart to adjust.
      if (data?.code === "INSUFFICIENT_STOCK") {
        applyServerShortfalls(data.unavailableItems || []);
        toast.error(
          locale === "ar"
            ? data.message || t.cart.stockIssueTitle
            : t.cart.stockIssueTitle,
          { id: toastId }
        );
        setLoading(false);
        router.push("/cart");
        return;
      }

      toast.error(
        data?.message ||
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

  // Premium numbered-step section header
  const sectionTitle = (
    icon: React.ReactNode,
    step: number,
    title: string,
    description?: string
  ) => (
    <div className="mb-5 flex items-start gap-4 border-b border-border pb-5">
      <div className="relative flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-accent text-accent-foreground">
        {icon}
        <span className="absolute -end-1.5 -top-1.5 flex h-5 w-5 items-center justify-center rounded-full bg-primary text-[11px] font-bold text-primary-foreground tabular-nums shadow-sm">
          {step}
        </span>
      </div>
      <div className="min-w-0 pt-0.5">
        <h2 className="text-lg font-semibold tracking-tight">{title}</h2>
        {description && (
          <p className="mt-0.5 text-sm leading-relaxed text-muted-foreground">
            {description}
          </p>
        )}
      </div>
    </div>
  );

  // Progress tracker steps (visual only)
  const progressSteps = [
    { icon: User, label: locale === "ar" ? "التواصل" : "Contact" },
    { icon: Truck, label: locale === "ar" ? "الشحن" : "Shipping" },
    { icon: Wallet, label: locale === "ar" ? "الدفع" : "Payment" },
  ];

  return (
    <div className="container px-4 py-8 sm:px-6 lg:px-8 lg:py-10">
      {/* Header */}
      <div className="border-b border-border pb-6">
        <h1 className="text-3xl font-bold tracking-tight text-foreground md:text-4xl">
          {t.cart.checkout}
        </h1>
        <p className="mt-2 max-w-2xl text-base leading-relaxed text-muted-foreground">
          {locale === "ar"
            ? "أكمل بيانات الطلب لإتمامه بشكل آمن — كل خطوة بسيطة ومحمية."
            : "Complete your order details to place it securely — every step is simple and protected."}
        </p>
      </div>

      {/* Guidance */}
      <GuidancePanel
        storageKey="checkout"
        title={t.guidance.checkout.title}
        steps={[
          t.guidance.checkout.step1,
          t.guidance.checkout.step2,
          t.guidance.checkout.step3,
          t.guidance.checkout.step4,
        ]}
        className="mt-6"
      />

      {/* Progress tracker */}
      <div className="mt-6 overflow-x-auto">
        <ol className="flex min-w-max items-center gap-2 sm:gap-3">
          {progressSteps.map((s, i) => {
            const Icon = s.icon;
            return (
              <li key={i} className="flex items-center gap-2 sm:gap-3">
                <div className="flex items-center gap-2.5 rounded-full border border-border bg-card px-3.5 py-2 shadow-xs">
                  <span className="flex h-6 w-6 items-center justify-center rounded-full bg-accent text-accent-foreground [&_svg]:size-3.5">
                    <Icon />
                  </span>
                  <span className="text-xs font-semibold text-foreground sm:text-sm">
                    <span className="me-1 text-muted-foreground tabular-nums">
                      {i + 1}.
                    </span>
                    {s.label}
                  </span>
                </div>
                {i < progressSteps.length - 1 && (
                  <span className="hidden h-px w-6 bg-border-strong sm:block sm:w-8" />
                )}
              </li>
            );
          })}
        </ol>
      </div>

      {savedAddresses.length > 0 && <Card className="mt-6"><CardContent className="pt-6 space-y-3">
        <Label>{locale === "ar" ? "العناوين المحفوظة" : "Saved addresses"}</Label>
        <div className="flex flex-wrap gap-2">{savedAddresses.map((address) => <div key={address.id} className="flex items-center gap-1">
          <Button type="button" variant="outline" onClick={() => { const section = sections.find((s) => s.name === address.governorate || s.nameAr === address.governorate); setFormData((prev) => ({ ...prev, street: address.street, city: address.city, governorate: address.governorate, phone: address.phone || prev.phone, postalCode: address.zipCode || "", destinationSectionId: section?.id || "" })); }}>{address.label}: {address.street}</Button>
          <Button type="button" variant="ghost" aria-label={locale === "ar" ? "حذف العنوان" : "Delete address"} onClick={async () => { try { await apiClient.deleteSavedAddress(address.id); setSavedAddresses((current) => current.filter((a) => a.id !== address.id)); } catch { toast.error(locale === "ar" ? "تعذر حذف العنوان" : "Could not delete address"); } }}>×</Button>
        </div>)}</div>
      </CardContent></Card>}
      <div className="flex flex-wrap gap-2 mt-4">
        <Input className="max-w-xs" aria-label={locale === "ar" ? "اسم العنوان" : "Address label"} placeholder={locale === "ar" ? "اسم العنوان (المنزل، العمل...)" : "Address label (home, work...)"} value={addressLabel} onChange={(e) => setAddressLabel(e.target.value)} />
        <Button type="button" variant="outline" disabled={savingAddress} onClick={saveCurrentAddress}>{locale === "ar" ? "حفظ العنوان الحالي" : "Save current address"}</Button>
      </div>
      <form onSubmit={handleSubmit} className="mt-8">
        <div className="grid items-start gap-6 lg:gap-8 xl:grid-cols-[1fr,380px]">
          {/* Left column — form sections */}
          <div className="min-w-0 space-y-6">
            {/* Contact */}
            <Card>
              <CardContent className="p-6 pt-6">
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
                        placeholder={locale === "ar" ? "محمد أحمد" : "John Doe"}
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
              <CardContent className="p-6 pt-6">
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
              <CardContent className="p-6 pt-6">
                {sectionTitle(
                  <Wallet className="h-4 w-4" />,
                  3,
                  locale === "ar" ? "طريقة الدفع" : "Payment method",
                  locale === "ar"
                    ? "ادفع عند الاستلام أو حوّل بنكيًا. الطلبات الكبيرة قد تتطلب عربونًا تؤكده المنصة بعد إرفاق الإيصال."
                    : "Pay on delivery or by bank transfer. Large orders may require a deposit verified by the platform from your receipt."
                )}
                <div className="space-y-3">
                  {[
                    {
                      key: "CASH_ON_DELIVERY" as PaymentMethod,
                      icon: Wallet,
                      label: locale === "ar" ? "الدفع عند الاستلام" : "Cash on delivery",
                      description:
                        locale === "ar"
                          ? "يتم تحصيل المبلغ نقدًا عند وصول طلبك إلى موقعك."
                          : "Payment is collected in cash when your order arrives at your site.",
                    },
                    {
                      key: "BANK_TRANSFER" as PaymentMethod,
                      icon: Landmark,
                      label: locale === "ar" ? "تحويل بنكي" : "Bank transfer",
                      description:
                        locale === "ar"
                          ? "تحوّل على حساب المنصة وترفع صورة الإيصال. الطلب يتأكد بعد مراجعة الإدارة للتحويل."
                          : "Transfer to the platform account and upload the receipt. Your order is confirmed once an admin verifies it.",
                    },
                  ].map((method) => {
                    const Icon = method.icon;
                    const selected = paymentMethod === method.key;
                    return (
                      <button
                        key={method.key}
                        type="button"
                        onClick={() => setPaymentMethod(method.key)}
                        aria-pressed={selected}
                        className={`flex w-full items-start gap-3 rounded-xl border-2 p-4 text-start shadow-xs transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background ${
                          selected
                            ? "border-primary bg-accent/40"
                            : "border-border bg-card hover:border-primary/50"
                        }`}
                      >
                        <div
                          className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border-2 ${
                            selected ? "border-primary" : "border-muted-foreground/40"
                          }`}
                        >
                          {selected && (
                            <span className="h-2.5 w-2.5 rounded-full bg-primary" />
                          )}
                        </div>
                        <div className="flex-1">
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-semibold">{method.label}</span>
                            <Icon className={`h-5 w-5 ${selected ? "text-primary" : "text-muted-foreground"}`} />
                          </div>
                          <p className="mt-1 text-sm leading-relaxed text-muted-foreground">
                            {method.description}
                          </p>
                        </div>
                      </button>
                    );
                  })}

                  {paymentMethod === "BANK_TRANSFER" && (
                    <div className="rounded-xl border border-border bg-muted/30 p-4">
                      <p className="mb-3 text-sm font-semibold">
                        {locale === "ar"
                          ? "هتحوّل قد إيه دلوقتي؟"
                          : "How much are you transferring now?"}
                      </p>
                      <div className="space-y-2">
                        {(
                          [
                            {
                              key: "FULL" as const,
                              label:
                                locale === "ar"
                                  ? "كامل قيمة الطلب"
                                  : "The full order value",
                              hint:
                                locale === "ar"
                                  ? "الطلب يتحوّل مدفوع بالكامل بعد تأكيد الإدارة للإيصال."
                                  : "The order is marked paid in full once an admin verifies the receipt.",
                            },
                            {
                              key: "DEPOSIT" as const,
                              label: locale === "ar" ? "عربون فقط" : "A deposit only",
                              hint:
                                locale === "ar"
                                  ? "تدفع الباقي عند الاستلام. قيمة العربون بتتحدد حسب حجم الطلب."
                                  : "You pay the balance on delivery. The deposit is set from the order size.",
                            },
                          ]
                        ).map((option) => (
                          <button
                            key={option.key}
                            type="button"
                            onClick={() => setBankTransferAmount(option.key)}
                            aria-pressed={bankTransferAmount === option.key}
                            className={`flex w-full items-start gap-3 rounded-lg border-2 p-3 text-start transition-colors ${
                              bankTransferAmount === option.key
                                ? "border-primary bg-accent/40"
                                : "border-border bg-card hover:border-primary/50"
                            }`}
                          >
                            <div
                              className={`mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full border-2 ${
                                bankTransferAmount === option.key
                                  ? "border-primary"
                                  : "border-muted-foreground/40"
                              }`}
                            >
                              {bankTransferAmount === option.key && (
                                <span className="h-2 w-2 rounded-full bg-primary" />
                              )}
                            </div>
                            <div>
                              <div className="text-sm font-medium">{option.label}</div>
                              <p className="mt-0.5 text-xs text-muted-foreground">
                                {option.hint}
                              </p>
                            </div>
                          </button>
                        ))}
                      </div>
                      <p className="mt-3 text-xs text-muted-foreground">
                        {locale === "ar"
                          ? "هتلاقي بيانات حساب المنصة ورفع الإيصال في صفحة الطلب بعد التأكيد."
                          : "The platform's account details and receipt upload appear on the order page once you place it."}
                      </p>
                    </div>
                  )}
                </div>
              </CardContent>
            </Card>

            {/* Montra Guarantee — buyer protection */}
            <MontraGuarantee variant="full" />
          </div>

          {/* Right column — sticky summary */}
          <div className="xl:min-w-0">
            <Card className="overflow-hidden lg:sticky lg:top-24">
              {/* Ink summary header */}
              <div className="bg-ink px-6 py-5 text-ink-foreground">
                <h2 className="text-base font-semibold tracking-tight">
                  {locale === "ar" ? "ملخص الطلب" : "Order summary"}
                </h2>
                <p className="mt-0.5 text-sm text-ink-foreground/70 tabular-nums">
                  {items.length}{" "}
                  {items.length === 1
                    ? locale === "ar"
                      ? "منتج"
                      : "item"
                    : t.cart.itemsInCart}
                </p>
              </div>

              <CardContent className="p-6 pt-6">
                {/* Items */}
                <ul className="max-h-64 space-y-3 overflow-auto pe-1">
                  {items.map((ci) => (
                    <li key={ci.item.id} className="flex items-center gap-3">
                      <div className="relative h-12 w-12 shrink-0 overflow-hidden rounded-lg border border-border bg-surface">
                        {ci.item.images?.[0] ? (
                          <Image
                            src={ci.item.images[0]}
                            alt={itemName(ci) || ""}
                            fill
                            sizes="48px"
                            className="object-cover"
                          />
                        ) : (
                          <ProductImagePlaceholder iconClassName="h-5 w-5" />
                        )}
                        <span className="absolute -end-1.5 -top-1.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-primary px-1 text-[11px] font-semibold text-primary-foreground tabular-nums">
                          {ci.quantity}
                        </span>
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-medium">
                          {itemName(ci)}
                        </p>
                        <p className="text-xs text-muted-foreground tabular-nums">
                          {formatCurrency(ci.price || ci.item.finalPrice || 0)} ×{" "}
                          {ci.quantity}
                        </p>
                      </div>
                      <span className="shrink-0 text-sm font-semibold tabular-nums">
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
                    <dd className="font-semibold tabular-nums">
                      {formatCurrency(subtotal)}
                    </dd>
                  </div>
                  {estimatedLoyaltyDiscount > 0 && loyalty && (
                    <div className="flex items-center justify-between">
                      <dt
                        className="text-success"
                        title={t.loyalty.finalizedAtOrderNote}
                      >
                        {tFmt(t.loyalty.estimatedDiscount, {
                          tier: tierName(loyalty.tier),
                          percent: loyalty.discountPercent,
                        })}
                      </dt>
                      <dd className="font-semibold tabular-nums text-success">
                        −{formatCurrency(estimatedLoyaltyDiscount)}
                      </dd>
                    </div>
                  )}
                  <div className="flex items-center justify-between">
                    <dt className="text-muted-foreground">{t.cart.shipping}</dt>
                    <dd className="font-semibold tabular-nums">
                      {shippingEstimate
                        ? (shippingEstimate.minCost != null && shippingEstimate.maxCost != null ? `${formatCurrency(shippingEstimate.minCost)} – ${formatCurrency(shippingEstimate.maxCost)}` : formatCurrency(shippingEstimate.cost))
                        : locale === "ar"
                        ? "يُحدّد لاحقًا"
                        : "Set later"}
                    </dd>
                  </div>
                  <div className="flex items-center justify-between">
                    <dt className="text-muted-foreground">{t.cart.tax}</dt>
                    <dd className="text-muted-foreground">
                      {locale === "ar" ? "غير شامل" : "Not included"}
                    </dd>
                  </div>
                </dl>

                <div className="mt-4 flex items-baseline justify-between border-t border-border pt-4">
                  <span className="text-sm font-semibold">{t.cart.total}</span>
                  <span className="text-2xl font-bold tabular-nums text-foreground">
                    {formatCurrency(
                      Math.max(
                        0,
                        subtotal -
                          estimatedLoyaltyDiscount +
                          (shippingEstimate?.cost || 0)
                      )
                    )}
                  </span>
                </div>

                {/* Loyalty discount note */}
                {estimatedLoyaltyDiscount > 0 && (
                  <p className="mt-3 flex items-start gap-2 text-xs leading-relaxed text-muted-foreground">
                    <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                    {t.loyalty.finalizedAtOrderNote}
                  </p>
                )}

                {/* Notes */}
                <div className="mt-4 flex items-start gap-2 rounded-lg bg-info-soft px-3 py-2.5 text-xs text-info">
                  <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                  <span className="leading-relaxed">
                    {locale === "ar"
                      ? "السعر غير شامل الضريبة. الشحن تقديري ويُحسب نهائيًا بعد تخصيص المورد."
                      : "Price excludes tax. Shipping is an estimate and is finalized after supplier assignment."}
                  </span>
                </div>

                <Button
                  type="submit"
                  size="xl"
                  variant="electric"
                  className="mt-6 w-full"
                  disabled={loading}
                >
                  {loading ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      {locale === "ar" ? "جارٍ المعالجة…" : "Processing…"}
                    </>
                  ) : (
                    <>
                      <Lock className="h-4 w-4" />
                      {locale === "ar" ? "تأكيد الطلب" : "Place order"}
                    </>
                  )}
                </Button>

                {/* Trust microcopy */}
                <ul className="mt-6 space-y-3 border-t border-border pt-6 text-xs text-muted-foreground">
                  <li className="flex items-center gap-2.5">
                    <ShieldCheck className="h-4 w-4 shrink-0 text-success" />
                    <span>
                      {locale === "ar"
                        ? "موردون موثّقون ومعتمدون"
                        : "Verified, certified suppliers"}
                    </span>
                  </li>
                  <li className="flex items-center gap-2.5">
                    <Lock className="h-4 w-4 shrink-0 text-success" />
                    <span>
                      {locale === "ar"
                        ? "بياناتك محميّة وآمنة"
                        : "Your details are protected & secure"}
                    </span>
                  </li>
                  <li className="flex items-center gap-2.5">
                    <Check className="h-4 w-4 shrink-0 text-success" />
                    <span>
                      {locale === "ar"
                        ? "لا تُحصَّل أي مبالغ حتى التسليم"
                        : "Nothing is charged until delivery"}
                    </span>
                  </li>
                </ul>
              </CardContent>
            </Card>

            {/* Loyalty upsell — BRONZE customers: "buy more, unlock 1%" */}
            {loyalty?.enabled && loyalty.tier === "BRONZE" && (
              <LoyaltyCard
                variant="strip"
                profile={loyalty}
                className="mt-4"
              />
            )}
          </div>
        </div>
      </form>
    </div>
  );
}
