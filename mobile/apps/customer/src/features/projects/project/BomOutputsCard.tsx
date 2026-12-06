/**
 * The four outputs of the free BOM tool (docs/BOM_TOOL.md) and the «تقديري»
 * total, shared by the saved project screen (project/[id]) and the guest
 * tool (project/tool). Same contract as the web components/projects/BomOutputs.tsx:
 *
 * - Excel — free (handler from the screen: saved or guest export).
 * - «اشترِ البنود المتوفرة من المتجر» — matched + priced lines to the cart in
 *   one action, store countries only; lines not added are listed.
 * - «اطلب عروض أسعار للبنود» — free: seeds the request form's draft
 *   (all lines or the picked ones, ≤ 30) and opens /request/new.
 * - «حوّلها إلى مناقصة» — a creation fee may apply (tenders settings).
 */

import { useMemo, useState, type ReactNode } from 'react';
import { Alert, Pressable, View } from 'react-native';
import { router } from 'expo-router';
import {
  Badge,
  Button,
  Card,
  Icon,
  Loading,
  MAX_REQUEST_LINES,
  Text,
  formatMoney,
  projectsApi,
  storeApi,
  toast,
  useI18n,
  useTheme,
  type IconName,
} from '@montra/core';
import { useCart } from '../../store/cart/cartStore';
import { useStoreAvailability } from '../../store/availability/useStoreAvailability';
import { hasStoredMarketDraft, planStoreLines, seedMarketDraft, toMarketRequest, type OutputLine } from './bomOutputs';

interface Props {
  lines: OutputLine[];
  estimate: projectsApi.BomEstimate | null;
  estimateLoading?: boolean;
  name: string;
  onExportExcel: () => void;
  exporting?: boolean;
  onConvertToTender: () => void;
  disabled?: boolean;
}

