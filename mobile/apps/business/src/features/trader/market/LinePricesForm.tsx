/**
 * Fast line pricing (v2 dense): one compact row per request line — name, qty and
 * brand on the start side, the unit price field on the end side (LTR, decimal
 * keypad, clamped to the currency's minor units) — so a trader prices a list by
 * moving from field to field. Lead time, «alternative» and the line note fold
 * under «تفاصيل» per line. Lines left empty are not priced (the customer sees
 * «priced N of M»). The total lives in the screen's sticky footer; a lower total
 * (bundle discount) folds under «خصم على المجموع».
 */

import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Chip, Icon, Input, Price, Text, currencyLabel, useI18n, useTheme, type RequestLine, type TraderMarketRequest } from '@montra/core';
import { space } from '../../business/dense/tokens';
import { sanitizeDecimalInput, sanitizeWholeInput } from '../shared/format';
import { looksLikeContact } from './contactHint';
import { MAX_LEAD_DAYS, linesSum, requestLinesOf, type LinePriceRow, type OfferErrors, type OfferFormState } from './offerFormState';

interface Props {
  request: TraderMarketRequest;
  state: OfferFormState;
  onChange: (next: OfferFormState) => void;
  errors: OfferErrors;
}

const EMPTY: LinePriceRow = { price: '', alternative: false, note: '', lead: '' };

export function LinePricesForm({ request, state, onChange, errors }: Props) {
  const { t, locale } = useI18n();
  const theme = useTheme();
  const c = theme.colors;
  const lines = requestLinesOf(request);
  const currency = request.country.currency;
  const decimals = request.country.currencyDecimals;
  // Open while a total is set (also when the form is re-filled from an existing offer)
  // or after the user opens it; collapsing clears the total so a hidden discount is never sent.
  const [expanded, setExpanded] = useState(false);
  const setLine = (no: number, patch: Partial<LinePriceRow>) =>
    onChange({ ...state, linePrices: { ...state.linePrices, [String(no)]: { ...(state.linePrices[String(no)] ?? EMPTY), ...patch } } });
  const sum = linesSum(state, lines, decimals);
  const priced = lines.filter((l) => (state.linePrices[String(l.no)]?.price ?? '').trim()).length;
  const showDiscount = expanded || !!state.total.trim() || !!errors.total;
  const toggleDiscount = () => {
    if (!showDiscount) return setExpanded(true);
    setExpanded(false);
    if (state.total) onChange({ ...state, total: '' });
  };

  return (
    <View style={styles.wrap}>
      <View style={styles.headLine}>
        <Text variant="label" style={styles.flex}>
          {t('trader.lines.pricesTitle')}
        </Text>
        {lines.length > 1 ? (
          <Text variant="small" tone="muted" tabular>
            {t('trader.lines.coverage', { priced, of: lines.length })}
          </Text>
        ) : null}
      </View>
      <Text variant="small" tone="muted">
        {t('trader.lines.unitPriceIn', { currency: currencyLabel(currency, locale) })}
      </Text>
      <View>
        {lines.map((l, i) => (
          <LineRow
            key={l.no}
            line={l}
            last={i === lines.length - 1}
            row={state.linePrices[String(l.no)] ?? EMPTY}
            error={errors.lineErrors?.[String(l.no)]}
            decimals={decimals}
            currency={currency}
            numbered={lines.length > 1}
            onChange={(patch) => setLine(l.no, patch)}
          />
        ))}
      </View>
      {errors.prices ? (
        <Text variant="caption" tone="danger" accessibilityLiveRegion="polite">
          {errors.prices}
        </Text>
      ) : null}
      {priced > 0 ? (
        <Pressable
          onPress={toggleDiscount}
          accessibilityRole="button"
          accessibilityState={{ expanded: showDiscount }}
          accessibilityLabel={t('trader.lines.discountToggle')}
          style={styles.disclosure}
        >
          <Icon name={showDiscount ? 'chevron-up' : 'chevron-down'} size={20} color={c.actionText} />
          <Text variant="label" tone="link">
            {t('trader.lines.discountToggle')}
          </Text>
        </Pressable>
      ) : null}
      {showDiscount && priced > 0 ? (
        <Input
          label={t('trader.lines.total', { currency: currencyLabel(currency, locale) })}
          hint={t('trader.lines.totalHint')}
          value={state.total}
          ltr
          keyboardType={decimals > 0 ? 'decimal-pad' : 'number-pad'}
          inputMode={decimals > 0 ? 'decimal' : 'numeric'}
          placeholder={sum > 0 ? String(sum) : '0'}
          error={errors.total}
          onChangeText={(v: string) => onChange({ ...state, total: sanitizeDecimalInput(v, decimals) })}
        />
      ) : null}
    </View>
  );
}

