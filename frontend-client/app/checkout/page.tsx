"use client";

import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import { useCartStore } from "@/lib/store/cart.store";
import { useAuthStore } from "@/lib/store/auth.store";
import { apiClient } from "@/lib/api/client";
import { Card, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { PageHeader } from "@/components/ui/page-header";
import { useI18n } from "@/lib/i18n";
import { PriceChangeNotice } from "@/components/cart/PriceChangeNotice";
import {
  useLoyalty,
  useLoyaltyTierName,
} from "@/components/loyalty/LoyaltyCard";
import { CheckoutSteps } from "@/components/checkout/CheckoutSteps";
import { ContactSection } from "@/components/checkout/ContactSection";
import { AddressSection } from "@/components/checkout/AddressSection";
import { PaymentSection } from "@/components/checkout/PaymentSection";
import { CheckoutSummary } from "@/components/checkout/CheckoutSummary";
import { CheckoutMobileBar } from "@/components/checkout/CheckoutMobileBar";
import { toast } from "react-hot-toast";
import { Lock } from "lucide-react";
import { toGaItem, trackEvent } from "@/lib/analytics/track";
import { CONVERSION_EVENTS } from "@/lib/analytics/config";
import type { PaymentOptions } from "@/lib/types";
import { apiErrorMessage, transferAmounts } from "@/lib/payments/payment-options";

export default function CheckoutPage() {
  const router = useRouter();
  const { t, locale } = useI18n();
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
  const [savingAddress, setSavingAddress] = useState(false);
  const [addressLabel, setAddressLabel] = useState("");
  const [showSaveAddress, setShowSaveAddress] = useState(false);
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
      await apiClient.saveAddress({ label: addressLabel.trim() || (locale === "ar" ? "عنواني" : "My address"), street: formData.street.trim(), city: formData.city.trim(), governorate: formData.governorate, zipCode: formData.postalCode, phone: formData.phone, isDefault: savedAddresses.length === 0 });
      setSavedAddresses(await apiClient.getSavedAddresses());
      toast.success(locale === "ar" ? "تم حفظ العنوان" : "Address saved");
      return true;
    } catch { toast.error(locale === "ar" ? "تعذر حفظ العنوان" : "Could not save address"); return false; }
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

  const checkoutTotal = Math.max(0, subtotal - estimatedLoyaltyDiscount + (shippingEstimate?.cost || 0));
  const amounts = transferAmounts(checkoutTotal, paymentOptions?.depositPercent ?? 0);
  const depositPercentLabel = Math.round((paymentOptions?.depositPercent ?? 0) * 100);
  const chosenAmount: "FULL" | "DEPOSIT" = depositEnabled ? bankTransferAmount : "FULL";

  // Loading skeleton while hydrating / checking auth / empty cart
  if (!mounted || !user || items.length === 0) {
    return (
      <div className="container px-4 py-6 sm:px-6 md:py-10 lg:px-8">
        <div className="space-y-2 border-b border-border pb-5 md:pb-6">
          <Skeleton className="h-9 w-48" />
          <Skeleton className="h-4 w-72 max-w-full" />
        </div>
        <div className="mt-6 grid grid-cols-4 gap-2 md:mt-8">
          {[0, 1, 2, 3].map((i) => (
            <Skeleton key={i} className="h-11 w-full" />
          ))}
        </div>
        <div className="mt-6 grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_340px] lg:gap-8 xl:grid-cols-[minmax(0,1fr)_380px]">
          <div className="space-y-6">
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
      const response = await apiClient.createOrder({
        items: items.map((ci) => ({
          itemId: ci.item.id,
          quantity: ci.quantity,
        })),
        paymentMethod: "BANK_TRANSFER",
        bankTransferAmount: chosenAmount,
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
    const section = sections.find(
      (s) => s.name === address.governorate || s.nameAr === address.governorate
    );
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

  // Governorate picker → destination section (unchanged from the inline handler).
  const handleGovernorateChange = (value: string) => {
    const selectedSection = sections.find(
      (s) => s.id === value
    );
    setFormData((prev) => ({
      ...prev,
      destinationSectionId: value,
      governorate: selectedSection?.name || prev.governorate,
    }));
  };

  // "Save" in the save-address row (unchanged from the inline handler).
  const handleSaveAddressClick = async () => {
    if (await saveCurrentAddress()) {
      setShowSaveAddress(false);
      setAddressLabel("");
    }
  };

  // Display-only progress for the step indicator; never gates submission.
  const contactDone = Boolean(
    formData.fullName.trim() && formData.phone.trim() && formData.email.trim()
  );
  const addressDone = Boolean(
    formData.street.trim() && formData.city.trim() && formData.destinationSectionId
  );

  return (
    <div className="container px-4 py-6 sm:px-6 md:py-10 lg:px-8">
      <PageHeader
        title={t.cart.checkout}
        description={
          locale === "ar"
            ? "ثلاث خطوات: بيانات التواصل، العنوان، وطريقة الدفع."
            : "Three steps: contact, address, and payment."
        }
        actions={
          <span className="inline-flex items-center gap-1.5 text-small font-medium text-muted-foreground">
            <Lock className="h-4 w-4 text-success" />
            {locale === "ar" ? "دفع آمن ومحمي" : "Secure checkout"}
          </span>
        }
      />

      <CheckoutSteps contactDone={contactDone} addressDone={addressDone} />

      <PriceChangeNotice
        items={items}
        priceChanges={priceChanges}
        className="mb-6"
      />

      <form onSubmit={handleSubmit}>
        <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_340px] lg:gap-8 xl:grid-cols-[minmax(0,1fr)_380px]">
          {/* Form column — one surface, three steps */}
          <Card className="min-w-0">
            <CardContent className="divide-y divide-border p-0">
              <ContactSection formData={formData} onChange={handleChange} />

              <AddressSection
                formData={formData}
                onChange={handleChange}
                sections={sections}
                onGovernorateChange={handleGovernorateChange}
                savedAddresses={savedAddresses}
                onApplySavedAddress={applySavedAddress}
                onDeleteSavedAddress={deleteSavedAddress}
                showSaveAddress={showSaveAddress}
                onShowSaveAddress={setShowSaveAddress}
                addressLabel={addressLabel}
                onAddressLabelChange={setAddressLabel}
                savingAddress={savingAddress}
                onSaveAddress={handleSaveAddressClick}
              />

              {/* Payment — transfer to the platform, full or deposit */}
              <PaymentSection
                amounts={amounts}
                depositEnabled={depositEnabled}
                depositPercentLabel={depositPercentLabel}
                chosenAmount={chosenAmount}
                onChoose={setBankTransferAmount}
              />
            </CardContent>
          </Card>

          {/* Summary / review — sticky on lg */}
          <CheckoutSummary
            items={items}
            itemName={itemName}
            subtotal={subtotal}
            loyalty={loyalty}
            tierName={tierName}
            estimatedLoyaltyDiscount={estimatedLoyaltyDiscount}
            shippingEstimate={shippingEstimate}
            checkoutTotal={checkoutTotal}
            chosenAmount={chosenAmount}
            amounts={amounts}
            loading={loading}
          />
        </div>

        {/* Phones: same form submit, same `loading` guard */}
        <CheckoutMobileBar
          total={checkoutTotal}
          transferNow={chosenAmount === "DEPOSIT" ? amounts.deposit : amounts.full}
          isDeposit={chosenAmount === "DEPOSIT"}
          loading={loading}
        />
      </form>
    </div>
  );
}
