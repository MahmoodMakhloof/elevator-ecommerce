/**
 * OWNER: agent "COMPLETE-SERVICES". Maintenance contracts (عقود الصيانة), the
 * «اتفقت مع مين؟ بكام؟» box and provider trust badges. The same file lives in
 * both apps (customer: src/features/services/, business: src/features/provider/):
 * keep them identical. Copy: i18n namespace `contracts`.
 */

import { useState, type ReactNode } from 'react';
import { Linking, StyleSheet, View } from 'react-native';
import {
  Badge,
  Button,
  Card,
  Chip,
  Input,
  Modal,
  SectionHeader,
  Stars,
  Text,
  apiErrorMessage,
  currencyLabel,
  contractsApi,
  formatDate,
  formatMoney,
  localDay,
  normalizeDigits,
  pickImages,
  tendersApi,
  toast,
  uploadCompressedImage,
  useI18n,
} from '@montra/core';

type Contract = contractsApi.Contract;
type Role = 'customer' | 'provider';

const statusTone = (s: contractsApi.ContractStatus) => (s === 'ACTIVE' ? 'success' : s === 'PROPOSED' ? 'warning' : 'neutral');
const visitTone = (s: contractsApi.VisitStatus) => (s === 'CONFIRMED' ? 'success' : s === 'LOGGED' || s === 'DISPUTED' ? 'warning' : s === 'MISSED' ? 'danger' : 'neutral');

/** Trust chips (cards) and, with `full`, the numbers (profile). */
export function TrustBadges({ trust, full = false }: { trust?: contractsApi.TrustView | null; full?: boolean }) {
  const { t } = useI18n();
  if (!trust) return null;
  return (
    <View style={styles.gapSm}>
      {trust.badges.length ? (
        <View style={styles.wrap}>
          {trust.badges.map((b) => (
            <Badge key={b} label={t(`contracts.trust.${b}`)} tone="primary" icon="shield-checkmark-outline" />
          ))}
        </View>
      ) : null}
      {full ? (
        <View style={styles.wrap}>
          <Stat label={t('contracts.trust.deals')} value={String(trust.confirmedDeals)} />
          <Stat label={t('contracts.trust.since')} value={String(new Date(trust.memberSince).getFullYear())} />
          <Stat label={t('contracts.trust.response')} value={trust.response ? t(`contracts.trust.${trust.response}`) : t('contracts.trust.noData')} />
          <Stat label={t('contracts.trust.share')} value={trust.dealRatingShare == null ? '—' : `${trust.dealRatingShare}%`} />
          <Stat label={t('contracts.trust.contracts')} value={String(trust.activeContracts)} />
        </View>
      ) : null}
    </View>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <Card style={styles.stat}>
      <Text variant="caption" tone="muted">
        {label}
      </Text>
      <Text variant="bodyStrong">{value}</Text>
    </Card>
  );
}

