/**
 * Pricing a multi-item request line by line: unit price (× the customer's
 * quantity), "alternative" toggle, note and supply days per line. Lines left
 * empty are simply not priced (the customer sees "priced N of M"). The total
 * is the sum by default; the trader may lower it (bundle discount), never raise it.
 */

import { View } from 'react-native';
import { Chip, Input, Text, currencyLabel, formatMoney, useI18n, useTheme, type TraderMarketRequest } from '@montra/core';
import { sanitizeDecimalInput, sanitizeWholeInput } from '../shared/format';
import { looksLikeContact } from './contactHint';
import { MAX_LEAD_DAYS, linesSum, requestLinesOf, type LinePriceRow, type OfferErrors, type OfferFormState } from './offerFormState';

interface Props {
  request: TraderMarketRequest;
  state: OfferFormState;
  onChange: (next: OfferFormState) => void;
  errors: OfferErrors;
}

export function LinePricesForm({ request, state, onChange, errors }: Props) {
  const { t, locale } = useI18n();
  const theme = useTheme();
  const lines = requestLinesOf(request);
  const currency = request.country.currency;
  const decimals = request.country.currencyDecimals;
  const setLine = (no: number, patch: Partial<LinePriceRow>) =>
    onChange({
      ...state,
      linePrices: { ...state.linePrices, [String(no)]: { ...(state.linePrices[String(no)] ?? { price: '', alternative: false, note: '', lead: '' }), ...patch } },
    });
  const sum = linesSum(state, lines, decimals);
  const priced = lines.filter((l) => (state.linePrices[String(l.no)]?.price ?? '').trim()).length;

  return (
    <View style={{ gap: theme.spacing.md }}>
      <View style={{ gap: 4 }}>
        <Text variant="label">{t('trader.lines.pricesTitle')}</Text>
        <Text variant="caption">{t('trader.lines.pricesHint')}</Text>
      </View>
      {lines.map((l) => {
        const row = state.linePrices[String(l.no)] ?? { price: '', alternative: false, note: '', lead: '' };
        return (
          <View key={l.no} style={{ gap: theme.spacing.sm, borderBottomWidth: 1, borderBottomColor: theme.colors.border, paddingBottom: theme.spacing.md }}>
            <Text variant="bodyStrong">{`${l.no}. ${l.name}`}</Text>
            <Text variant="small">
              {[t('trader.lines.qty', { count: l.quantity }) + (l.unit ? ` ${l.unit}` : ''), l.kind === 'SERVICE' ? t('trader.lines.service') : null, l.brand, l.partNumber, l.notes]
                .filter(Boolean)
                .join(' · ')}
            </Text>
            <View style={{ flexDirection: 'row', gap: theme.spacing.sm, alignItems: 'flex-start' }}>
              <Input
                containerStyle={{ flex: 1 }}
                label={t('trader.lines.unitPrice', { currency: currencyLabel(currency, locale) })}
                accessibilityLabel={t('trader.lines.unitPriceA11y', { no: l.no })}
                value={row.price}
                ltr
                keyboardType={decimals > 0 ? 'decimal-pad' : 'number-pad'}
                inputMode={decimals > 0 ? 'decimal' : 'numeric'}
                placeholder={t('trader.lines.notPriced')}
                error={errors.lineErrors?.[String(l.no)]}
                onChangeText={(v: string) => setLine(l.no, { price: sanitizeDecimalInput(v, decimals) })}
              />
              <Input
                containerStyle={{ width: 110 }}
                label={t('trader.lines.lead')}
                accessibilityLabel={t('trader.lines.leadA11y', { no: l.no })}
                value={row.lead}
                ltr
                keyboardType="number-pad"
                maxLength={String(MAX_LEAD_DAYS).length}
                onChangeText={(v: string) => setLine(l.no, { lead: sanitizeWholeInput(v) })}
              />
            </View>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: theme.spacing.sm }}>
              <Chip label={t('trader.lines.alternative')} icon="swap-horizontal" selected={row.alternative} onPress={() => setLine(l.no, { alternative: !row.alternative })} />
            </View>
            <Input
              placeholder={row.alternative ? t('trader.lines.alternativePlaceholder') : t('trader.lines.notePlaceholder')}
              accessibilityLabel={t('trader.lines.noteA11y', { no: l.no })}
              value={row.note}
              maxLength={300}
              hint={looksLikeContact(row.note) ? t('trader.offer.noteHint') : undefined}
              onChangeText={(v: string) => setLine(l.no, { note: v })}
            />
          </View>
        );
      })}
      {errors.prices ? (
        <Text variant="caption" tone="danger" accessibilityLiveRegion="polite">
          {errors.prices}
        </Text>
      ) : null}
      <Text variant="small">{t('trader.lines.coverage', { priced, of: lines.length })}</Text>
      <Text variant="bodyStrong">{t('trader.lines.sum', { price: formatMoney(sum, currency, decimals, locale) })}</Text>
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
    </View>
  );
}
