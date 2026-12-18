/**
 * OWNER: agent "customer-store" — Checkout: address, delivery, payment, confirm (requireAuth).
 *
 * What the backend supports, and therefore all this screen offers:
 *  - Address: recipient, phone, governorate (shipping section, Egypt), city,
 *    street (+ landmark). Saved addresses fill it; "save this address" stores it.
 *  - Delivery: no options at checkout — the fee is priced per shipment after
 *    the order and paid to the courier (the API ignores shippingCost). Once a
 *    governorate is picked an ESTIMATE per shipment is shown from the same
 *    rate table (POST /shipping/estimate), labelled «تقديري، يتأكد بعد الشحن».
 *  - Wallet: the hold can be paid from the wallet first (useWallet); the rest
 *    is the transfer (docs/STORE.md "Wallet").
 *  - Payment: BANK_TRANSFER only (cash on delivery is closed; the wallet is
 *    not a checkout method). FULL total, or a DEPOSIT when the admin enabled
 *    it (balance cash on delivery). The transfer details and receipt upload
 *    follow on the order screen, which opens right after placing.
 *
 * Safety nets copied from the web checkout: a last live stock/price check
 * before submitting, `expectedPrice` per line (server answers 409
 * PRICE_CHANGED instead of charging another price), INSUFFICIENT_STOCK sends
 * the buyer back to the cart, and one idempotency key per attempt so a retry
 * after a timeout cannot place the order twice.
 */