/** «اتفقت مع مين؟ بكام؟» once I contacted a provider (job page, profile page). */
export function DealBox({ deal, submit, onDone }: { deal: contractsApi.DealView | null | undefined; submit: (i: contractsApi.DealInput) => Promise<contractsApi.DealView>; onDone: (d: contractsApi.DealView) => void }) {
  const { t, locale } = useI18n();
  const [answer, setAnswer] = useState<contractsApi.DealAnswer | null>(null);
  const [providerId, setProviderId] = useState<string | null>(null);
  const [price, setPrice] = useState('');
  const [busy, setBusy] = useState(false);
  if (!deal) return null;
  if (!deal.pending && deal.answer) {
    const who = deal.options.find((o) => o.id === deal.providerId)?.displayName;
    return (
      <Card>
        <Text>
          {t(`contracts.deal.${deal.answer}`)}
          {who ? ` — ${who}` : ''}
          {deal.price != null && deal.currency ? ` · ${formatMoney(deal.price, deal.currency, 2, locale)}` : ''}
        </Text>
      </Card>
    );
  }
  const needsWho = answer === 'HIRED' && deal.options.length > 1;
  const send = async () => {
    if (!answer) return;
    setBusy(true);
    try {
      const n = Number(price.replace(/[^\d.]/g, ''));
      const d = await submit({
        answer,
        ...(answer === 'HIRED' ? { providerId: providerId ?? (deal.options.length === 1 ? deal.options[0].id : undefined) } : {}),
        ...((answer === 'HIRED' || answer === 'HIRED_ELSEWHERE') && price.trim() && Number.isFinite(n) ? { price: n } : {}),
      });
      onDone(d);
      toast.success(t('contracts.deal.thanks'));
    } catch (err) {
      toast.error(apiErrorMessage(err, t('contracts.toast.failed')));
    } finally {
      setBusy(false);
    }
  };
  return (
    <Card>
      <View style={styles.gap}>
        <Text variant="bodyStrong">{t('contracts.deal.title')}</Text>
        <Text variant="small" tone="muted">
          {t('contracts.deal.hint')}
        </Text>
        <View style={styles.wrap}>
          {contractsApi.DEAL_ANSWERS.map((a) => (
            <Chip key={a} label={t(`contracts.deal.${a}`)} selected={answer === a} onPress={() => setAnswer(a)} />
          ))}
        </View>
        {needsWho ? (
          <View style={styles.wrap}>
            {deal.options.map((o) => (
              <Chip key={o.id} label={o.displayName} selected={providerId === o.id} onPress={() => setProviderId(o.id)} />
            ))}
          </View>
        ) : null}
        {answer === 'HIRED' || answer === 'HIRED_ELSEWHERE' ? (
          <Input label={t('contracts.deal.price')} value={price} onChangeText={setPrice} keyboardType="decimal-pad" />
        ) : null}
        <Button label={t('contracts.deal.send')} size="sm" loading={busy} disabled={!answer || (needsWho && !providerId)} onPress={() => void send()} />
      </View>
    </Card>
  );
}

/** «مصعدان · زيارتان شهريًا · 12 شهرًا». */
const termsLine = (c: Contract, t: ReturnType<typeof useI18n>['t']) =>
  [t('contracts.row.elevators', { count: c.elevatorsCount }), t('contracts.row.visits', { count: c.visitsPerMonth }), t('contracts.row.months', { count: c.months })].join(' · ');

/** One line per contract. */
export function ContractRow({ c, party, onPress }: { c: Contract; party: string; onPress: () => void }) {
  const { t, locale } = useI18n();
  return (
      <Card onPress={onPress} accessibilityLabel={`${party} ${c.reference}`}>
        <View style={styles.gapSm}>
          <View style={styles.row}>
            <Text variant="bodyStrong" style={styles.flex} numberOfLines={1}>
              {party}
            </Text>
            <Badge label={t(`contracts.status.${c.status}`)} tone={statusTone(c.status)} />
          </View>
          <Text variant="small" tone="muted">
            {c.reference} · {c.buildingAddress}
          </Text>
          <Text variant="small">
            {`${termsLine(c, t)} · ${t('contracts.row.perMonth', { price: formatMoney(c.monthlyPrice, c.currency, c.currencyDecimals, locale) })}`}
          </Text>
          {c.status === 'ACTIVE' ? (
            <Text variant="caption" tone="muted">
              {t('contracts.row.progress', { done: c.summary.confirmed, total: c.summary.total })}
              {c.summary.nextDue ? ` · ${t('contracts.row.next', { date: formatDate(c.summary.nextDue, locale) })}` : ''}
            </Text>
          ) : null}
        </View>
      </Card>
  );
}

/**
 * A contract for either side. `onChange` receives the updated contract;
 * `onRenewed` the new proposal (provider). `extra` renders under the header.
 */