function LineRow({
  line,
  row,
  error,
  decimals,
  currency,
  numbered,
  last,
  onChange,
}: {
  line: RequestLine;
  row: LinePriceRow;
  error?: string;
  decimals: number;
  currency: string;
  numbered: boolean;
  last: boolean;
  onChange: (patch: Partial<LinePriceRow>) => void;
}) {
  const { t } = useI18n();
  const theme = useTheme();
  const c = theme.colors;
  const [open, setOpen] = useState(!!(row.note || row.lead || row.alternative));
  const unit = Number((row.price || '').replace(',', '.'));
  const subtotal = Number.isFinite(unit) && unit > 0 && line.quantity > 1 ? unit * line.quantity : null;
  const meta = [
    t('trader.lines.qty', { count: line.quantity }) + (line.unit ? ` ${line.unit}` : ''),
    line.kind === 'SERVICE' ? t('trader.lines.service') : null,
    line.brand,
    line.partNumber,
  ]
    .filter(Boolean)
    .join(' · ');

  return (
    <View style={[styles.line, { borderBottomColor: c.divider, borderBottomWidth: last ? 0 : 1 }]}>
      <View style={styles.lineTop}>
        <View style={styles.lineText}>
          <Text variant="label" numberOfLines={2}>
            {numbered ? `${line.no}. ${line.name}` : line.name}
          </Text>
          <Text variant="small" tone="muted" numberOfLines={1}>
            {meta}
          </Text>
          {line.notes ? (
            <Text variant="small" tone="muted" numberOfLines={2}>
              {line.notes}
            </Text>
          ) : null}
        </View>
        <View style={styles.priceCol}>
          <Input
            containerStyle={styles.priceInput}
            accessibilityLabel={t('trader.lines.unitPriceA11y', { no: line.no })}
            value={row.price}
            ltr
            keyboardType={decimals > 0 ? 'decimal-pad' : 'number-pad'}
            inputMode={decimals > 0 ? 'decimal' : 'numeric'}
            placeholder={t('trader.lines.pricePlaceholder')}
            error={error}
            onChangeText={(v: string) => onChange({ price: sanitizeDecimalInput(v, decimals) })}
          />
          {subtotal !== null ? (
            <Price amount={subtotal} currency={currency} decimals={decimals} variant="small" style={{ color: c.textMuted, alignSelf: 'flex-end' }} />
          ) : null}
        </View>
      </View>
      <Pressable
        onPress={() => setOpen((o) => !o)}
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        accessibilityLabel={t('trader.lines.detailsA11y', { no: line.no })}
        style={styles.disclosure}
      >
        <Icon name={open ? 'chevron-up' : 'chevron-down'} size={20} color={c.actionText} />
        <Text variant="small" tone="link" style={{ fontWeight: '600' }}>
          {t('trader.lines.details')}
        </Text>
      </Pressable>
      {open ? (
        <View style={styles.details}>
          <View style={styles.detailRow}>
            <Chip label={t('trader.lines.alternative')} icon="swap-horizontal" selected={row.alternative} onPress={() => onChange({ alternative: !row.alternative })} />
            <Input
              containerStyle={styles.lead}
              label={t('trader.lines.lead')}
              accessibilityLabel={t('trader.lines.leadA11y', { no: line.no })}
              value={row.lead}
              ltr
              keyboardType="number-pad"
              maxLength={String(MAX_LEAD_DAYS).length}
              onChangeText={(v: string) => onChange({ lead: sanitizeWholeInput(v) })}
            />
          </View>
          <Input
            placeholder={row.alternative ? t('trader.lines.alternativePlaceholder') : t('trader.lines.notePlaceholder')}
            accessibilityLabel={t('trader.lines.noteA11y', { no: line.no })}
            value={row.note}
            maxLength={300}
            hint={looksLikeContact(row.note) ? t('trader.offer.noteHint') : undefined}
            onChangeText={(v: string) => onChange({ note: v })}
          />
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: space.s8 },
  headLine: { flexDirection: 'row', alignItems: 'center', gap: space.s8 },
  flex: { flex: 1 },
  line: { paddingVertical: space.s12, gap: space.s4 },
  lineTop: { flexDirection: 'row', alignItems: 'flex-start', gap: space.s12 },
  lineText: { flex: 1, minWidth: 0, gap: space.s4 },
  priceCol: { width: 136, gap: space.s4, alignItems: 'stretch' },
  priceInput: { width: 136 },
  disclosure: { flexDirection: 'row', alignItems: 'center', gap: space.s4, minHeight: 44, alignSelf: 'flex-start' },
  details: { gap: space.s12, paddingBottom: space.s4 },
  detailRow: { flexDirection: 'row', alignItems: 'flex-end', gap: space.s12 },
  lead: { width: 120 },
});