import { useEffect, useMemo, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { router, Stack } from 'expo-router';
import { apiErrorMessage, Button, Card, Chip, DetailSkeleton, Divider, EmptyState, Input, isApiError, Screen, SectionHeader, storeApi, Text, toast, useApi, useI18n, useSession, useTheme } from '@montra/core';
import { SignInPrompt } from '../../src/components/SignInPrompt';
import { buyLines, cartProSavings, cartProType, cartSubtotal, linePro, useCart } from '../../src/features/store/cart/cartStore';
import { ProDiscountBadge } from '../../src/features/store/components/ProDiscountBadge';
import { EMPTY_ADDRESS, fromSaved, toOrderAddress, validateAddress, type AddressErrors, type AddressFormValue } from '../../src/features/store/checkout/addressForm';
import { SavedAddresses } from '../../src/features/store/checkout/SavedAddresses';
import { GovernoratePicker } from '../../src/features/store/components/GovernoratePicker';
import { OptionCard } from '../../src/features/store/components/OptionCard';
import { checkoutSignature, keyForAttempt, type CheckoutAttempt } from '../../src/features/store/lib/checkoutKey';
import { productName, useMoney } from '../../src/features/store/lib/format';
import { estimatedLoyaltyDiscount, transferAmounts } from '../../src/features/store/lib/payment';
import { useStoreAvailability } from '../../src/features/store/availability/useStoreAvailability';
import { StoreUnavailableBanner } from '../../src/features/store/availability/StoreUnavailableBanner';

export default function ShopCheckoutScreen() {
  const { t, locale } = useI18n();
  const theme = useTheme();
  const money = useMoney();
  const user = useSession((s) => s.user);
  const signedIn = useSession((s) => s.status === 'signedIn');
  const allLines = useCart((s) => s.lines);
  // v11: checkout takes section A «اشترِ من مونترا» only; quote lines stay in the cart.
  const lines = useMemo(() => buyLines(allLines), [allLines]);
  const notes = useCart((s) => s.notes);
  const hydrated = useCart((s) => s.hydrated);
  // Store countries only (Egypt today); the API refuses other countries too (STORE_NOT_AVAILABLE).
  const store = useStoreAvailability();

  const options = useApi((signal) => storeApi.paymentOptions(signal), []);
  const sections = useApi((signal) => storeApi.shippingSections(signal), []);
  const saved = useApi((signal) => storeApi.savedAddresses(signal), [signedIn], { enabled: signedIn });
  const loyalty = useApi((signal) => storeApi.loyalty(signal), [signedIn], { enabled: signedIn });
  const walletInfo = useApi((signal) => storeApi.wallet(signal), [signedIn], { enabled: signedIn });
  const [useWallet, setUseWallet] = useState(false);

  const [address, setAddress] = useState<AddressFormValue>(EMPTY_ADDRESS);
  const [errors, setErrors] = useState<AddressErrors>({});
  const [saveIt, setSaveIt] = useState(false);
  const [amount, setAmount] = useState<storeApi.BankTransferAmount>('FULL');
  const [submitting, setSubmitting] = useState(false);
  // Persistent (a toast vanishes): why the last attempt failed, with the button as the retry.
  const [submitError, setSubmitError] = useState<string | null>(null);
  const estimateKey = `${address.sectionId}|${lines.map((l) => `${l.itemId}:${l.quantity}`).join(',')}`;
  const estimate = useApi(
    (signal) => storeApi.shippingEstimate(lines.map((l) => ({ itemId: l.itemId, quantity: l.quantity })), address.sectionId ?? '', signal),
    [estimateKey],
    { enabled: !!address.sectionId && lines.length > 0 },
  );
  const attempt = useRef<CheckoutAttempt | null>(null);

  useEffect(() => {
    void useCart.getState().hydrate();
  }, []);

  // Prefill the recipient from the account once.
  useEffect(() => {
    if (!user) return;
    setAddress((a) => ({ ...a, fullName: a.fullName || user.name || '', phone: a.phone || user.loginPhone || user.phone || '' }));
  }, [user]);

  // Use the default saved address when the form is still empty.
  useEffect(() => {
    const list = saved.data ?? [];
    const def = list.find((a) => a.isDefault) ?? list[0];
    if (def && sections.data && !address.street) setAddress((a) => fromSaved(def, sections.data ?? [], a));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [saved.data, sections.data]);

  const depositEnabled = !!options.data?.depositEnabled;
  useEffect(() => {
    if (!depositEnabled) setAmount('FULL');
  }, [depositEnabled]);

  if (!signedIn) {
    return (
      <Screen padded={false}>
        <Stack.Screen options={{ title: t('store.screens.checkout') }} />
        <SignInPrompt context="checkout" message={t('store.checkout.signInHint')} />
      </Screen>
    );
  }
  if (!hydrated || options.loading || sections.loading) {
    return (
      <Screen padded={false}>
        <Stack.Screen options={{ title: t('store.screens.checkout') }} />
        <DetailSkeleton />
      </Screen>
    );
  }
  if (lines.length === 0) {
    // Empty after placing (bought lines cleared) or only quote lines: nothing to pay here.
    return (
      <Screen padded={false}>
        <Stack.Screen options={{ title: t('store.screens.checkout') }} />
        <EmptyState icon="cart-outline" title={t('store.cart.emptyTitle')} action={{ label: t('store.screens.cart'), onPress: () => router.replace('/shop/cart') }} />
      </Screen>
    );
  }

  const subtotal = cartSubtotal(lines);
  const discount = estimatedLoyaltyDiscount(subtotal, loyalty.data);
  // Pro savings are already inside the line prices (server-checked); shown
  // apart from the loyalty discount, which still applies on top.
  const proSavings = cartProSavings(lines);
  const proType = cartProType(lines);
  const total = Math.max(0, subtotal - discount);
  const percent = options.data?.depositPercent ?? 0;
  const amounts = transferAmounts(total, percent);
  const chosen: storeApi.BankTransferAmount = depositEnabled ? amount : 'FULL';
  const holdNow = chosen === 'DEPOSIT' ? amounts.deposit : amounts.full;
  const walletBalance = Math.max(0, walletInfo.data?.balance ?? 0);
  const walletAvailable = options.data?.walletEnabled !== false && walletBalance > 0;
  const walletPart = useWallet && walletAvailable ? Math.min(walletBalance, holdNow) : 0;
  const sectionList = sections.data ?? [];

  const set = (patch: Partial<AddressFormValue>) => {
    setAddress((a) => ({ ...a, ...patch }));
    setErrors((e) => {
      const next = { ...e };
      for (const k of Object.keys(patch)) delete next[k as keyof AddressErrors];
      if (patch.sectionId) delete next.governorate;
      return next;
    });
  };

  const placeOrder = async () => {
    const found = validateAddress(address);
    setErrors(found);
    if (Object.keys(found).length > 0) {
      toast.error(t('store.checkout.errors.fixForm'));
      return;
    }
    setSubmitError(null);
    setSubmitting(true);
    try {
      // Last live look: another buyer may have taken the last unit, or a
      // supplier repriced, while this screen was open.
      const before = cartSubtotal(useCart.getState().lines);
      const issues = await useCart.getState().checkAvailability();
      if (cartSubtotal(useCart.getState().lines) !== before) {
        toast.error(t('store.cart.priceChanged'));
        return;
      }
      if (issues.length > 0) {
        toast.error(t('store.cart.stockIssues', { count: issues.length }));
        router.replace('/shop/cart');
        return;
      }

      const current = useCart.getState();
      const shipping = toOrderAddress(address);
      const request = {
        items: buyLines(current.lines).map((l) => ({ itemId: l.itemId, quantity: l.quantity, expectedPrice: l.price })),
        paymentMethod: 'BANK_TRANSFER' as const,
        bankTransferAmount: chosen,
        shippingAddress: shipping,
        billingAddress: shipping,
        destinationSectionId: shipping.destinationSectionId,
        notes: current.notes.trim() || undefined,
        ...(walletPart > 0 ? { useWallet: true } : {}),
      };
      attempt.current = keyForAttempt(attempt.current, checkoutSignature(request));
      const result = await storeApi.createOrder({ ...request, idempotencyKey: attempt.current.key });
      attempt.current = null;

      if (saveIt) {
        // Best effort: the order is placed whatever happens here.
        storeApi
          .saveAddress({
            label: t('store.checkout.defaultLabel'),
            street: shipping.street,
            city: shipping.city,
            governorate: shipping.governorate ?? '',
            regionId: (sections.data ?? []).find((z) => z.id === shipping.destinationSectionId)?.regionId ?? undefined,
            phone: shipping.phone,
            isDefault: (saved.data ?? []).length === 0,
          })
          .catch(() => undefined);
      }
      // Only the bought lines leave the cart: «اطلب عروض أسعار» lines wait for their request.
      useCart.getState().clearBought();
      toast.success(t('store.checkout.placed'));
      router.replace({ pathname: '/shop/orders/[id]', params: { id: result.order.id, placed: '1' } });
    } catch (err) {
      void options.refresh(); // payment rules may have changed (e.g. deposits closed)
      const code = isApiError(err) ? storeApi.orderErrorCode(err.body) : null;
      if (code === 'PRICE_CHANGED') {
        await useCart.getState().checkAvailability();
        toast.error(t('store.cart.priceChanged'));
      } else if (code === 'INSUFFICIENT_STOCK') {
        useCart.getState().applyServerShortfalls(storeApi.unavailableItems(isApiError(err) ? err.body : null));
        toast.error(t('store.cart.stockIssues', { count: 1 }));
        router.replace('/shop/cart');
      } else if (isApiError(err) && (err.body as { code?: string } | null)?.code === storeApi.STORE_NOT_AVAILABLE) {
        toast.error(t('store.availability.banner'));
      } else if (code === 'IDEMPOTENCY_KEY_REUSED') {
        attempt.current = null;
        toast.error(t('store.checkout.errors.retry'));
      } else {
        const reason = apiErrorMessage(err, t('store.checkout.errors.failed'));
        toast.error(reason);
        setSubmitError(t('store.checkout.errors.failedBanner', { reason }));
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Screen
      scroll
      footer={
        !store.available ? (
          <StoreUnavailableBanner />
        ) : (
        <View style={styles.footer}>
          {submitError ? (
            <Text variant="caption" tone="danger" accessibilityRole="alert">
              {submitError}
            </Text>
          ) : null}
          <View style={styles.row}>
            <Text variant="bodyStrong">{t('store.checkout.payNow')}</Text>
            <Text variant="heading">{money(holdNow - walletPart)}</Text>
          </View>
          <Button label={t('store.checkout.placeOrder')} variant="electric" size="lg" icon="checkmark-circle-outline" loading={submitting} onPress={placeOrder} fullWidth />
        </View>
        )
      }
    >
      <Stack.Screen options={{ title: t('store.screens.checkout') }} />

      <SectionHeader title={t('store.checkout.addressTitle')} />
      <SavedAddresses
        addresses={saved.data ?? []}
        onPick={(a) => {
          setAddress((prev) => fromSaved(a, sectionList, prev));
          setErrors({});
        }}
        onDelete={(a) => {
          saved.setData((list) => (list ?? []).filter((x) => x.id !== a.id));
          storeApi.deleteAddress(a.id).catch(() => {
            toast.error(t('store.checkout.deleteAddressFailed'));
            void saved.refresh();
          });
        }}
      />
      <Input label={t('store.checkout.fullName')} value={address.fullName} onChangeText={(v) => set({ fullName: v })} error={errors.fullName ? t(errors.fullName) : null} autoComplete="name" maxLength={120} />
      <Input
        label={t('store.checkout.phone')}
        value={address.phone}
        onChangeText={(v) => set({ phone: v })}
        error={errors.phone ? t(errors.phone) : null}
        keyboardType="phone-pad"
        autoComplete="tel"
        ltr
        maxLength={20}
      />
      <GovernoratePicker
        sections={sectionList}
        value={address.sectionId}
        onChange={(s) => set({ sectionId: s.id, governorate: s.name })}
        error={errors.governorate ? t(errors.governorate) : null}
      />
      <Input label={t('store.checkout.city')} value={address.city} onChangeText={(v) => set({ city: v })} error={errors.city ? t(errors.city) : null} maxLength={120} />
      <Input label={t('store.checkout.street')} value={address.street} onChangeText={(v) => set({ street: v })} error={errors.street ? t(errors.street) : null} hint={t('store.checkout.streetHint')} maxLength={300} />
      <Input label={`${t('store.checkout.landmark')} (${t('common.optional')})`} value={address.landmark} onChangeText={(v) => set({ landmark: v })} maxLength={200} />
      <Chip label={t('store.checkout.saveAddress')} selected={saveIt} onPress={() => setSaveIt((v) => !v)} icon="bookmark-outline" />

      <SectionHeader title={t('store.checkout.deliveryTitle')} />
      <Card style={styles.info}>
        <Text variant="body">{t('store.checkout.deliveryInfo')}</Text>
        {estimate.data && estimate.data.shipments.length > 0 ? (
          <>
            {estimate.data.shipments.map((sh) => (
              <View key={sh.index} style={styles.row}>
                <Text variant="caption" style={styles.flex}>
                  {t('store.estimate.shipment', { n: sh.index })}
                </Text>
                <Text variant="label">{money(sh.estimate)}</Text>
              </View>
            ))}
            <Text variant="small" tone="warning">
              {t('store.estimate.label')}
            </Text>
          </>
        ) : null}
      </Card>

      <SectionHeader title={t('store.checkout.paymentTitle')} />
      <Text variant="caption">{t('store.checkout.paymentInfo')}</Text>
      <OptionCard title={t('store.checkout.payFull')} subtitle={money(amounts.full)} selected={chosen === 'FULL'} onPress={() => setAmount('FULL')} />
      {depositEnabled ? (
        <OptionCard
          title={t('store.checkout.payDeposit', { percent: Math.round(percent * 100) })}
          subtitle={t('store.checkout.depositSplit', { deposit: money(amounts.deposit), balance: money(amounts.balance) })}
          selected={chosen === 'DEPOSIT'}
          onPress={() => setAmount('DEPOSIT')}
        />
      ) : null}
      {walletAvailable ? (
        <Chip
          label={t('store.walletPay.useAtCheckout', { amount: money(Math.min(walletBalance, holdNow)) })}
          selected={useWallet}
          onPress={() => setUseWallet((v) => !v)}
          icon="wallet-outline"
        />
      ) : null}
      {walletPart > 0 ? (
        <Text variant="caption">{t('store.walletPay.split', { wallet: money(walletPart), transfer: money(holdNow - walletPart) })}</Text>
      ) : null}
      <Text variant="caption">{t('store.checkout.noCod')}</Text>

      <SectionHeader title={t('store.checkout.summaryTitle')} />
      <Card style={styles.summary}>
        {lines.map((l) => {
          const pro = linePro(l);
          return (
            <View key={l.itemId} style={styles.line}>
              <View style={styles.row}>
                <Text variant="caption" numberOfLines={1} style={styles.flex}>
                  {`${l.quantity} × ${productName(l, locale)}`}
                </Text>
                <Text variant="label">{money(l.price * l.quantity)}</Text>
              </View>
              {pro ? <ProDiscountBadge regularPrice={pro.regularPrice * l.quantity} type={pro.type} /> : null}
            </View>
          );
        })}
        <Divider />
        <View style={styles.row}>
          <Text variant="body">{t('store.cart.subtotal')}</Text>
          <Text variant="bodyStrong">{money(subtotal)}</Text>
        </View>
        {proSavings > 0 ? (
          <View style={styles.row}>
            <Text variant="body" tone="success" style={styles.flex}>
              {t(proType === 'COMPANY' ? 'store.pro.savedCompany' : 'store.pro.savedTechnician', { amount: money(proSavings) })}
            </Text>
          </View>
        ) : null}
        {discount > 0 ? (
          <View style={styles.row}>
            <Text variant="body" tone="success">
              {t('store.checkout.loyaltyDiscount', { percent: loyalty.data?.discountPercent ?? 0 })}
            </Text>
            <Text variant="bodyStrong" tone="success">
              {`− ${money(discount)}`}
            </Text>
          </View>
        ) : null}
        <View style={styles.row}>
          <Text variant="body">{t('store.checkout.shipping')}</Text>
          <Text variant="caption">
            {estimate.data && estimate.data.total > 0 ? t('store.estimate.total', { amount: money(estimate.data.total) }) : t('store.checkout.shippingLater')}
          </Text>
        </View>
        <Divider />
        <View style={styles.row}>
          <Text variant="bodyStrong">{t('store.checkout.total')}</Text>
          <Text variant="heading">{money(total)}</Text>
        </View>
        {discount > 0 ? <Text variant="small">{t('store.checkout.discountEstimate')}</Text> : null}
        {notes ? (
          <Text variant="caption" style={{ color: theme.colors.textMuted }}>
            {t('store.checkout.notesLine', { notes })}
          </Text>
        ) : null}
      </Card>
    </Screen>
  );
}

const styles = StyleSheet.create({
  footer: { gap: 10 },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  flex: { flex: 1 },
  info: { gap: 4 },
  summary: { gap: 8 },
  line: { gap: 4 },
});