export function ContractView({
  role,
  c,
  onChange,
  onRenewed,
  onOpenPart,
  onRequestPart,
  extra,
}: {
  role: Role;
  c: Contract;
  onChange: (c: Contract) => void;
  onRenewed?: (c: Contract) => void;
  onOpenPart?: (partRequestId: string) => void;
  /** Customer app: opens the part-request form pre-filled with the issue's draft (the customer reviews and sends it). */
  onRequestPart?: (draft: contractsApi.PartDraft) => void;
  extra?: ReactNode;
}) {
  const { t, locale } = useI18n();
  const [busy, setBusy] = useState<string | null>(null);
  const [accepting, setAccepting] = useState(false);
  const [reasonFor, setReasonFor] = useState<'cancel' | 'decline' | null>(null);
  const [reason, setReason] = useState('');
  const [dispute, setDispute] = useState<contractsApi.ContractVisit | null>(null);
  const [logging, setLogging] = useState<contractsApi.ContractVisit | null>(null);
  const date = (s: string | null) => (s ? formatDate(s, locale) : '—');
  const money = (v: number) => formatMoney(v, c.currency, c.currencyDecimals, locale);
  const other = role === 'customer' ? c.providerContact : c.customerContact;
  // One main button on the schedule: the visit whose turn it is.
  const nextVisit = c.visits?.find((v) => v.canLog && v.status === 'SCHEDULED')?.id;

  const run = async (key: string, fn: () => Promise<Contract>, ok?: string) => {
    setBusy(key);
    try {
      onChange(await fn());
      if (ok) toast.success(ok);
      return true;
    } catch (err) {
      toast.error(apiErrorMessage(err, t('contracts.toast.failed')));
      return false;
    } finally {
      setBusy(null);
    }
  };

  return (
    <View style={styles.gap}>
      <View style={styles.row}>
        <Text variant="heading" style={styles.flex}>
          {role === 'customer' ? c.provider.displayName : other?.name ?? c.buildingAddress}
        </Text>
        <Badge label={t(`contracts.status.${c.status}`)} tone={statusTone(c.status)} />
      </View>
      <Text variant="small" tone="muted">
        {c.reference} · {c.buildingAddress}
      </Text>
      {extra}
      <Card>
        <View style={styles.gapSm}>
          <Text>{[termsLine(c, t), c.brand].filter(Boolean).join(' · ')}</Text>
          <Text>{t('contracts.row.perMonth', { price: money(c.monthlyPrice) })} · {t('contracts.field.total')}: {money(c.totalValue)}</Text>
          <Text>
            {t('contracts.field.term')}: {t('contracts.field.fromTo', { from: date(c.startDate), to: date(c.endDate) })}
          </Text>
          <Text variant="small" tone="muted">
            {t('contracts.field.payment')}: {c.billing === 'IN_APP' ? t('contracts.field.inApp') : t('contracts.field.offPlatform')}
          </Text>
          {c.terms ? <Text>{c.terms}</Text> : null}
          {c.proposalExpiresAt ? (
            <Text variant="caption" tone="muted">
              {t('contracts.field.expires', { date: date(c.proposalExpiresAt) })}
            </Text>
          ) : null}
          {c.cancelReason ? (
            <Text variant="small" tone="danger">
              {t('contracts.field.cancelReason', { reason: c.cancelReason })}
            </Text>
          ) : null}
        </View>
      </Card>

      {other && (other.phone || other.whatsappUrl) ? (
        <Card>
          <View style={styles.gapSm}>
            <Text variant="label">{role === 'customer' ? t('contracts.contact.provider') : t('contracts.contact.customer')}</Text>
            <View style={styles.wrap}>
              {other.whatsappUrl ? (
                <Button label={t('contracts.action.whatsapp')} variant="whatsapp" icon="logo-whatsapp" size="sm" onPress={() => void Linking.openURL(other.whatsappUrl!).catch(() => undefined)} />
              ) : null}
              {other.phone ? (
                <Button label={t('contracts.action.call')} variant="outline" icon="call-outline" size="sm" onPress={() => void Linking.openURL(`tel:${other.phone}`).catch(() => undefined)} />
              ) : null}
            </View>
          </View>
        </Card>
      ) : null}

      <View style={styles.gapSm}>
        {c.can.accept ? (
          <Button label={t('contracts.action.accept')} variant="electric" onPress={() => setAccepting(true)} />
        ) : null}
        {c.can.decline ? <Button label={t('contracts.action.decline')} variant="outline" onPress={() => setReasonFor('decline')} /> : null}
        {c.can.withdraw ? <Button label={t('contracts.action.withdraw')} variant="outline" loading={busy === 'withdraw'} onPress={() => void run('withdraw', () => contractsApi.withdraw(c.id))} /> : null}
        {c.can.renew ? (
          <Button
            label={t('contracts.action.renew')}
            variant="electric"
            loading={busy === 'renew'}
            onPress={async () => {
              setBusy('renew');
              try {
                const n = await contractsApi.renew(c.id);
                toast.success(t('contracts.toast.renewed'));
                onRenewed?.(n);
              } catch (err) {
                toast.error(apiErrorMessage(err, t('contracts.toast.failed')));
              } finally {
                setBusy(null);
              }
            }}
          />
        ) : null}
        {c.can.cancel ? <Button label={t('contracts.action.cancel')} variant="ghost" onPress={() => setReasonFor('cancel')} /> : null}
      </View>

      {c.visits?.length ? (
        <>
          <SectionHeader title={`${t('contracts.visit.title')} · ${t('contracts.row.progress', { done: c.summary.confirmed, total: c.summary.total })}`} />
          {c.visits.map((v) => (
            <Card key={v.id}>
              <View style={styles.gapSm}>
                <View style={styles.row}>
                  <Text variant="small" style={styles.flex}>
                    {t('contracts.visit.item', { seq: v.seq, date: date(v.dueDate) })}
                    {v.visitedAt ? ` · ${t('contracts.visit.done', { date: date(v.visitedAt) })}` : ''}
                  </Text>
                  <Badge label={v.confirmedBy === 'AUTO' ? t('contracts.visit.auto') : t(`contracts.visitStatus.${v.status}`)} tone={visitTone(v.status)} />
                </View>
                {v.notes ? <Text>{v.notes}</Text> : null}
                {v.issues.map((i) => (
                  <View key={i.index} style={styles.issue}>
                    <Text variant="bodyStrong">{i.title}</Text>
                    {i.description ? <Text variant="small">{i.description}</Text> : null}
                    {i.needsPart ? <Badge label={t('contracts.visit.needsPart')} tone="electric" /> : null}
                    {i.partRequestId && onOpenPart ? <Button label={t('contracts.action.viewPart')} variant="ghost" size="sm" onPress={() => onOpenPart(i.partRequestId!)} /> : null}
                    {role === 'customer' && i.partRequestDraft && onRequestPart ? (
                      <Button label={t('contracts.action.requestPart')} variant={v.canConfirm ? 'actionOutline' : 'electric'} size="sm" onPress={() => onRequestPart(i.partRequestDraft!)} />
                    ) : null}
                  </View>
                ))}
                {v.disputeNote ? (
                  <Text variant="small" tone="warning">
                    {t('contracts.visit.disputeNote', { note: v.disputeNote })}
                  </Text>
                ) : null}
                {v.canConfirm ? (
                  <View style={styles.wrap}>
                    <Button label={t('contracts.action.confirmVisit')} size="sm" loading={busy === `confirm-${v.id}`} onPress={() => void run(`confirm-${v.id}`, () => contractsApi.confirmVisit(c.id, v.id))} />
                    <Button label={t('contracts.action.dispute')} size="sm" variant="outline" onPress={() => setDispute(v)} />
                  </View>
                ) : null}
                {v.canLog ? (
                  <Button
                    label={v.status === 'SCHEDULED' || v.status === 'MISSED' ? t('contracts.action.log') : t('contracts.action.editLog')}
                    size="sm"
                    variant={v.id === nextVisit ? 'primary' : 'outline'}
                    onPress={() => setLogging(v)}
                  />
                ) : null}
              </View>
            </Card>
          ))}
        </>
      ) : null}

      {/* A year of visits starts here: one look at the terms before it does. */}
      <Modal
        visible={accepting}
        onClose={() => setAccepting(false)}
        title={t('contracts.dialog.acceptTitle')}
        footer={
          <Button
            label={t('contracts.action.accept')}
            loading={busy === 'accept'}
            onPress={async () => {
              await run('accept', () => contractsApi.acceptContract(c.id), t('contracts.toast.accepted'));
              setAccepting(false);
            }}
          />
        }
      >
        <View style={styles.gapSm}>
          <Text variant="bodyStrong">{c.provider.displayName}</Text>
          <Text>{termsLine(c, t)}</Text>
          <Text>{t('contracts.row.perMonth', { price: money(c.monthlyPrice) })}</Text>
          <Text variant="small" tone="muted">
            {t('contracts.dialog.acceptHint')}
          </Text>
        </View>
      </Modal>

      <Modal
        visible={!!reasonFor}
        onClose={() => setReasonFor(null)}
        title={reasonFor === 'cancel' ? t('contracts.dialog.cancelTitle') : t('contracts.dialog.declineTitle')}
        footer={
          <Button
            label={t('contracts.action.confirm')}
            loading={busy === 'reason'}
            disabled={reasonFor === 'cancel' && reason.trim().length < 3}
            onPress={async () => {
              const ok = await run('reason', () =>
                reasonFor === 'decline'
                  ? contractsApi.declineContract(c.id, reason.trim() || undefined)
                  : role === 'customer'
                    ? contractsApi.cancelContract(c.id, reason.trim())
                    : contractsApi.providerCancel(c.id, reason.trim()),
              );
              if (ok) {
                setReasonFor(null);
                setReason('');
              }
            }}
          />
        }
      >
        <View style={styles.gap}>
          {reasonFor === 'cancel' ? <Text tone="muted">{t('contracts.dialog.cancelHint')}</Text> : null}
          <Input label={t('contracts.dialog.reason')} value={reason} onChangeText={setReason} multiline />
        </View>
      </Modal>

      <Modal
        visible={!!dispute}
        onClose={() => setDispute(null)}
        title={t('contracts.visit.disputeTitle')}
        footer={
          <Button
            label={t('contracts.deal.send')}
            loading={busy === 'dispute'}
            disabled={reason.trim().length < 3}
            onPress={async () => {
              if (dispute && (await run('dispute', () => contractsApi.disputeVisit(c.id, dispute.id, reason.trim())))) {
                setDispute(null);
                setReason('');
              }
            }}
          />
        }
      >
        <Input label={t('contracts.visit.disputeHint')} value={reason} onChangeText={setReason} multiline />
      </Modal>

      {logging ? <LogVisitSheet c={c} visit={logging} onClose={() => setLogging(null)} onSaved={(n) => { onChange(n); setLogging(null); }} /> : null}
    </View>
  );
}

