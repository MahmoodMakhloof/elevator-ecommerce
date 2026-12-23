"use client";

import { useState, useEffect, useMemo, useRef } from "react";
import { useRouter } from "next/navigation";
import { useCartStore } from "@/lib/store/cart.store";
import { buyLines } from "@/lib/quotes/cart-mode";
import { useAuthStore } from "@/lib/store/auth.store";
import { apiClient, type ShippingEstimate } from "@/lib/api/client";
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
import { ProductThumb } from "@/components/product/ProductThumb";
import { useI18n } from "@/lib/i18n";
import { cn, tFmt } from "@/lib/utils";
import { useShopCopy } from "@/lib/i18n/shop";
import { Price, currencyLabel, formatAmount } from "@/components/v2/Price";
import { ProPriceBadge } from "@/components/product/ProPriceBadge";
import { cartLinePro, cartProSavings, cartProType } from "@/lib/catalog/pro-price";
import { CartNotice } from "@/components/cart/CartNotice";
import { PayBar } from "@/components/cart/PayBar";
import {
  LoyaltyCard,
  useLoyalty,
  useLoyaltyTierName,
} from "@/components/loyalty/LoyaltyCard";
import { toast } from "sonner";
import { Lock, Loader2, Check, X, BookmarkPlus, MapPin, Plus, TrendingUp } from "lucide-react";
import { toGaItem, trackEvent } from "@/lib/analytics/track";
import { CONVERSION_EVENTS } from "@/lib/analytics/config";
import { checkoutSignature, keyForAttempt, type CheckoutAttempt } from "@/lib/checkout/checkout-key";
import type { PaymentOptions } from "@/lib/types";
import { apiErrorMessage, transferAmounts } from "@/lib/payments/payment-options";
import { StoreAvailabilityBanner } from "@/components/store/StoreAvailabilityBanner";
import { useStoreAvailability } from "@/lib/store/store-availability";
import { useStoreCurrency } from "@/lib/store/store-currency";

