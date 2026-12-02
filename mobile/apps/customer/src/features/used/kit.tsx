/**
 * OWNER: agent "USED-MARKET". Shared pieces of سوق المستعمل (same file in the
 * customer and business apps): listing card, badges, seller line, price, safety
 * notice, contact / rating / report sheets, private documents.
 */
import { useEffect, useState } from 'react';
import { Image, Linking, Pressable, StyleSheet, View } from 'react-native';
import { router, type Href } from 'expo-router';
import {
  Badge,
  Button,
  Card,
  Chip,
  Input,
  Modal,
  Stars,
  Text,
  apiErrorMessage,
  assetUrl,
  config,
  flag,
  formatDate,
  formatMoney,
  marketApi,
  toast,
  useApi,
  useI18n,
  useSession,
  useTheme,
  usedApi,
} from '@montra/core';
import { useUsedGate } from './gate';

/** Screens that need an account: returns the user (null while a guest is sent to sign-in). */
export function useSignedInUser() {
  const user = useSession((s) => s.user);
  const gate = useUsedGate();
  useEffect(() => {
    if (!user) gate();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user]);
  return user;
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

export function ListingCard({ item, showStatus }: { item: usedApi.Listing; showStatus?: boolean }) {
  const { t, locale } = useI18n();
  const theme = useTheme();
  const price = usePriceLabel();
  const catName = useCategoryName();
  const img = item.images[0];
  return (
    <Card onPress={() => router.push({ pathname: '/used/[id]', params: { id: item.id } } as Href)} accessibilityLabel={item.title}>
      <View style={styles.cardRow}>
        {img ? (
          <Image source={{ uri: assetUrl(img) ?? img }} style={[styles.thumb, { borderRadius: theme.radius.md, backgroundColor: theme.colors.muted }]} />
        ) : null}
        <View style={styles.flex}>
          <Text variant="bodyStrong" numberOfLines={2}>{item.title}</Text>
          <Text variant="body" tone="primary">{price(item)}</Text>
          <View style={styles.rowWrap}>
            {item.category ? <Badge label={catName(item.category)} /> : null}
            {item.condition ? <Badge label={t(`used.condition.${item.condition}`)} /> : null}
            {item.safetyCritical ? <Badge label={t('used.listing.safetyTitle')} tone="warning" icon="shield-checkmark-outline" /> : null}
            {item.featured ? <Badge label={t('used.listing.featured')} tone="electric" /> : null}
            {showStatus ? <UsedStatusBadge status={item.status} /> : null}
          </View>
          <Text variant="caption" tone="muted" numberOfLines={1}>
            {flag(item.countryCode)} {[item.city, item.region ? (locale === 'ar' ? item.region.nameAr : item.region.nameEn) : null].filter(Boolean).join(' · ')}
            {item.seller ? ` · ${item.seller.name}` : ''} · {formatDate(item.createdAt, locale)}
          </Text>
        </View>
      </View>
    </Card>
  );
}

export function SafetyNotice() {
  const { t } = useI18n();
  const theme = useTheme();
  return (
    <View style={[styles.notice, { backgroundColor: theme.colors.warningSoft, borderRadius: theme.radius.md }]}>
      <Text variant="bodyStrong" tone="warning">{t('used.listing.safetyTitle')}</Text>
      <Text variant="caption">{t('used.listing.safetyBody')}</Text>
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
          {flag(w.countryCode)} {w.brand ? `${w.brand} · ` : ''}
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
    return (
      <Button label={t('used.listing.markSold')} icon="checkmark-done-outline" fullWidth loading={busy} onPress={() => void run(() => usedApi.setStatus(item.id, 'SOLD'), t('used.listing.soldDone'))} />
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
  thumb: { width: 88, height: 88 },
  list: { gap: 10 },
  notice: { padding: 12, gap: 4 },
});