/** Provider: log a visit (date, notes, photos, issues; "needs a part" gives the customer a part-request draft). */
function LogVisitSheet({ c, visit, onClose, onSaved }: { c: Contract; visit: contractsApi.ContractVisit; onClose: () => void; onSaved: (c: Contract) => void }) {
  const { t } = useI18n();
  const [visitedAt, setVisitedAt] = useState(visit.visitedAt?.slice(0, 10) ?? localDay());
  const [notes, setNotes] = useState(visit.notes ?? '');
  const [photos, setPhotos] = useState<string[]>(visit.photos);
  const [issues, setIssues] = useState(visit.issues.map((i) => ({ title: i.title, description: i.description ?? '', needsPart: i.needsPart })));
  const [busy, setBusy] = useState(false);
  const [uploading, setUploading] = useState(false);

  const addPhoto = async () => {
    const res = await pickImages(Math.max(1, 10 - photos.length));
    if (res.status !== 'picked') return;
    setUploading(true);
    try {
      for (const img of res.images) {
        const url = await uploadCompressedImage(img);
        setPhotos((p) => [...p, url]);
      }
    } catch (err) {
      toast.error(apiErrorMessage(err, t('contracts.toast.failed')));
    } finally {
      setUploading(false);
    }
  };
  const save = async () => {
    const d = new Date(`${visitedAt}T12:00:00Z`);
    if (Number.isNaN(d.getTime())) {
      toast.error(t('contracts.toast.failed'));
      return;
    }
    setBusy(true);
    try {
      const n = await contractsApi.logVisit(c.id, visit.id, {
        visitedAt: d.toISOString(),
        notes: notes.trim() || undefined,
        photos,
        issues: issues.filter((i) => i.title.trim().length >= 2).map((i) => ({ title: i.title.trim(), description: i.description.trim() || undefined, needsPart: i.needsPart })),
      });
      toast.success(t('contracts.toast.logged'));
      onSaved(n);
    } catch (err) {
      toast.error(apiErrorMessage(err, t('contracts.toast.failed')));
    } finally {
      setBusy(false);
    }
  };
  return (
    <Modal visible onClose={onClose} title={t('contracts.visit.logTitle', { seq: visit.seq })} footer={<Button label={t('contracts.action.save')} loading={busy} disabled={uploading} onPress={() => void save()} />}>
      <View style={styles.gap}>
        <Input label={t('contracts.visit.date')} value={visitedAt} onChangeText={setVisitedAt} />
        <Input label={t('contracts.visit.notes')} value={notes} onChangeText={setNotes} multiline />
        <View style={styles.wrap}>
          {photos.map((u) => (
            <Chip key={u} label={`${photos.indexOf(u) + 1}`} selected onPress={() => setPhotos((p) => p.filter((x) => x !== u))} icon="close" />
          ))}
          {photos.length < 10 ? <Button label={t('contracts.action.addPhoto')} variant="outline" size="sm" icon="camera-outline" loading={uploading} onPress={() => void addPhoto()} /> : null}
        </View>
        {issues.map((i, idx) => (
          <Card key={idx}>
            <View style={styles.gapSm}>
              <Input label={t('contracts.visit.issueTitle')} value={i.title} onChangeText={(v) => setIssues((l) => l.map((x, j) => (j === idx ? { ...x, title: v } : x)))} />
              <Input label={t('contracts.visit.issueDetails')} value={i.description} onChangeText={(v) => setIssues((l) => l.map((x, j) => (j === idx ? { ...x, description: v } : x)))} />
              <Chip label={t('contracts.visit.issueNeedsPart')} selected={i.needsPart} onPress={() => setIssues((l) => l.map((x, j) => (j === idx ? { ...x, needsPart: !x.needsPart } : x)))} />
            </View>
          </Card>
        ))}
        {issues.length < 10 ? <Button label={t('contracts.action.addIssue')} variant="ghost" size="sm" icon="add" onPress={() => setIssues((l) => [...l, { title: '', description: '', needsPart: false }])} /> : null}
      </View>
    </Modal>
  );
}

