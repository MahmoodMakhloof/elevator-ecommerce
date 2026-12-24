/**
 * OWNER: agent "USED-MARKET". Shared pieces of سوق المستعمل (same file in the
 * customer and business apps): listing card, badges, seller line, price, safety
 * notice, contact / rating / report sheets, private documents.
 */
import { useState } from 'react';
import { Image, Linking, Pressable, StyleSheet, View } from 'react-native';
import { router, type Href } from 'expo-router';
import {
  Badge,
  Button,
  Card,
  Chip,
  Icon,
  Input,
  Modal,
  Price,
  SegmentedTabs,
  Stars,
  Text,
  apiErrorMessage,
  assetUrl,
  config,
  formatDate,
  formatMoney,
  marketApi,
  toast,
  useApi,
  useI18n,
  useSession,
  useTheme,
  usedApi,
  type IconName,
  localizeCity,
} from '@montra/core';
import { SoldSheet } from './SoldSheet';

/** Screens that need an account: the user, or null for a guest (the screen then shows <GuestGate />). */
export function useSignedInUser() {
  return useSession((s) => s.user);
}

type Tone = 'neutral' | 'primary' | 'electric' | 'success' | 'warning' | 'danger';

const STATUS_TONE: Record<usedApi.ListingStatus, Tone> = {
  PENDING_REVIEW: 'warning',
  ACTIVE: 'success',
  RESERVED: 'electric',
  SOLD: 'neutral',
  EXPIRED: 'neutral',
  REJECTED: 'danger',
};

export function UsedStatusBadge({ status }: { status: usedApi.ListingStatus }) {
  const { t } = useI18n();
  return <Badge label={t(`used.status.${status}`)} tone={STATUS_TONE[status]} />;
}

/** "12,500 ج.م" or "12,500 ج.م · قابل للتفاوض". */
export function usePriceLabel() {
  const { t, locale } = useI18n();
  return (l: { priceMode: usedApi.PriceMode; price: number | null; currency: string; currencyDecimals: number }) => {
    if (l.price == null) return '—';
    const amount = formatMoney(l.price, l.currency, l.currencyDecimals, locale);
    return l.priceMode === 'NEGOTIABLE' ? `${amount} · ${t('used.priceMode.NEGOTIABLE')}` : amount;
  };
}

/** The category name in the UI language. */
export function useCategoryName() {
  const { locale } = useI18n();
  return (c: { nameAr: string; nameEn: string } | null | undefined) => (c ? (locale === 'ar' ? c.nameAr : c.nameEn || c.nameAr) : '');
}

/** Active categories in the admin order (cached by the screen). */
export function useUsedCategories() {
  return useApi((signal) => usedApi.categories(signal), []);
}

export function SellerLine({ seller, onPress }: { seller: usedApi.Seller | null; onPress?: () => void }) {
  const { t } = useI18n();
  if (!seller) return null;
  const body = (
    <View style={styles.rowWrap}>
      <Text variant="bodyStrong">{seller.name}</Text>
      <Badge label={t(`used.sellerKind.${seller.kind}`)} />
      {seller.verified ? <Badge label={t('used.listing.verified')} tone="success" icon="checkmark-circle" /> : null}
      {seller.ratingCount ? (
        <View style={styles.rowWrap}>
          <Stars rating={seller.rating} size={14} />
          <Text variant="caption" tone="muted">
            {t('used.listing.ratings', { rating: seller.rating.toFixed(1), count: seller.ratingCount })}
          </Text>
        </View>
      ) : (
        <Text variant="caption" tone="muted">{t('used.listing.noRatings')}</Text>
      )}
    </View>
  );
  if (!onPress) return body;
  return (
    <Pressable onPress={onPress} accessibilityRole="link" accessibilityLabel={t('used.listing.sellerPage')}>
      {body}
    </Pressable>
  );
}

/** The listing photo (square, radius 12) or the part icon on the sunken surface — never a grey box with text. */
function UsedThumb({ uri, size = 88 }: { uri: string | undefined; size?: number }) {
  const { t } = useI18n();
  const theme = useTheme();
  const box = { width: size, height: size, borderRadius: theme.radius.md, backgroundColor: theme.colors.muted };
  if (uri) return <Image source={{ uri: assetUrl(uri) ?? uri }} style={box} resizeMode="cover" accessibilityIgnoresInvertColors />;
  return (
    <View style={[box, styles.center]} accessible accessibilityLabel={t('used.card.noPhoto')}>
      <Icon name="cube-outline" size={28} color={theme.colors.textMuted} />
    </View>
  );
}