export function BomOutputsCard({ lines, estimate, estimateLoading, name, onExportExcel, exporting, onConvertToTender, disabled }: Props) {
  const { t, locale } = useI18n();
  const theme = useTheme();
  const store = useStoreAvailability();
  const [buying, setBuying] = useState(false);
  const [notAdded, setNotAdded] = useState<Array<{ name: string; reason: string }> | null>(null);
  const [added, setAdded] = useState(0);
  const [picking, setPicking] = useState(false);
  const [selected, setSelected] = useState<Record<string, boolean>>({});

  const plan = useMemo(() => planStoreLines(lines, estimate), [lines, estimate]);
  const picked = lines.filter((l) => selected[l.key]);
  const chosen = picked.length ? picked : lines;
  const empty = !lines.length || !!disabled;
  const summary = estimate?.summary;
  const money = (v: number) => formatMoney(v, summary?.currency ?? projectsApi.DEFAULT_CURRENCY, 0, locale);

  const buy = async () => {
    if (!store.available) {
      toast.error(t('projects.bomTool.storeUnavailable'));
      return;
    }
    setBuying(true);
    const out: Array<{ name: string; reason: string }> = plan.skipped.map((s) => ({
      name: s.name,
      reason: t(s.reason === 'noMatch' ? 'projects.bomTool.skipNoMatch' : 'projects.bomTool.skipNoPrice'),
    }));
    let count = 0;
    try {
      for (const line of plan.add) {
        try {
          const item = await storeApi.getItem(line.itemId);
          if (!(Number(item.finalPrice) > 0)) {
            out.push({ name: line.name, reason: t('projects.bomTool.skipNoPrice') });
            continue;
          }
          if (useCart.getState().add(item, line.quantity) === 'full') {
            out.push({ name: line.name, reason: t('projects.bomTool.skipCartFull') });
            continue;
          }
          count++;
          if (line.limitedStock) out.push({ name: line.name, reason: t('projects.bomTool.skipLimitedStock') });
        } catch {
          out.push({ name: line.name, reason: t('projects.bomTool.skipGone') });
        }
      }
    } finally {
      setBuying(false);
    }
    setNotAdded(out);
    setAdded(count);
    if (count) toast.success(t('projects.bomTool.addedToCart', { count }));
    else toast.error(t('projects.bomTool.nothingAdded'));
  };

  const openRequest = async () => {
    const prefill = toMarketRequest(chosen);
    if (!prefill) return;
    const go = async () => {
      await seedMarketDraft(prefill, t('projects.bomTool.marketDescription', { name }));
      if (prefill.dropped > 0) toast.info(t('projects.bomTool.marketTruncated', { max: MAX_REQUEST_LINES, count: prefill.dropped }));
      router.push('/request/new');
    };
    if (await hasStoredMarketDraft()) {
      Alert.alert(t('projects.bomTool.requestQuotes'), t('projects.bomTool.replaceMarketDraft'), [
        { text: t('common.cancel'), style: 'cancel' },
        { text: t('common.confirm'), onPress: () => void go() },
      ]);
    } else {
      await go();
    }
  };

  return (
    <View style={{ gap: theme.spacing.md }}>
      <Text variant="subheading" accessibilityRole="header">
        {t('projects.bomTool.outputsTitle')}
      </Text>

      <Card>
        <View style={{ gap: theme.spacing.xs }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: theme.spacing.sm }}>
            <Text variant="bodyStrong" style={{ flex: 1 }}>
              {t('projects.bomTool.estimateTitle')}
            </Text>
            <Badge label={t('projects.bomTool.estimateBadge')} tone="warning" />
          </View>
          {estimateLoading ? (
            <Loading inline />
          ) : summary && summary.pricedLines > 0 ? (
            <>
              <Text variant="title" style={{ writingDirection: 'ltr' }}>
                {`${money(summary.low)} – ${money(summary.high)}`}
              </Text>
              <Text variant="caption">
                {t('projects.bomTool.estimateCoverage', { priced: summary.pricedLines, total: summary.totalLines })}
                {summary.unpricedLines > 0 ? ` ${t('projects.bomTool.estimateUnpriced', { count: summary.unpricedLines })}` : ''}
              </Text>
            </>
          ) : (
            <Text variant="caption">{t('projects.bomTool.estimateNone')}</Text>
          )}
          <Text variant="caption">{t('projects.bomTool.estimateNote')}</Text>
        </View>
      </Card>

      <Output icon="document-outline" title={t('projects.bomTool.exportExcel')} hint={t('projects.bomTool.outExcelHint')} badge={<Badge label={t('projects.bomTool.free')} tone="success" />}>
        <Button label={t('projects.bomTool.exportExcel')} variant="outline" icon="document-outline" onPress={onExportExcel} loading={exporting} disabled={empty || exporting} fullWidth />
      </Output>

      <Output
        icon="cart-outline"
        title={t('projects.bomTool.buyFromStore')}
        hint={store.available ? t('projects.bomTool.outStoreHint', { count: plan.add.length }) : t('projects.bomTool.storeUnavailable')}
        badge={<Badge label={t('projects.bomTool.storePrices')} tone="primary" />}
      >
        <Button
          label={t('projects.bomTool.buyFromStore')}
          variant="outline"
          icon="cart-outline"
          onPress={() => void buy()}
          loading={buying}
          disabled={empty || buying || !plan.add.length || !store.available || !!estimateLoading}
          fullWidth
        />
        {added > 0 ? <Button label={t('projects.bomTool.openCart')} variant="ghost" onPress={() => router.push('/shop/cart')} fullWidth /> : null}
        {notAdded && notAdded.length > 0 ? (
          <View style={{ gap: 2 }}>
            <Text variant="label">{t('projects.bomTool.notAddedTitle')}</Text>
            {notAdded.slice(0, 12).map((s, i) => (
              <Text key={i} variant="caption">{`• ${s.name} — ${s.reason}`}</Text>
            ))}
            {notAdded.length > 12 ? <Text variant="caption">{`… +${notAdded.length - 12}`}</Text> : null}
            <Text variant="caption">{t('projects.bomTool.notAddedHint')}</Text>
          </View>
        ) : null}
      </Output>

      <Output
        icon="chatbubbles-outline"
        title={t('projects.bomTool.requestQuotes')}
        hint={t('projects.bomTool.outRequestHint', { max: MAX_REQUEST_LINES })}
        badge={<Badge label={t('projects.bomTool.free')} tone="success" />}
      >
        <Button
          label={picked.length ? t('projects.bomTool.requestSelected', { count: picked.length }) : t('projects.bomTool.requestQuotes')}
          variant="outline"
          icon="chatbubbles-outline"
          onPress={() => void openRequest()}
          disabled={empty}
          fullWidth
        />
        <Button label={t('projects.bomTool.pickLines')} variant="ghost" onPress={() => setPicking((p) => !p)} disabled={empty} fullWidth />
        {picking
          ? lines.map((l) => {
              const on = !!selected[l.key];
              return (
                <Pressable
                  key={l.key}
                  onPress={() => setSelected((s) => ({ ...s, [l.key]: !on }))}
                  accessibilityRole="checkbox"
                  accessibilityState={{ checked: on }}
                  accessibilityLabel={l.name}
                  style={{ flexDirection: 'row', alignItems: 'center', gap: theme.spacing.sm, minHeight: 48 }}
                >
                  <Icon name={on ? 'checkbox' : 'square-outline'} size={22} color={on ? theme.colors.primary : theme.colors.textMuted} />
                  <Text variant="body" numberOfLines={1} style={{ flex: 1 }}>
                    {`${l.name} × ${l.quantity}`}
                  </Text>
                </Pressable>
              );
            })
          : null}
      </Output>

      <Output icon="hammer-outline" title={t('projects.bomTool.convertToTender')} hint={t('projects.bomTool.outTenderHint')} badge={<Badge label={t('projects.bomTool.mayHaveFee')} tone="warning" />}>
        <Button label={t('projects.bomTool.convertToTender')} variant="electric" icon="hammer-outline" onPress={onConvertToTender} disabled={empty} fullWidth />
      </Output>
    </View>
  );
}

function Output({ icon, title, hint, badge, children }: { icon: IconName; title: string; hint: string; badge: ReactNode; children: ReactNode }) {
  const theme = useTheme();
  return (
    <Card>
      <View style={{ gap: theme.spacing.sm }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: theme.spacing.sm }}>
          <Icon name={icon} size={20} color={theme.colors.electric} />
          <Text variant="bodyStrong" style={{ flex: 1 }}>
            {title}
          </Text>
          {badge}
        </View>
        <Text variant="caption">{hint}</Text>
        {children}
      </View>
    </Card>
  );
}