// ── tenders: scale (form), richer teaser, after-award follow-up ─────────────

export type ScaleForm = { buildingType: tendersApi.TenderBuildingType | null; floors: string; elevatorsCount: string; valueBand: tendersApi.TenderValueBand | null };
export const scaleForm = (s?: tendersApi.TenderScale | null): ScaleForm => ({
  buildingType: s?.buildingType ?? null,
  floors: s?.floors ? String(s.floors) : '',
  elevatorsCount: s?.elevatorsCount ? String(s.elevatorsCount) : '',
  valueBand: s?.valueBand ?? null,
});
/** Form → API body (null clears). */
export function scaleBody(f: ScaleForm) {
  const int = (v: string) => {
    const n = Number(normalizeDigits(v));
    return v.trim() && Number.isInteger(n) && n > 0 ? n : null;
  };
  return { buildingType: f.buildingType, floors: int(f.floors), elevatorsCount: int(f.elevatorsCount), valueBand: f.valueBand };
}

/** Optional scale chips/inputs on the tender form. */
export function ScaleFields({ value, onChange }: { value: ScaleForm; onChange: (v: ScaleForm) => void }) {
  const { t } = useI18n();
  return (
    <View style={styles.gapSm}>
      <Text variant="label">{t('contracts.tender.scaleTitle')}</Text>
      <Text variant="small" tone="muted">
        {t('contracts.tender.buildingType')}
      </Text>
      <View style={styles.wrap}>
        {tendersApi.TENDER_BUILDING_TYPES.map((b) => (
          <Chip key={b} label={t(`contracts.tender.building.${b}`)} selected={value.buildingType === b} onPress={() => onChange({ ...value, buildingType: value.buildingType === b ? null : b })} />
        ))}
      </View>
      <Text variant="small" tone="muted">
        {t('contracts.tender.valueBand')}
      </Text>
      <View style={styles.wrap}>
        {tendersApi.TENDER_VALUE_BANDS.map((b) => (
          <Chip key={b} label={t(`contracts.tender.band.${b}`)} selected={value.valueBand === b} onPress={() => onChange({ ...value, valueBand: value.valueBand === b ? null : b })} />
        ))}
      </View>
      <View style={styles.row}>
        <View style={styles.flex}>
          <Input label={t('contracts.tender.floors')} value={value.floors} onChangeText={(v) => onChange({ ...value, floors: v })} keyboardType="number-pad" />
        </View>
        <View style={styles.flex}>
          <Input label={t('contracts.tender.elevators')} value={value.elevatorsCount} onChangeText={(v) => onChange({ ...value, elevatorsCount: v })} keyboardType="number-pad" />
        </View>
      </View>
    </View>
  );
}