export default function CheckoutPage() {
  const router = useRouter();
  const { t, locale } = useI18n();
  const copy = useShopCopy();
  // Store countries only (Egypt for now); the API refuses other addresses too.
  const store = useStoreAvailability();
  const currency = useStoreCurrency();
  const {
    items: cartLines,
    getTotal,
    clearBuyLines,
    checkAvailability,
    applyServerShortfalls,
    priceChanges,
  } = useCartStore();
  // v11 decision 3: checkout takes section A only («اشترِ من مونترا»); the
  // quote lines stay in the cart for their batch request.
  const items = useMemo(() => buyLines(cartLines), [cartLines]);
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
  /** The saved address in use: shown as one card, unless the form is open or it misses something. */
  const [savedId, setSavedId] = useState<string | null>(null);
  const [editingAddress, setEditingAddress] = useState(false);
  const [choosingAddress, setChoosingAddress] = useState(false);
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
      toast.error(copy.checkout.addressIncomplete);
      return false;
    }
    setSavingAddress(true);
    try {
      await apiClient.saveAddress({ label: addressLabel.trim() || copy.checkout.myAddress, street: formData.street.trim(), city: formData.city.trim(), governorate: formData.governorate, regionId: sections.find((s) => s.id === formData.destinationSectionId)?.regionId ?? undefined, zipCode: formData.postalCode, phone: formData.phone, isDefault: savedAddresses.length === 0 });
      setSavedAddresses(await apiClient.getSavedAddresses());
      toast.success(copy.checkout.addressSaved);
      return true;
    } catch { toast.error(copy.checkout.addressSaveFailed); return false; }
    finally { setSavingAddress(false); }
  };
  const [sections, setSections] = useState<
    Array<{ id: string; name: string; nameAr?: string | null; regionId?: string | null }>
  >([]);
  const applySavedAddress = (address: (typeof savedAddresses)[number]) => {
    setSavedId(address.id);
    setEditingAddress(false);
    setChoosingAddress(false);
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

  // Repeat buyers: the default saved address is in place before they touch anything.
  const defaultApplied = useRef(false);
  useEffect(() => {
    if (defaultApplied.current || !savedAddresses.length || !sections.length) return;
    defaultApplied.current = true;
    if (!formData.street.trim()) applySavedAddress(savedAddresses.find((a) => a.isDefault) ?? savedAddresses[0]);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [savedAddresses, sections]);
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
      <div className="container px-4 py-6 sm:px-6 lg:px-8 lg:py-8" aria-busy="true">
        <div className="space-y-2">
          <Skeleton className="h-8 w-48" />
          <Skeleton className="h-4 w-72" />
        </div>
        <div className="mt-6 grid grid-cols-1 items-start gap-6 lg:grid-cols-[minmax(0,1fr)_360px] xl:grid-cols-[minmax(0,1fr)_380px]">
          <div className="space-y-3">
            {[0, 1, 2].map((i) => (
              <div key={i} className="space-y-4 rounded-lg bg-card p-4 shadow-1 sm:p-5">
                <div className="flex items-center gap-3">
                  <Skeleton className="h-7 w-7 rounded-full" />
                  <Skeleton className="h-5 w-40" />
                </div>
                <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                  <Skeleton className="h-12 w-full rounded" />
                  <Skeleton className="h-12 w-full rounded" />
                </div>
              </div>
            ))}
          </div>
          <div className="space-y-4 rounded-xl bg-card p-5 shadow-2">
            <Skeleton className="h-5 w-32" />
            <Skeleton className="h-12 w-full" />
            <Skeleton className="h-8 w-40" />
            <Skeleton className="h-[54px] w-full rounded" />
          </div>
        </div>
      </div>
    );
  }

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const { name, value } = e.target;
    // Typing keeps the form open, also once the last missing field is filled.
    setEditingAddress(true);
    setFormData((prev) => ({ ...prev, [name]: value }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!store.available) return;
    setLoading(true);
    setOrderSubmitted(true); // Mark that order is being submitted
    const toastId = toast.loading(copy.checkout.creating);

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
        currency,
        value: Number(order.total) || gaItems.reduce((s, i) => s + (i.price ?? 0) * (i.quantity ?? 1), 0) || undefined,
        payment_type: chosenAmount === "DEPOSIT" ? "bank_transfer_deposit" : "bank_transfer_full",
        items: gaItems,
      });

      toast.success(copy.checkout.created, { id: toastId });

      clearBuyLines(); // The order took section A; quote lines stay in the cart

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
        apiErrorMessage(data, copy.checkout.failed),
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

  // A saved address that has everything the courier needs needs no form.
  const addressComplete = Boolean(
    formData.fullName.trim() && formData.phone.trim() && formData.street.trim() && formData.city.trim() && formData.destinationSectionId,
  );
  const showAddressForm = editingAddress || !savedId || !addressComplete;
  const governorateName = (() => {
    const section = sections.find((s) => s.id === formData.destinationSectionId);
    return section ? (locale === "ar" ? section.nameAr || section.name : section.name) : formData.governorate;
  })();

  const startNewAddress = () => {
    setSavedId(null);
    setEditingAddress(true);
    setChoosingAddress(false);
    setFormData((prev) => ({ ...prev, street: "", city: "", governorate: "", postalCode: "", destinationSectionId: "" }));
  };

  const deleteSavedAddress = async (id: string) => {
    try {
      await apiClient.deleteSavedAddress(id);
      setSavedAddresses((current) => current.filter((a) => a.id !== id));
      if (id === savedId) setSavedId(null);
    } catch {
      toast.error(copy.checkout.addressDeleteFailed);
    }
  };

  // Numbered step header — one quiet marker per step (action-soft, not a fill).
  const stepHeader = (step: number, id: string, title: string, hint?: string) => (
    <div className="mb-4 flex items-start gap-3">
      <span
        aria-hidden
        className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-action-soft text-[13px] font-bold text-action-text tabular-nums"
      >
        {step}
      </span>
      <div className="min-w-0">
        <h2 id={id} className="text-base font-bold leading-7 text-foreground">
          <span className="sr-only">{copy.checkout.step(step)}: </span>
          {title}
        </h2>
        {hint && <p className="mt-1 text-[13px] text-muted-foreground">{hint}</p>}
      </div>
    </div>
  );

  const changedLines = items.filter((ci) => priceChanges[ci.item.id]);
  const shippingTotal = shippingEstimate && shippingEstimate.total > 0 ? shippingEstimate.total : null;

  return (
    <div className="container px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
      {/* Header */}
      <div>
        <h1 className="text-2xl font-bold leading-[1.35] text-foreground md:text-[26px]">{copy.checkout.title}</h1>
        <p className="mt-1 text-[13px] text-muted-foreground">{copy.checkout.steps}</p>
      </div>

      <CartNotice
        className="mt-6"
        rows={
          changedLines.length > 0
            ? [
                {
                  key: "prices",
                  tone: "warning",
                  icon: TrendingUp,
                  title: copy.cart.priceTitle,
                  body: (
                    <ul className="space-y-1">
                      {changedLines.map((ci) => (
                        <li key={ci.item.id} className="flex flex-wrap gap-x-2">
                          <span className="min-w-0 truncate">{itemName(ci)}</span>
                          <span className="line-through">{copy.money(priceChanges[ci.item.id].from)}</span>
                          <span className="font-medium text-foreground">{copy.money(priceChanges[ci.item.id].to)}</span>
                        </li>
                      ))}
                    </ul>
                  ),
                },
              ]
            : []
        }
      />

      {!store.available && <StoreAvailabilityBanner className="mt-6" />}

      <form onSubmit={handleSubmit} className="mt-6">
        <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-[minmax(0,1fr)_360px] xl:grid-cols-[minmax(0,1fr)_380px]">
          {/* Three short steps, each its own surface */}
          <div className="min-w-0 space-y-3">
            {/* 1. Address — who receives it, and where */}
            <section aria-labelledby="co-step-address" className="rounded-lg bg-card p-4 shadow-1 sm:p-5">
              {stepHeader(1, "co-step-address", copy.checkout.addressTitle)}

              {!showAddressForm && (
                <div className="flex items-start gap-3">
                  <MapPin className="mt-1 h-5 w-5 shrink-0 text-action-text" strokeWidth={1.75} aria-hidden />
                  <div className="min-w-0 flex-1 text-[15px]">
                    <p className="font-semibold text-foreground">{formData.fullName}</p>
                    <p className="text-muted-foreground">{[formData.street, formData.city, governorateName].filter(Boolean).join(ar ? "، " : ", ")}</p>
                    <p dir="ltr" className="text-muted-foreground tabular-nums rtl:text-right">
                      {formData.phone}
                    </p>
                    <button type="button" onClick={() => setEditingAddress(true)} className="focus-ring inline-flex min-h-11 items-center rounded-sm text-sm font-medium text-action-text hover:underline">
                      {copy.checkout.editAddress}
                    </button>
                  </div>
                  <Button type="button" variant="outline" aria-expanded={choosingAddress} onClick={() => setChoosingAddress((v) => !v)}>
                    {copy.checkout.changeAddress}
                  </Button>
                </div>
              )}

              {savedAddresses.length > 0 && (showAddressForm || choosingAddress) && (
                <div className={cn("mb-4", !showAddressForm && "mt-2 border-t border-divider pt-3")}>
                  <p className="mb-2 text-[13px] text-muted-foreground">{copy.checkout.saved}</p>
                  <ul className="divide-y divide-divider rounded border border-border">
                    {savedAddresses.map((address) => {
                      const active = address.id === savedId && !showAddressForm;
                      return (
                        <li key={address.id} className="flex items-center">
                          <button
                            type="button"
                            onClick={() => applySavedAddress(address)}
                            aria-pressed={active}
                            className="focus-ring flex min-h-14 min-w-0 flex-1 items-center gap-3 rounded px-3 py-2 text-start hover:bg-surface"
                          >
                            <span
                              aria-hidden
                              className={cn(
                                "grid h-5 w-5 shrink-0 place-items-center rounded-full border-2",
                                active ? "border-action! bg-action text-action-foreground" : "border-radio-ring!",
                              )}
                            >
                              {active && <Check className="h-3 w-3" strokeWidth={3} />}
                            </span>
                            <span className="min-w-0">
                              <span className="block truncate text-[15px] font-medium">{address.label}</span>
                              <span className="block truncate text-[13px] text-muted-foreground">{[address.street, address.city, address.governorate].filter(Boolean).join(ar ? "، " : ", ")}</span>
                            </span>
                          </button>
                          <button
                            type="button"
                            aria-label={copy.checkout.deleteAddress(address.label)}
                            onClick={() => deleteSavedAddress(address.id)}
                            className="focus-ring grid h-11 w-11 shrink-0 place-items-center rounded text-muted-foreground transition-colors duration-200 hover:text-destructive"
                          >
                            <X className="h-4 w-4" strokeWidth={1.75} />
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                  {!showAddressForm && (
                    <Button type="button" variant="ghost" className="mt-1 px-0 text-action-text" onClick={startNewAddress}>
                      <Plus className="h-4 w-4" strokeWidth={1.75} />
                      {copy.checkout.newAddress}
                    </Button>
                  )}
                </div>
              )}

              {showAddressForm && (
              <>
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                <div className="space-y-2">
                  <Label htmlFor="fullName">{copy.checkout.fullName}</Label>
                  <Input
                    id="fullName"
                    name="fullName"
                    autoComplete="name"
                    value={formData.fullName}
                    onChange={handleChange}
                    required
                    placeholder={copy.checkout.fullNamePh}
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="phone">{copy.checkout.phone}</Label>
                  <Input
                    id="phone"
                    name="phone"
                    type="tel"
                    dir="ltr"
                    autoComplete="tel"
                    inputMode="tel"
                    className="text-start"
                    value={formData.phone}
                    onChange={handleChange}
                    required
                    placeholder="01xxxxxxxxx"
                  />
                </div>
                <div className="space-y-2 md:col-span-2">
                  <Label htmlFor="email">
                    {copy.checkout.email}
                    <span className="ms-1 font-normal text-muted-foreground">{copy.checkout.optional}</span>
                  </Label>
                  <Input
                    id="email"
                    name="email"
                    type="email"
                    dir="ltr"
                    autoComplete="email"
                    className="text-start"
                    value={formData.email}
                    onChange={handleChange}
                    placeholder="name@company.com"
                  />
                </div>
                <div className="space-y-2 md:col-span-2">
                  <Label htmlFor="street">{copy.checkout.street}</Label>
                  <Input
                    id="street"
                    name="street"
                    autoComplete="street-address"
                    value={formData.street}
                    onChange={handleChange}
                    required
                    placeholder={copy.checkout.streetPh}
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="city">{copy.checkout.city}</Label>
                  <Input id="city" name="city" autoComplete="address-level2" value={formData.city} onChange={handleChange} required />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="postalCode">
                    {copy.checkout.postal}
                    <span className="ms-1 font-normal text-muted-foreground">{copy.checkout.optional}</span>
                  </Label>
                  <Input
                    id="postalCode"
                    name="postalCode"
                    dir="ltr"
                    inputMode="numeric"
                    autoComplete="postal-code"
                    className="text-start"
                    value={formData.postalCode}
                    onChange={handleChange}
                  />
                </div>
              </div>

              {/* Save for next time — tucked away until asked for */}
              <div className="mt-3">
                {showSaveAddress ? (
                  <div className="flex flex-wrap items-center gap-2">
                    <Input
                      className="max-w-xs"
                      aria-label={copy.checkout.addressLabel}
                      placeholder={copy.checkout.addressLabelPh}
                      value={addressLabel}
                      onChange={(e) => setAddressLabel(e.target.value)}
                    />
                    <Button
                      type="button"
                      variant="outline"
                      disabled={savingAddress}
                      onClick={async () => {
                        if (await saveCurrentAddress()) {
                          setShowSaveAddress(false);
                          setAddressLabel("");
                        }
                      }}
                    >
                      {copy.checkout.save}
                    </Button>
                    <Button type="button" variant="ghost" onClick={() => setShowSaveAddress(false)}>
                      {copy.checkout.cancel}
                    </Button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setShowSaveAddress(true)}
                    className="focus-ring inline-flex min-h-11 items-center gap-2 rounded-sm text-[15px] font-medium text-action-text hover:underline"
                  >
                    <BookmarkPlus className="h-5 w-5" strokeWidth={1.75} aria-hidden />
                    {copy.checkout.saveAddress}
                  </button>
                )}
              </div>
              </>
              )}
            </section>

            {/* 2. Delivery — the governorate, and the shipping estimate it gives */}
            <section aria-labelledby="co-step-delivery" className="rounded-lg bg-card p-4 shadow-1 sm:p-5">
              {stepHeader(2, "co-step-delivery", copy.checkout.deliveryTitle, showAddressForm ? copy.checkout.deliveryHint : undefined)}
              {showAddressForm && (
              <div className="space-y-2 md:max-w-sm">
                <Label htmlFor="destinationSectionId">{copy.checkout.governorate}</Label>
                <Select
                  value={formData.destinationSectionId}
                  onValueChange={(value) => {
                    const selectedSection = sections.find((s) => s.id === value);
                    setEditingAddress(true);
                    setFormData((prev) => ({
                      ...prev,
                      destinationSectionId: value,
                      governorate: selectedSection?.name || prev.governorate,
                    }));
                  }}
                  required
                >
                  <SelectTrigger id="destinationSectionId">
                    <SelectValue placeholder={copy.checkout.governoratePh} />
                  </SelectTrigger>
                  <SelectContent>
                    {sections.map((section) => (
                      <SelectItem key={section.id} value={section.id}>
                        {locale === "ar" ? section.nameAr || section.name : section.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              )}

              {shippingEstimate && shippingEstimate.shipments.length > 0 ? (
                <dl className="mt-4 divide-y divide-divider text-[15px]">
                  {shippingEstimate.shipments.length > 1 &&
                    shippingEstimate.shipments.map((sh) => (
                      <div key={sh.index} className="flex items-center justify-between gap-3 py-3">
                        <dt className="text-muted-foreground">{copy.checkout.shipment(sh.index)}</dt>
                        <dd>
                          <Price amount={sh.estimate} currency={currency} size="sm" className="text-[15px] font-medium text-foreground" />
                        </dd>
                      </div>
                    ))}
                  <div className="flex items-center justify-between gap-3 py-3">
                    <dt className="text-muted-foreground">
                      {copy.checkout.shippingEstimate}
                      <span className="ms-1 text-[13px]">({ar ? shippingEstimate.label.ar : shippingEstimate.label.en})</span>
                    </dt>
                    <dd>
                      <Price amount={shippingEstimate.total} currency={currency} size="sm" className="text-[15px] font-medium text-foreground" />
                    </dd>
                  </div>
                </dl>
              ) : (
                <p className="mt-3 text-[13px] text-muted-foreground">
                  {formData.destinationSectionId ? t.checkout.shippingLaterNote : copy.checkout.shippingNone}
                </p>
              )}
            </section>

            {/* 3. Payment — a transfer to the platform, in full or a deposit */}
            <section aria-labelledby="co-step-payment" className="rounded-lg bg-card p-4 shadow-1 sm:p-5">
              {stepHeader(3, "co-step-payment", copy.checkout.paymentTitle, copy.checkout.paymentHint)}
              <div className="space-y-2">
                {(
                  [
                    {
                      key: "FULL" as const,
                      label: copy.checkout.full,
                      amount: amounts.full,
                      hint: copy.checkout.fullHint,
                    },
                    ...(depositEnabled
                      ? [
                          {
                            key: "DEPOSIT" as const,
                            label: copy.checkout.deposit(depositPercentLabel),
                            amount: amounts.deposit,
                            hint: copy.checkout.depositHint(copy.money(amounts.deposit), copy.money(amounts.balance)),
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
                      className={cn(
                        "focus-ring flex w-full items-start gap-3 rounded border-[1.5px] p-4 text-start transition-colors duration-200",
                        selected ? "border-action bg-action-soft" : "border-input bg-card hover:border-action/50"
                      )}
                    >
                      <span
                        aria-hidden
                        className={cn(
                          "mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-full border-2",
                          selected ? "border-action bg-action text-action-foreground" : "border-radio-ring"
                        )}
                      >
                        {selected && <Check className="h-3 w-3" strokeWidth={3} />}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
                          <span className="text-[15px] font-medium text-foreground">{option.label}</span>
                          <Price amount={option.amount} currency={currency} size="sm" className="text-[15px] text-foreground" />
                        </span>
                        <span className="mt-1 block text-[13px] leading-relaxed text-muted-foreground">{option.hint}</span>
                      </span>
                    </button>
                  );
                })}
              </div>
              {walletAvailable && (
                <label className="mt-3 flex min-h-11 cursor-pointer items-center gap-3 rounded border-[1.5px] border-input px-4 py-2 text-[15px]">
                  <input
                    type="checkbox"
                    className="h-5 w-5 shrink-0 accent-[hsl(var(--action))]"
                    checked={useWallet}
                    onChange={(e) => setUseWallet(e.target.checked)}
                  />
                  <span className="flex-1">{copy.checkout.wallet(copy.money(Math.min(walletBalance, holdNow)))}</span>
                </label>
              )}
              {walletPart > 0 && (
                <p className="mt-2 text-[13px] text-muted-foreground">
                  {copy.checkout.walletSplit(copy.money(walletPart), copy.money(holdNow - walletPart))}
                </p>
              )}
            </section>
          </div>

          {/* Sticky summary — the raised surface, the one primary */}
          <aside className="min-w-0 space-y-4 lg:sticky lg:top-24" aria-labelledby="co-summary">
            <section className="rounded-xl bg-card p-5 shadow-2">
              <div className="flex items-baseline justify-between gap-3">
                <h2 id="co-summary" className="text-base font-bold text-foreground">
                  {copy.checkout.summary}
                </h2>
                <span className="text-[13px] text-muted-foreground tabular-nums">{copy.cart.lines(items.length)}</span>
              </div>

              {/* Items */}
              <ul className="mt-4 max-h-64 space-y-3 overflow-auto pe-1">
                {items.map((ci) => {
                  const unit = ci.price || ci.item.finalPrice || 0;
                  const pro = cartLinePro(ci);
                  return (
                    <li key={ci.item.id} className="flex items-center gap-3">
                      <ProductThumb src={ci.item.images?.[0]} sizes="48px" className="size-12 shrink-0 rounded-sm" iconClassName="h-5 w-5" />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-[15px] text-foreground">{itemName(ci)}</p>
                        <p className="text-[13px] text-muted-foreground">
                          <span dir="ltr" className="tabular-nums">
                            {formatAmount(unit)} × {ci.quantity}
                          </span>
                        </p>
                        {pro ? <ProPriceBadge type={pro.type} regularPrice={pro.regularPrice} size="sm" className="mt-1" /> : null}
                      </div>
                      <Price amount={unit * ci.quantity} currency={currency} size="sm" className="shrink-0 text-[15px] font-medium text-foreground" />
                    </li>
                  );
                })}
              </ul>

              {/* Totals — amounts on one edge */}
              <dl className="mt-4 space-y-3 border-t border-divider pt-4 text-[15px]">
                <div className="flex items-center justify-between gap-3">
                  <dt className="text-muted-foreground">{t.cart.subtotal}</dt>
                  <dd>
                    <Price amount={subtotal} currency={currency} size="sm" className="text-[15px] font-medium text-foreground" />
                  </dd>
                </div>
                {proSavings > 0 && (
                  <p className="text-[13px] font-medium text-success">
                    {tFmt(proType === "COMPANY" ? t.proPrice.savedCompany : t.proPrice.savedTechnician, {
                      amount: copy.money(proSavings),
                    })}
                  </p>
                )}
                {estimatedLoyaltyDiscount > 0 && loyalty && (
                  <div className="flex items-center justify-between gap-3">
                    <dt className="text-success" title={t.loyalty.finalizedAtOrderNote}>
                      {copy.checkout.loyalty} · {tierName(loyalty.tier)} <span dir="ltr">{loyalty.discountPercent}%</span>
                    </dt>
                    <dd dir="ltr" className="font-medium text-success tabular-nums">
                      −{formatAmount(estimatedLoyaltyDiscount)} {currencyLabel(currency, ar)}
                    </dd>
                  </div>
                )}
                <div className="flex items-start justify-between gap-3">
                  <dt className="text-muted-foreground">{t.cart.shipping}</dt>
                  <dd className="text-end">
                    {shippingTotal != null ? (
                      <Price amount={shippingTotal} currency={currency} size="sm" className="text-[15px] font-medium text-foreground" />
                    ) : (
                      <span className="text-[13px] text-muted-foreground">{t.checkout.shippingLater}</span>
                    )}
                  </dd>
                </div>
              </dl>

              <div className="mt-4 flex items-baseline justify-between gap-3 border-t border-divider pt-4">
                <span className="text-[15px] font-medium text-foreground">{copy.checkout.total}</span>
                <Price amount={checkoutTotal} currency={currency} size="lg" className="text-foreground" />
              </div>
              <div className="mt-2 flex items-baseline justify-between gap-3">
                <span className="text-[13px] text-muted-foreground">{copy.checkout.transferNow}</span>
                <Price amount={holdNow - walletPart} currency={currency} size="sm" className="text-[15px] font-medium text-foreground" />
              </div>
              <p className="mt-2 text-[13px] leading-relaxed text-muted-foreground">
                {copy.checkout.productsOnly}
                {estimatedLoyaltyDiscount > 0 && ` ${t.loyalty.finalizedAtOrderNote}`}
              </p>

              <Button
                type="submit"
                size="cta"
                variant="electric"
                className="mt-5 w-full max-lg:hidden"
                disabled={loading || !store.available}
              >
                {loading ? (
                  <>
                    <Loader2 className="h-5 w-5 animate-spin motion-reduce:animate-none" />
                    {copy.checkout.placing}
                  </>
                ) : (
                  <>
                    <Lock className="h-5 w-5" strokeWidth={1.75} />
                    {copy.checkout.place}
                  </>
                )}
              </Button>

              {/* The one reassurance line, right under the button (ق١٠) */}
              <p className="mt-3 text-center text-[13px] leading-relaxed text-muted-foreground">{copy.checkout.reassure}</p>
            </section>

            {/* Loyalty upsell — BRONZE customers: "buy more, unlock 1%" */}
            {loyalty?.enabled && loyalty.tier === "BRONZE" && <LoyaltyCard variant="strip" profile={loyalty} />}
          </aside>
        </div>

        <PayBar label={copy.checkout.transferNow} amount={holdNow - walletPart} currency={currency} className="lg:hidden">
          <Button type="submit" size="cta" variant="electric" className="w-full" disabled={loading || !store.available}>
            {loading ? <Loader2 className="h-5 w-5 animate-spin motion-reduce:animate-none" /> : null}
            {loading ? copy.checkout.placing : copy.checkout.place}
          </Button>
        </PayBar>
      </form>
    </div>
  );
}