/** Price LTR with Latin digits (the Price component), «قابل للتفاوض» beside it. */
export function UsedPrice({ item, big }: { big?: boolean; item: { priceMode: usedApi.PriceMode; price: number | null; currency: string; currencyDecimals: number } }) {
  const { t } = useI18n();
  if (item.price == null) return <Text variant="caption" tone="muted">{t('used.priceMode.ON_REQUEST')}</Text>;
  return (
    <View style={styles.priceRow}>
      <Price amount={item.price} currency={item.currency} decimals={item.currencyDecimals} variant={big ? 'title' : 'bodyStrong'} style={big ? styles.bigPrice : styles.price} currencyStyle={styles.currency} />
      {item.priceMode === 'NEGOTIABLE' ? <Text variant="caption" tone="muted">{t('used.priceMode.NEGOTIABLE')}</Text> : null}
    </View>
  );
}

/** The seller on one line: the name with the verified mark, and the rating (else what they are). */
export function SellerTrust({ seller }: { seller: usedApi.Seller | null }) {
  const { t } = useI18n();
  const theme = useTheme();
  if (!seller) return null;
  const rating = seller.ratingCount ? `${seller.rating.toFixed(1)} (${seller.ratingCount})` : null;
  return (
    <View
      style={styles.trust}
      accessible
      accessibilityLabel={[seller.name, seller.verified ? t('used.card.verifiedSeller') : t(`used.sellerKind.${seller.kind}`), rating ? t('used.listing.ratings', { rating: seller.rating.toFixed(1), count: seller.ratingCount }) : null]
        .filter(Boolean)
        .join(', ')}
    >
      <Text variant="small" numberOfLines={1} style={[styles.about, styles.shrink, { color: theme.colors.text }]}>{seller.name}</Text>
      {seller.verified ? <Icon name="verified-outline" size={16} color={theme.colors.action} /> : null}
      {rating ? (
        <View style={styles.rating}>
          <Icon name="star" size={12} color={theme.colors.star} />
          <Text variant="small" tone="muted" tabular style={[styles.about, styles.ltr]}>{rating}</Text>
        </View>
      ) : seller.verified ? null : (
        <Text variant="small" tone="muted" style={styles.about}>{t(`used.sellerKind.${seller.kind}`)}</Text>
      )}
    </View>
  );
}

/**
 * The one listing card of سوق المستعمل: the photo, the title, the price (LTR, Latin digits),
 * then its condition and place on one line and the seller under them. `sellerView` swaps the
 * seller line for the seller's own numbers (views, contacts, buyers who confirmed).
 */
export function ListingCard({ item, showStatus, sellerView }: { item: usedApi.Listing; showStatus?: boolean; sellerView?: boolean }) {
  const { t, locale } = useI18n();
  const place = localizeCity(item.city, locale) || (item.region ? (locale === 'ar' ? item.region.nameAr : item.region.nameEn) : null) || (item.country ? (locale === 'ar' ? item.country.nameAr : item.country.nameEn) : null);
  const about = [item.condition ? t(`used.condition.${item.condition}`) : null, place].filter(Boolean).join(' · ');
  return (
    <Card padded={false} onPress={() => router.push({ pathname: '/used/[id]', params: { id: item.id } } as Href)} accessibilityLabel={item.title} style={styles.listing}>
      <View style={styles.cardRow}>
        <UsedThumb uri={item.images[0]} size={96} />
        <View style={styles.flex}>
          <Text variant="bodyStrong" numberOfLines={2} style={styles.title}>{item.title}</Text>
          <UsedPrice item={item} />
          {about ? <Text variant="small" tone="muted" numberOfLines={1} style={styles.about}>{about}</Text> : null}
          {showStatus || item.safetyCritical || item.featured ? (
            <View style={styles.rowWrap}>
              {showStatus ? <UsedStatusBadge status={item.status} /> : null}
              {item.safetyCritical ? <Badge label={t('used.listing.safetyTitle')} tone="warning" icon="shield-checkmark-outline" /> : null}
              {item.featured ? <Badge label={t('used.listing.featured')} tone="electric" /> : null}
            </View>
          ) : null}
          {sellerView ? (
            <View style={styles.rowWrap}>
              <Text variant="small" tone="muted" tabular style={styles.about}>
                {t('used.sell.views', { count: item.viewsCount ?? 0 })} · {t('used.sell.leads', { count: item.revealsCount ?? 0 })}
              </Text>
              {item.confirmedBuyers ? <Badge label={t('used.deal.confirmedBuyers', { count: item.confirmedBuyers })} tone="success" /> : null}
            </View>
          ) : (
            <SellerTrust seller={item.seller} />
          )}
        </View>
      </View>
    </Card>
  );
}