/** Scale, bidders already in, and the customer's seriousness (bidder views). */
export function TeaserTrust({ teaser }: { teaser: Pick<tendersApi.TenderTeaser, 'scale' | 'currency' | 'companiesJoined' | 'customer'> }) {
  const { t, locale } = useI18n();
  const s = teaser.scale;
  const parts = [
    s?.buildingType ? t(`contracts.tender.building.${s.buildingType}`) : null,
    s?.floors ? t('contracts.tender.floorsN', { count: s.floors }) : null,
    s?.elevatorsCount ? t('contracts.tender.elevatorsN', { count: s.elevatorsCount }) : null,
    s?.valueBand ? `${t(`contracts.tender.band.${s.valueBand}`)} ${currencyLabel(teaser.currency, locale)}` : null,
  ].filter(Boolean);
  const c = teaser.customer;
  return (
    <View style={styles.gapSm}>
      {parts.length ? <Text variant="small">{parts.join(' · ')}</Text> : null}
      {teaser.companiesJoined != null ? (
        <Text variant="small" tone="muted">
          {t('contracts.tender.joined', { count: teaser.companiesJoined })}
        </Text>
      ) : null}
      {c ? (
        <Text variant="small" tone="muted">
          {c.published === 0
            ? t('contracts.tender.firstTender')
            : [
                t('contracts.tender.customer', { count: c.published }),
                c.awarded ? t('contracts.tender.awarded', { count: c.awarded }) : null,
                c.cancelled ? t('contracts.tender.cancelled', { count: c.cancelled }) : null,
                c.awarded && c.awardRate != null ? t('contracts.tender.awardRate', { rate: c.awardRate }) : null,
                c.reliability.average != null ? t('contracts.tender.reliability', { avg: c.reliability.average, count: c.reliability.count }) : null,
              ]
                .filter(Boolean)
                .join(' · ')}
        </Text>
      ) : null}
    </View>
  );
}

