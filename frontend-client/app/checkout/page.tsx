"use client";

import { useState, useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import Image from "next/image";
import { useCartStore } from "@/lib/store/cart.store";
import { useAuthStore } from "@/lib/store/auth.store";
import { apiClient, type ShippingEstimate } from "@/lib/api/client";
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
import { ProductImagePlaceholder } from "@/components/product/ProductImagePlaceholder";
import { useI18n } from "@/lib/i18n";
import { formatCurrency, tFmt } from "@/lib/utils";
import { ProPriceBadge } from "@/components/product/ProPriceBadge";
import { cartLinePro, cartProSavings, cartProType } from "@/lib/catalog/pro-price";
import { PriceChangeNotice } from "@/components/cart/PriceChangeNotice";
import {
  LoyaltyCard,
  useLoyalty,
  useLoyaltyTierName,
} from "@/components/loyalty/LoyaltyCard";
import { toast } from "react-hot-toast";
import {
  Landmark,
  ShieldCheck,
  Lock,
  Loader2,
  Check,
  X,
  BookmarkPlus,
} from "lucide-react";
import { MontraGuarantee } from "@/components/shared/MontraGuarantee";
import { toGaItem, trackEvent } from "@/lib/analytics/track";
import { CONVERSION_EVENTS } from "@/lib/analytics/config";
import { checkoutSignature, keyForAttempt, type CheckoutAttempt } from "@/lib/checkout/checkout-key";
import type { PaymentOptions } from "@/lib/types";
import { apiErrorMessage, transferAmounts } from "@/lib/payments/payment-options";
import { StoreAvailabilityBanner } from "@/components/store/StoreAvailabilityBanner";
import { useStoreAvailability } from "@/lib/store/store-availability";

export default function CheckoutPage() {
  const router = useRouter();
  const { t, locale } = useI18n();
  // Store countries only (Egypt for now); the API refuses other addresses too.
  const store = useStoreAvailability();
  const {
    items,
    getTotal,
    clearCart,
    checkAvailability,
    applyServerShortfalls,
    priceChanges,
  } = useCartStore();
  const { user, fetchUser, sessionState } = useAuthStore();
  const [mounted, setMounted] = useState(false);
  const [loading, setLoading] = useState(false);
  const [orderSubmitted, setOrderSubmitted] = useState(false); // Track if order was just submitted
  // No cash on delivery: every order is a transfer to the platform — the whole
  // total, or (when the admin allows it) a deposit with the balance in cash at
  // the door. The rules come from the same endpoint the bots read.
  const [bankTransferAmount, setBankTransferAmount] = useState<"FULL" | "DEPOSIT">("FULL");
  const [paymentOptions, setPaymentOptions] = useState<PaymentOptions | null>(null);
  const refreshPaymentOptions = () =>
    apiClient
      .getPaymentOptions()
      .then(setPaymentOptions)
      .catch(() => setPaymentOptions(null)); // FULL only when the rules can't be read
  useEffect(() => {
    void refreshPaymentOptions();
  }, []);
  const depositEnabled = Boolean(paymentOptions?.depositEnabled);
  useEffect(() => {
    if (!depositEnabled) setBankTransferAmount("FULL");
  }, [depositEnabled]);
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
  // Kept across retries of the same request, renewed when the request changes.
  const checkoutAttempt = useRef<CheckoutAttempt | null>(null);
  const [savingAddress, setSavingAddress] = useState(false);
  const [addressLabel, setAddressLabel] = useState("");
  const [showSaveAddress, setShowSaveAddress] = useState(false);
  // Delivery-fee ESTIMATE per supplier shipment for the chosen governorate
  // (same rate table as the real fee; «تقديري، يتأكد بعد الشحن», docs/STORE.md).
  const [shippingEstimate, setShippingEstimate] = useState<ShippingEstimate | null>(null);
  const estimateKey = `${formData.destinationSectionId}|${items.map((ci) => `${ci.item.id}:${ci.quantity}`).join(",")}`;
  useEffect(() => {
    if (!formData.destinationSectionId || items.length === 0) {
      setShippingEstimate(null);
      return;
    }
    let off = false;
    apiClient
      .getShippingEstimate(items.map((ci) => ({ itemId: ci.item.id, quantity: ci.quantity })), formData.destinationSectionId)
      .then((e) => !off && setShippingEstimate(e))
      .catch(() => !off && setShippingEstimate(null));
    return () => {
      off = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [estimateKey]);
  // Wallet pays the hold first (fully or partly); the rest is the transfer.
  const [useWallet, setUseWallet] = useState(false);
  const [walletBalance, setWalletBalance] = useState(0);
  useEffect(() => {
    if (!user) return;
    apiClient
      .getWallet()
      .then((w: { balance?: number }) => setWalletBalance(Math.max(0, Number(w?.balance ?? 0))))
      .catch(() => setWalletBalance(0));
  }, [user]);
  useEffect(() => {
    if (user?.id) apiClient.getSavedAddresses().then(setSavedAddresses).catch(() => {});
  }, [user?.id]);
  const saveCurrentAddress = async (): Promise<boolean> => {
    if (!formData.street.trim() || !formData.city.trim() || !formData.governorate) {
      toast.error(locale === "ar" ? "أدخل الشارع والمدينة والمحافظة أولًا" : "Enter street, city and governorate first");
      return false;
    }
    setSavingAddress(true);
    try {
      await apiClient.saveAddress({ label: addressLabel.trim() || (locale === "ar" ? "عنواني" : "My address"), street: formData.street.trim(), city: formData.city.trim(), governorate: formData.governorate, regionId: sections.find((s) => s.id === formData.destinationSectionId)?.regionId ?? undefined, zipCode: formData.postalCode, phone: formData.phone, isDefault: savedAddresses.length === 0 });
      setSavedAddresses(await apiClient.getSavedAddresses());
      toast.success(locale === "ar" ? "تم حفظ العنوان" : "Address saved");
      return true;
    } catch { toast.error(locale === "ar" ? "تعذر حفظ العنوان" : "Could not save address"); return false; }
    finally { setSavingAddress(false); }
  };
  const [sections, setSections] = useState<
    Array<{ id: string; name: string; nameAr?: string | null; regionId?: string | null }>
  >([]);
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

  // The cart holds the prices from when each item was added; refresh them on
  // arrival so the total and the transfer amount below are what will be charged.
  useEffect(() => {
    if (mounted) void checkAvailability();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mounted]);

  // Load sections (Egypt governorates) — only ones Montra ships parts orders
  // to. `ordersEnabled` is distinct from a services governorate: a section
  // can stay open for service bookings while closed for parts shipping, or
  // vice versa, so this list must never reuse the booking wizard's coverage
  // list (see `components/services/booking/StepAddress.tsx`).
  useEffect(() => {
    const loadSections = async () => {
      try {
        // One geography (docs/GEOGRAPHY.md): the store's delivery zones come
        // from the geo API, one per Egyptian region the store ships to.
        setSections(await apiClient.getDeliveryZones("EG", true));
      } catch (geoError) {
        console.error("Failed to load delivery zones:", geoError);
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
      }
    };
    loadSections();
  }, []);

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

  const ar = locale === "ar";
  const checkoutTotal = Math.max(0, subtotal - estimatedLoyaltyDiscount);
  // Verified pro savings: already inside the line prices (server-checked on
  // mount and again before placing), shown apart from the loyalty discount.
  const proSavings = cartProSavings(items);
  const proType = cartProType(items);
  const amounts = transferAmounts(checkoutTotal, paymentOptions?.depositPercent ?? 0);
  const depositPercentLabel = Math.round((paymentOptions?.depositPercent ?? 0) * 100);
  const chosenAmount: "FULL" | "DEPOSIT" = depositEnabled ? bankTransferAmount : "FULL";
  const holdNow = chosenAmount === "DEPOSIT" ? amounts.deposit : amounts.full;
  const walletAvailable = paymentOptions?.walletEnabled !== false && walletBalance > 0;
  const walletPart = useWallet && walletAvailable ? Math.min(walletBalance, holdNow) : 0;

  // Loading skeleton while hydrating / checking auth / empty cart
  if (!mounted || !user || items.length === 0) {
    return (
      <div className="container px-3 py-8 sm:px-5 lg:px-8 lg:py-10">
        <div className="space-y-2 border-b border-border pb-6">
          <Skeleton className="h-9 w-48" />
          <Skeleton className="h-4 w-72" />
        </div>
        <div className="mt-8 grid grid-cols-1 gap-4 lg:gap-5 xl:grid-cols-[1fr_380px]">
          <div className="space-y-4">
            <Skeleton className="h-[640px] w-full rounded-md" />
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
    if (!store.available) return;
    setLoading(true);
    setOrderSubmitted(true); // Mark that order is being submitted
    const toastId = toast.loading(
      locale === "ar" ? "جارٍ إنشاء الطلب…" : "Creating order…"
    );

    // Last look at live stock before charging anything: the cart may have been
    // sitting on this page while another customer took the last unit. Sending
    // the shopper back to the cart is the only place the lines can be fixed.
    const totalBefore = useCartStore.getState().getTotal();
    const stockIssues = await checkAvailability();
    // A supplier repriced a line while the customer sat here: the server would
    // charge the new price, so stop and let them see it before confirming.
    if (useCartStore.getState().getTotal() !== totalBefore) {
      setOrderSubmitted(false);
      setLoading(false);
      toast.error(t.cart.priceChangedCheckout, { id: toastId, duration: 6000 });
      window.scrollTo({ top: 0, behavior: "smooth" });
      return;
    }
    if (stockIssues.length > 0) {
      setOrderSubmitted(false);
      setLoading(false);
      toast.error(t.cart.stockIssueTitle, { id: toastId });
      router.push("/cart");
      return;
    }

    try {
      const request = {
        items: items.map((ci) => ({
          itemId: ci.item.id,
          quantity: ci.quantity,
          // The price on screen; the server refuses (409 PRICE_CHANGED)
          // rather than charge a different one.
          expectedPrice: ci.price,
        })),
        paymentMethod: "BANK_TRANSFER" as const,
        bankTransferAmount: chosenAmount,
        shippingAddress: formData,
        billingAddress: formData,
        destinationSectionId: formData.destinationSectionId || undefined,
        ...(walletPart > 0 ? { useWallet: true } : {}),
      };
      checkoutAttempt.current = keyForAttempt(checkoutAttempt.current, checkoutSignature(request));
      const response = await apiClient.createOrder({
        ...request,
        idempotencyKey: checkoutAttempt.current.key,
      });
      checkoutAttempt.current = null;

      const order = response.order || response;

      // Placing the order is not the sale: it waits for a transfer an admin
      // confirms. `purchase` is reported from the order page once the money
      // is confirmed (lib/analytics/payment-milestones).
      const gaItems = items.map((ci) => toGaItem(ci.item, ci.quantity, ci.price));
      trackEvent(CONVERSION_EVENTS.orderCreated, {
        transaction_id: order.orderNumber || order.id,
        currency: "EGP",
        value: Number(order.total) || gaItems.reduce((s, i) => s + (i.price ?? 0) * (i.quantity ?? 1), 0) || undefined,
        payment_type: chosenAmount === "DEPOSIT" ? "bank_transfer_deposit" : "bank_transfer_full",
        items: gaItems,
      });

      toast.success(
        locale === "ar" ? "تم إنشاء الطلب بنجاح" : "Order created successfully",
        { id: toastId }
      );

      clearCart(); // Clear cart after successful order creation

      // Every order waits for its transfer: the order page has the account,
      // the InstaPay button and the receipt upload.
      router.push(`/orders/${order.id}`);
    } catch (error: any) {
      setOrderSubmitted(false); // Reset flag on error
      const data = error?.response?.data;

      // The order was refused (stock, a closed deposit policy, ...): the
      // payment rules shown above may now be stale — e.g. an admin closed
      // deposits between page load and submit — so refresh them.
      void refreshPaymentOptions();

      // Stock ran out between the check above and the commit (another order won
      // the race). Record what the server says is left, tell the customer in
      // their own language, and send them back to the cart to adjust.
      // A price moved between the last check and the order: refresh the cart
      // to the new prices and let the customer confirm again.
      if (data?.code === "PRICE_CHANGED") {
        await checkAvailability();
        toast.error(t.cart.priceChangedCheckout, { id: toastId, duration: 6000 });
        setLoading(false);
        window.scrollTo({ top: 0, behavior: "smooth" });
        return;
      }

      if (data?.code === "INSUFFICIENT_STOCK") {
        applyServerShortfalls(data.unavailableItems || []);
        toast.error(
          locale === "ar"
            ? apiErrorMessage(data, t.cart.stockIssueTitle)
            : t.cart.stockIssueTitle,
          { id: toastId }
        );
        setLoading(false);
        router.push("/cart");
        return;
      }

      toast.error(
        apiErrorMessage(data, locale === "ar" ? "فشل إنشاء الطلب" : "Failed to create order"),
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

  const applySavedAddress = (address: (typeof savedAddresses)[number]) => {
    const regionId = (address as { regionId?: string | null }).regionId;
    const section =
      (regionId ? sections.find((s) => s.regionId === regionId) : undefined) ??
      sections.find((s) => s.name === address.governorate || s.nameAr === address.governorate);
    setFormData((prev) => ({
      ...prev,
      street: address.street,
      city: address.city,
      governorate: address.governorate,
      phone: address.phone || prev.phone,
      postalCode: address.zipCode || "",
      destinationSectionId: section?.id || "",
    }));
  };

  const deleteSavedAddress = async (id: string) => {
    try {
      await apiClient.deleteSavedAddress(id);
      setSavedAddresses((current) => current.filter((a) => a.id !== id));
    } catch {
      toast.error(locale === "ar" ? "تعذر حذف العنوان" : "Could not delete address");
    }
  };

  // Numbered section header — one quiet marker per step, no icon stack.
  const sectionHeader = (step: number, title: string, description?: string) => (
    <div className="mb-5 flex items-start gap-3">
      <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-primary text-xs font-bold text-primary-foreground tabular-nums">
        {step}
      </span>
      <div className="min-w-0">
        <h2 className="text-base font-semibold tracking-tight">{title}</h2>
        {description && (
          <p className="mt-0.5 text-sm text-muted-foreground">{description}</p>
        )}
      </div>
    </div>
  );

  return (
    <div className="container px-3 py-8 sm:px-5 lg:px-8 lg:py-10">
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-3 border-b border-border pb-6">
        <div>
          <h1 className="text-3xl font-bold tracking-tight text-foreground md:text-4xl">
            {t.cart.checkout}
          </h1>
          <p className="mt-2 text-sm text-muted-foreground">
            {locale === "ar"
              ? "ثلاث خطوات: بيانات التواصل، العنوان، وطريقة الدفع."
              : "Three steps: contact, address, and payment."}
          </p>
        </div>
        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
          <Lock className="h-3.5 w-3.5 text-success" />
          {locale === "ar" ? "دفع آمن ومحمي" : "Secure checkout"}
        </span>
      </div>

      <PriceChangeNotice
        items={items}
        priceChanges={priceChanges}
        className="mt-6"
      />

      {!store.available && <StoreAvailabilityBanner className="mt-6" />}

      <form onSubmit={handleSubmit} className="mt-8">
        <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-[1fr_340px] lg:gap-5 xl:grid-cols-[1fr_380px]">
          {/* Left column — one surface, three steps */}
          <Card className="min-w-0">
            <CardContent className="divide-y divide-border p-0">
              {/* 1. Contact */}
              <section className="p-4">
                {sectionHeader(
                  1,
                  locale === "ar" ? "بيانات التواصل" : "Contact details"
                )}
                <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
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
                      placeholder="01xxxxxxxxx"
                    />
                  </div>
                  <div className="space-y-1.5 md:col-span-2">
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
              </section>

              {/* 2. Shipping */}
              <section className="p-4">
                {sectionHeader(
                  2,
                  locale === "ar" ? "عنوان التوصيل" : "Delivery address"
                )}

                {savedAddresses.length > 0 && (
                  <div className="mb-5">
                    <p className="mb-2 text-xs font-medium text-muted-foreground">
                      {locale === "ar" ? "عناوينك المحفوظة" : "Your saved addresses"}
                    </p>
                    <div className="flex flex-wrap gap-2">
                      {savedAddresses.map((address) => {
                        const active =
                          formData.street === address.street &&
                          formData.city === address.city;
                        return (
                          <div
                            key={address.id}
                            className={`flex items-center rounded-lg border text-sm transition-colors ${
                              active
                                ? "border-primary bg-accent/40"
                                : "border-border hover:border-primary/50"
                            }`}
                          >
                            <button
                              type="button"
                              onClick={() => applySavedAddress(address)}
                              className="flex items-center gap-2 py-2 ps-3 pe-1 text-start"
                            >
                              {active && <Check className="h-3.5 w-3.5 text-primary" />}
                              <span className="font-medium">{address.label}</span>
                              <span className="max-w-[12rem] truncate text-muted-foreground">
                                {address.street}
                              </span>
                            </button>
                            <button
                              type="button"
                              aria-label={locale === "ar" ? "حذف العنوان" : "Delete address"}
                              onClick={() => deleteSavedAddress(address.id)}
                              className="px-2 py-2 text-muted-foreground transition-colors hover:text-destructive"
                            >
                              <X className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

                <div className="grid grid-cols-1 gap-4 md:grid-cols-6">
                  <div className="space-y-1.5 md:col-span-6">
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
                  <div className="space-y-1.5 md:col-span-2">
                    <Label htmlFor="destinationSectionId">
                      {locale === "ar" ? "المحافظة" : "Governorate"}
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
                          governorate: selectedSection?.name || prev.governorate,
                        }));
                      }}
                      required
                    >
                      <SelectTrigger id="destinationSectionId">
                        <SelectValue
                          placeholder={
                            locale === "ar" ? "اختر المحافظة" : "Select governorate"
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
                  <div className="space-y-1.5 md:col-span-2">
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
                  <div className="space-y-1.5 md:col-span-2">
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

                {/* Save for next time — tucked away until asked for */}
                <div className="mt-4">
                  {showSaveAddress ? (
                    <div className="flex flex-wrap items-center gap-2">
                      <Input
                        className="h-9 max-w-xs"
                        aria-label={locale === "ar" ? "اسم العنوان" : "Address label"}
                        placeholder={
                          locale === "ar"
                            ? "اسم العنوان (المخزن، الموقع...)"
                            : "Label (warehouse, site...)"
                        }
                        value={addressLabel}
                        onChange={(e) => setAddressLabel(e.target.value)}
                      />
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        disabled={savingAddress}
                        onClick={async () => {
                          if (await saveCurrentAddress()) {
                            setShowSaveAddress(false);
                            setAddressLabel("");
                          }
                        }}
                      >
                        {locale === "ar" ? "حفظ" : "Save"}
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        onClick={() => setShowSaveAddress(false)}
                      >
                        {locale === "ar" ? "إلغاء" : "Cancel"}
                      </Button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setShowSaveAddress(true)}
                      className="inline-flex items-center gap-1.5 text-sm font-medium text-primary hover:underline"
                    >
                      <BookmarkPlus className="h-4 w-4" />
                      {locale === "ar"
                        ? "احفظ العنوان ده للطلبات الجاية"
                        : "Save this address for next time"}
                    </button>
                  )}
                </div>
              </section>

              {/* 3. Payment — transfer to the platform, full or deposit */}
              <section className="p-4">
                {sectionHeader(
                  3,
                  ar ? "طريقة الدفع" : "Payment method",
                  ar
                    ? "تحويل بنكي أو إنستاباي على حساب المنصة. الطلب بيتأكد بعد ما الإدارة تراجع إيصال التحويل."
                    : "Bank transfer or InstaPay to the platform account. Your order is confirmed once an admin verifies the receipt."
                )}
                <div className="space-y-2">
                  {(
                    [
                      {
                        key: "FULL" as const,
                        label: ar ? "تحويل كامل قيمة الطلب" : "Transfer the full order value",
                        amount: amounts.full,
                        hint: ar
                          ? "الطلب بيتسجّل مدفوع بالكامل أول ما الإدارة تأكد الإيصال. مش هتدفع حاجة للمنتجات عند الاستلام — الشحن بس بيتدفع للمندوب."
                          : "The order is marked paid in full once an admin verifies the receipt. Nothing more to pay for the products on delivery — only the shipping fee is paid to the courier.",
                      },
                      ...(depositEnabled
                        ? [
                            {
                              key: "DEPOSIT" as const,
                              label: ar
                                ? `عربون ${depositPercentLabel}% والباقي عند الاستلام`
                                : `${depositPercentLabel}% deposit, balance on delivery`,
                              amount: amounts.deposit,
                              hint: ar
                                ? `هتحوّل ${formatCurrency(amounts.deposit)} دلوقتي، والباقي ${formatCurrency(amounts.balance)} بتدفعه كاش للمندوب عند الاستلام.`
                                : `Transfer ${formatCurrency(amounts.deposit)} now and pay the remaining ${formatCurrency(amounts.balance)} in cash on delivery.`,
                            },
                          ]
                        : []),
                    ]
                  ).map((option) => {
                    const selected = chosenAmount === option.key;
                    return (
                      <button
                        key={option.key}
                        type="button"
                        onClick={() => setBankTransferAmount(option.key)}
                        aria-pressed={selected}
                        className={`flex w-full items-start gap-3 rounded-xl border p-4 text-start transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background ${
                          selected
                            ? "border-primary bg-accent/40 ring-1 ring-primary"
                            : "border-border bg-card hover:border-primary/50"
                        }`}
                      >
                        <Landmark
                          className={`mt-0.5 h-5 w-5 shrink-0 ${selected ? "text-primary" : "text-muted-foreground"}`}
                        />
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-semibold">{option.label}</span>
                            <span className="font-semibold tabular-nums">{formatCurrency(option.amount)}</span>
                          </div>
                          <p className="mt-0.5 text-sm text-muted-foreground">{option.hint}</p>
                        </div>
                        {selected && <Check className="mt-0.5 h-5 w-5 shrink-0 text-primary" />}
                      </button>
                    );
                  })}
                </div>
                {walletAvailable && (
                  <label className="mt-3 flex items-center gap-2 rounded-xl border border-border p-3 text-sm">
                    <input type="checkbox" checked={useWallet} onChange={(e) => setUseWallet(e.target.checked)} />
                    <span className="flex-1">
                      {ar
                        ? `استخدم رصيد المحفظة (حتى ${formatCurrency(Math.min(walletBalance, holdNow))})`
                        : `Use wallet balance (up to ${formatCurrency(Math.min(walletBalance, holdNow))})`}
                    </span>
                  </label>
                )}
                {walletPart > 0 && (
                  <p className="mt-1 text-xs text-muted-foreground">
                    {ar
                      ? `من المحفظة ${formatCurrency(walletPart)}، وبالتحويل ${formatCurrency(holdNow - walletPart)}.`
                      : `Wallet ${formatCurrency(walletPart)}, transfer ${formatCurrency(holdNow - walletPart)}.`}
                  </p>
                )}
                <p className="mt-3 text-xs text-muted-foreground">
                  {ar
                    ? "بعد تأكيد الطلب هتلاقي بيانات حساب المنصة وزرار الدفع بإنستاباي ورفع الإيصال في صفحة الطلب."
                    : "After you place the order, the platform account, the InstaPay button and the receipt upload are on the order page."}
                </p>
              </section>
            </CardContent>
          </Card>

          {/* Right column — sticky summary */}
          <div className="min-w-0 space-y-4 lg:sticky lg:top-24">
            <Card className="overflow-hidden">
              <CardContent className="p-4">
                <div className="flex items-baseline justify-between">
                  <h2 className="text-base font-semibold tracking-tight">
                    {locale === "ar" ? "ملخص الطلب" : "Order summary"}
                  </h2>
                  <span className="text-sm text-muted-foreground tabular-nums">
                    {items.length}{" "}
                    {items.length === 1
                      ? locale === "ar"
                        ? "منتج"
                        : "item"
                      : t.cart.itemsInCart}
                  </span>
                </div>

                {/* Items */}
                <ul className="mt-5 max-h-64 space-y-3 overflow-auto pe-1">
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
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-medium">
                          {itemName(ci)}
                        </p>
                        <p className="text-xs text-muted-foreground tabular-nums">
                          {formatCurrency(ci.price || ci.item.finalPrice || 0)} ×{" "}
                          {ci.quantity}
                        </p>
                        {(() => {
                          const pro = cartLinePro(ci);
                          return pro ? (
                            <ProPriceBadge type={pro.type} regularPrice={pro.regularPrice} size="sm" className="mt-0.5" />
                          ) : null;
                        })()}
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
                <dl className="mt-5 space-y-2.5 border-t border-border pt-5 text-sm">
                  <div className="flex items-center justify-between">
                    <dt className="text-muted-foreground">{t.cart.subtotal}</dt>
                    <dd className="tabular-nums">{formatCurrency(subtotal)}</dd>
                  </div>
                  {proSavings > 0 && (
                    <p className="font-medium text-success">
                      {tFmt(proType === "COMPANY" ? t.proPrice.savedCompany : t.proPrice.savedTechnician, {
                        amount: formatCurrency(proSavings),
                      })}
                    </p>
                  )}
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
                      <dd className="tabular-nums text-success">
                        −{formatCurrency(estimatedLoyaltyDiscount)}
                      </dd>
                    </div>
                  )}
                  <div className="flex items-center justify-between">
                    <dt className="text-muted-foreground">
                      {t.cart.shipping}
                    </dt>
                    <dd className="text-end text-muted-foreground">
                      {shippingEstimate && shippingEstimate.total > 0
                        ? `${formatCurrency(shippingEstimate.total)} (${ar ? shippingEstimate.label.ar : shippingEstimate.label.en})`
                        : t.checkout.shippingLater}
                    </dd>
                  </div>
                  {shippingEstimate && shippingEstimate.shipments.length > 1 &&
                    shippingEstimate.shipments.map((sh) => (
                      <div key={sh.index} className="flex items-center justify-between text-xs text-muted-foreground">
                        <dt>{ar ? `شحنة ${sh.index} (تقديري)` : `Shipment ${sh.index} (estimate)`}</dt>
                        <dd className="tabular-nums">{formatCurrency(sh.estimate)}</dd>
                      </div>
                    ))}
                </dl>

                <div className="mt-4 flex items-baseline justify-between border-t border-border pt-4">
                  <span className="font-semibold">{t.cart.total}</span>
                  <span className="text-2xl font-bold tabular-nums text-foreground">
                    {formatCurrency(checkoutTotal)}
                  </span>
                </div>
                <div className="mt-2 flex items-baseline justify-between text-sm">
                  <span className="text-muted-foreground">{ar ? "هتحوّل دلوقتي" : "Transfer now"}</span>
                  <span className="font-semibold tabular-nums text-foreground">
                    {formatCurrency(holdNow - walletPart)}
                  </span>
                </div>

                {/* One footnote instead of stacked notices */}
                <p className="mt-2 text-xs leading-relaxed text-muted-foreground">
                  {locale === "ar"
                    ? "غير شامل الضريبة."
                    : "Excludes tax."}
                  {estimatedLoyaltyDiscount > 0 && ` ${t.loyalty.finalizedAtOrderNote}`}
                </p>
                <p className="mt-2 text-xs leading-relaxed text-muted-foreground">
                  {t.checkout.shippingLaterNote}
                </p>

                <Button
                  type="submit"
                  size="xl"
                  variant="electric"
                  className="mt-5 w-full"
                  disabled={loading || !store.available}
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

                <p className="mt-3 flex items-center justify-center gap-1.5 text-xs text-muted-foreground">
                  <ShieldCheck className="h-3.5 w-3.5 text-success" />
                  {locale === "ar"
                    ? "مصادر معتمدة من مونترا · بياناتك محمية"
                    : "Sources approved by Montra · Your data is protected"}
                </p>
              </CardContent>
            </Card>

            {/* Montra Guarantee — slim row, links to the full terms */}
            <MontraGuarantee variant="compact" />

            {/* Loyalty upsell — BRONZE customers: "buy more, unlock 1%" */}
            {loyalty?.enabled && loyalty.tier === "BRONZE" && (
              <LoyaltyCard variant="strip" profile={loyalty} />
            )}
          </div>
        </div>
      </form>
    </div>
  );
}