export type UsedSide = 'buy' | 'sell';

/** The two equal paths of the used-market home: «اشترِ مستعملًا» / «بِع قطعتك». */
export function UsedSideSwitch({ value, onChange }: { value: UsedSide; onChange: (s: UsedSide) => void }) {
  const { t } = useI18n();
  return (
    <SegmentedTabs
      value={value}
      onChange={onChange}
      options={[
        { key: 'buy', label: t('used.hub.buy') },
        { key: 'sell', label: t('used.hub.sell') },
      ]}
    />
  );
}

/** The side's own screens in one strip (the Home's quick row): icon and a short name each. */
export function UsedLinks({ links }: { links: Array<{ key: string; icon: IconName; title: string; hint?: string; onPress: () => void }> }) {
  const theme = useTheme();
  const c = theme.colors;
  return (
    <Card padded={false} style={styles.strip}>
      {links.map((l, i) => (
        <Pressable
          key={l.key}
          onPress={l.onPress}
          accessibilityRole="button"
          accessibilityLabel={l.title}
          accessibilityHint={l.hint}
          style={({ pressed }) => [styles.quick, i > 0 && { borderStartWidth: 1, borderStartColor: c.divider }, pressed && { backgroundColor: c.background }]}
        >
          <Icon name={l.icon} size={18} color={c.actionText} />
          <Text variant="label" numberOfLines={1} style={styles.quickText}>
            {l.title}
          </Text>
        </Pressable>
      ))}
    </Card>
  );
}

/** `documents`: how many files the seller uploaded. Montra may only say it reviewed what is there. */
export function SafetyNotice({ documents }: { documents: number }) {
  const { t } = useI18n();
  const theme = useTheme();
  return (
    <View style={[styles.notice, { backgroundColor: theme.colors.warningSoft, borderRadius: theme.radius.md }]}>
      <Text variant="bodyStrong" tone="warning">{t('used.listing.safetyTitle')}</Text>
      <Text variant="caption">{`${t('used.listing.safetyBody')} ${t(documents ? 'used.listing.safetyReviewed' : 'used.listing.safetyNoDocuments')}`}</Text>
    </View>
  );
}

export async function openUsedFile(url: string, failed: string) {
  try {
    const link = await marketApi.marketFileLink(url);
    await Linking.openURL(`${config.apiUrl}${link.path}`);
  } catch {
    toast.error(failed);
  }
}

export function UsedFiles({ files }: { files: usedApi.UsedFile[] }) {
  const { t } = useI18n();
  if (!files.length) return null;
  return (
    <View style={styles.list}>
      {files.map((f) => (
        <Button
          key={f.url}
          label={f.name}
          variant="ghost"
          size="sm"
          icon="document-text-outline"
          onPress={() => void openUsedFile(f.url, t('used.listing.openFailed'))}
          accessibilityLabel={f.name}
        />
      ))}
    </View>
  );
}

/** WhatsApp / call buttons after «تواصل». */
export function ContactSheet({ contact, onClose }: { contact: usedApi.Contact | null; onClose: () => void }) {
  const { t } = useI18n();
  return (
    <Modal visible={!!contact} onClose={onClose} title={t('used.listing.contactTitle')}>
      {contact ? (
        <View style={styles.list}>
          <SellerLine seller={contact.seller} />
          {contact.whatsappUrl ? (
            <Button label={t('used.listing.whatsapp')} variant="whatsapp" icon="logo-whatsapp" fullWidth onPress={() => void Linking.openURL(contact.whatsappUrl!)} />
          ) : null}
          {contact.phone ? (
            <Button label={`${t('used.listing.call')} ${contact.phone}`} variant="outline" icon="call-outline" fullWidth onPress={() => void Linking.openURL(`tel:${contact.phone}`)} />
          ) : null}
          {!contact.phone && !contact.whatsappUrl ? <Text tone="muted">{t('used.listing.noPhone')}</Text> : null}
          {contact.documents?.length ? <UsedFiles files={contact.documents} /> : null}
          <Text variant="caption" tone="muted">{t('used.listing.disclaimer')}</Text>
        </View>
      ) : null}
    </Modal>
  );
}