/** «المشروع ماشي؟» after the award; the winner also rates the customer. */
export function FollowUpBox({
  mine,
  other,
  otherKey,
  submit,
  rate,
}: {
  mine: tendersApi.TenderProgress | null;
  other: tendersApi.TenderProgress | null;
  otherKey: 'otherCompany' | 'otherCustomer';
  submit: (s: tendersApi.TenderProgress) => Promise<unknown>;
  rate?: { allowed: boolean; done: { rating: number } | null; submit: (rating: number, comment?: string) => Promise<unknown> };
}) {
  const { t } = useI18n();
  const [busy, setBusy] = useState<string | null>(null);
  const [stars, setStars] = useState(0);
  const [comment, setComment] = useState('');
  const go = async (key: string, fn: () => Promise<unknown>) => {
    setBusy(key);
    try {
      await fn();
      toast.success(t('contracts.toast.saved'));
    } catch (err) {
      toast.error(apiErrorMessage(err, t('contracts.toast.failed')));
    } finally {
      setBusy(null);
    }
  };
  return (
    <Card>
      <View style={styles.gapSm}>
        <Text variant="bodyStrong">{t('contracts.tender.followUp')}</Text>
        <View style={styles.wrap}>
          {tendersApi.TENDER_PROGRESS.map((p) => (
            <Chip key={p} label={t(`contracts.tender.progress.${p}`)} selected={mine === p} disabled={!!busy} onPress={() => void go(p, () => submit(p))} />
          ))}
        </View>
        {other ? (
          <Text variant="small" tone="muted">
            {t(`contracts.tender.${otherKey}`, { status: t(`contracts.tender.progress.${other}`) })}
          </Text>
        ) : null}
        {rate ? (
          rate.done ? (
            <Text variant="small">{t('contracts.tender.yourRating', { rating: rate.done.rating })}</Text>
          ) : rate.allowed ? (
            <View style={styles.gapSm}>
              <Text variant="small">{t('contracts.tender.rateCustomer')}</Text>
              <Stars rating={stars} size={28} onChange={setStars} />
              <Input label={t('contracts.tender.comment')} value={comment} onChangeText={setComment} multiline />
              <Button label={t('contracts.tender.sendRating')} size="sm" disabled={!stars} loading={busy === 'rate'} onPress={() => void go('rate', () => rate.submit(stars, comment.trim() || undefined))} />
            </View>
          ) : null
        ) : null}
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  gap: { gap: 10 },
  gapSm: { gap: 6 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  flex: { flex: 1 },
  stat: { minWidth: 120 },
  issue: { gap: 4, paddingVertical: 4 },
});