/** Rate the seller of a reveal (allowed from rateableAt). */
export function RateSheet({ revealId, onClose, onDone }: { revealId: string | null; onClose: () => void; onDone: () => void }) {
  const { t } = useI18n();
  const [rating, setRating] = useState(0);
  const [comment, setComment] = useState('');
  const [busy, setBusy] = useState(false);
  const send = async () => {
    if (!revealId || !rating) return;
    setBusy(true);
    try {
      const r = await usedApi.review(revealId, rating, comment.trim() || undefined);
      toast.success(r.counted ? t('used.rate.done') : t('used.rate.notCounted'));
      onDone();
    } catch (err) {
      toast.error(apiErrorMessage(err, t('used.listing.failed')));
    } finally {
      setBusy(false);
    }
  };
  return (
    <Modal
      visible={!!revealId}
      onClose={onClose}
      title={t('used.rate.title')}
      footer={<Button label={t('used.rate.send')} fullWidth loading={busy} disabled={!rating} onPress={() => void send()} />}
    >
      <View style={styles.list}>
        <Stars rating={rating} size={32} onChange={setRating} />
        <Input label={t('used.rate.comment')} value={comment} onChangeText={setComment} multiline maxLength={1000} />
      </View>
    </Modal>
  );
}

const REASONS: usedApi.ReportReason[] = ['MISLEADING', 'FRAUD', 'SPAM', 'NO_RESPONSE', 'ABUSIVE', 'PROHIBITED', 'OTHER'];
/** «اتباع خلاص» only makes sense for a listing. */
const LISTING_REASONS: usedApi.ReportReason[] = ['ALREADY_SOLD', ...REASONS];

export type ReportTarget = { targetType: 'LISTING'; listingId: string } | { targetType: 'SELLER'; sellerUserId: string; listingId?: string } | { targetType: 'WANTED'; wantedId: string };

export function ReportSheet({ target, onClose }: { target: ReportTarget | null; onClose: () => void }) {
  const { t } = useI18n();
  const [reason, setReason] = useState<usedApi.ReportReason | null>(null);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const send = async () => {
    if (!target || !reason) return;
    setBusy(true);
    try {
      await usedApi.report({ ...target, reason, note: note.trim() || undefined });
      toast.success(t('used.report.sent'));
      setReason(null);
      setNote('');
      onClose();
    } catch (err) {
      toast.error(apiErrorMessage(err, t('used.listing.failed')));
    } finally {
      setBusy(false);
    }
  };
  const title = target ? t(target.targetType === 'SELLER' ? 'used.report.seller' : target.targetType === 'WANTED' ? 'used.report.wanted' : 'used.report.listing') : '';
  return (
    <Modal
      visible={!!target}
      onClose={onClose}
      title={title}
      footer={<Button label={t('used.report.send')} variant="destructive" fullWidth loading={busy} disabled={!reason} onPress={() => void send()} />}
    >
      <View style={styles.list}>
        <View style={styles.rowWrap}>
          {(target?.targetType === 'LISTING' ? LISTING_REASONS : REASONS).map((r) => (
            <Chip key={r} label={t(`used.report.reasons.${r}`)} selected={reason === r} onPress={() => setReason(r)} />
          ))}
        </View>
        <Input label={t('used.report.note')} value={note} onChangeText={setNote} multiline maxLength={1000} />
      </View>
    </Modal>
  );
}

const DEAL_OUTCOMES: usedApi.UsedDealOutcome[] = ['BOUGHT', 'NOT_YET', 'BOUGHT_ELSEWHERE', 'GAVE_UP'];

/**
 * «اشتريت الإعلان ده؟» on a contact row (deal confirmation, COMPLETE-MARKET):
 * BOUGHT / NOT_YET / BOUGHT_ELSEWHERE / GAVE_UP + an optional approximate amount.
 */
export function UsedDealCard({ row, onDone }: { row: usedApi.ContactRow; onDone: () => void }) {
  const { t } = useI18n();
  const [outcome, setOutcome] = useState<usedApi.UsedDealOutcome | null>(null);
  const [amount, setAmount] = useState('');
  const [busy, setBusy] = useState(false);
  if (row.deal && row.deal.outcome !== 'NOT_YET') {
    return <Badge label={t('used.deal.answered', { answer: t(`used.deal.${row.deal.outcome}`) })} tone={row.deal.outcome === 'BOUGHT' ? 'success' : 'neutral'} />;
  }
  if (!row.dealCard) return null;
  const send = async () => {
    if (!outcome) return;
    const n = Number(amount.replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660)).replace(/[,\s]/g, ''));
    setBusy(true);
    try {
      await usedApi.answerDeal(row.id, { outcome, amount: outcome !== 'NOT_YET' && outcome !== 'GAVE_UP' && n > 0 ? n : undefined });
      toast.success(t('used.deal.thanks'));
      onDone();
    } catch (err) {
      toast.error(apiErrorMessage(err, t('used.listing.failed')));
    } finally {
      setBusy(false);
    }
  };
  return (
    <View style={styles.list}>
      <Text variant="label">{t('used.deal.title')}</Text>
      <View style={styles.rowWrap}>
        {DEAL_OUTCOMES.map((o) => (
          <Chip key={o} label={t(`used.deal.${o}`)} selected={outcome === o} onPress={() => setOutcome(o)} />
        ))}
      </View>
      {outcome === 'BOUGHT' || outcome === 'BOUGHT_ELSEWHERE' ? (
        <Input label={t('used.deal.amount')} value={amount} onChangeText={setAmount} keyboardType="decimal-pad" maxLength={12} />
      ) : null}
      <Button label={t('used.deal.send')} size="sm" disabled={!outcome} loading={busy} onPress={() => void send()} />
    </View>
  );
}

export function WantedCard({ w }: { w: usedApi.Wanted }) {
  const { t, locale } = useI18n();
  return (
    <Card onPress={() => router.push({ pathname: '/used/wanted/[id]', params: { id: w.id } } as Href)} accessibilityLabel={w.title}>
      <View style={styles.list}>
        <Text variant="bodyStrong" numberOfLines={2}>{w.title}</Text>
        <View style={styles.rowWrap}>
          {w.category ? <Badge label={locale === 'ar' ? w.category.nameAr : w.category.nameEn} /> : null}
          {w.status !== 'OPEN' ? <Badge label={t(`used.wanted.status.${w.status}`)} /> : null}
          {w.replied ? <Badge label={t('used.wanted.replied')} tone="success" /> : null}
          {w.isMine && w.repliesCount != null ? <Badge label={t('used.wanted.replies', { count: w.repliesCount })} tone="primary" /> : null}
        </View>
        <Text variant="caption" tone="muted">
          {w.brand ? `${w.brand} · ` : ''}
          {w.maxBudget ? `${t('used.wanted.budgetLine', { amount: formatMoney(w.maxBudget, w.currency, 2, locale) })} · ` : ''}
          {t('used.wanted.expires', { date: formatDate(w.expiresAt, locale) })}
        </Text>
      </View>
    </Card>
  );
}

/** The owner's fast actions: «تم البيع» on a live listing, «إعادة النشر» on a sold/expired one. */
export function OwnerQuickActions({ item, onChanged }: { item: usedApi.Listing; onChanged: (l: usedApi.Listing) => void }) {
  const { t } = useI18n();
  const [busy, setBusy] = useState(false);
  const [soldOpen, setSoldOpen] = useState(false);
  const run = async (fn: () => Promise<usedApi.Listing>, done: string) => {
    setBusy(true);
    try {
      onChanged(await fn());
      toast.success(done);
    } catch (err) {
      toast.error(apiErrorMessage(err, t('used.listing.failed')));
    } finally {
      setBusy(false);
    }
  };
  if (item.status === 'ACTIVE' || item.status === 'RESERVED') {
    // «تم البيع» asks (optionally) for how much and to whom (SoldSheet).
    return (
      <>
        <Button label={t('used.listing.markSold')} icon="checkmark-done-outline" fullWidth onPress={() => setSoldOpen(true)} />
        <SoldSheet visible={soldOpen} onClose={() => setSoldOpen(false)} listing={item} onSold={onChanged} />
      </>
    );
  }
  if (item.canRenew) {
    return <Button label={t('used.listing.renew')} variant="outline" icon="refresh-outline" fullWidth loading={busy} onPress={() => void run(() => usedApi.renew(item.id), t('used.listing.renewed'))} />;
  }
  return null;
}

const styles = StyleSheet.create({
  flex: { flex: 1, gap: 4 },
  rowWrap: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 6 },
  cardRow: { flexDirection: 'row', gap: 12 },
  center: { alignItems: 'center', justifyContent: 'center' },
  priceRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline', gap: 8 },
  currency: { fontSize: 12 },
  rating: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  shrink: { flexShrink: 1 },
  ltr: { writingDirection: 'ltr' },
  listing: { padding: 12 },
  title: { fontSize: 15, lineHeight: 22 },
  price: { fontSize: 16, fontWeight: '700' },
  bigPrice: { fontWeight: '800' },
  about: { fontSize: 13 },
  trust: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  strip: { flexDirection: 'row' },
  quick: { flex: 1, minHeight: 52, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, paddingHorizontal: 8 },
  quickText: { fontSize: 13, flexShrink: 1 },
  list: { gap: 10 },
  notice: { padding: 12, gap: 4 },
});
