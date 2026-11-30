import { useEffect, useState } from 'react';
import { Pressable, View } from 'react-native';
import {
  Button,
  Chip,
  Icon,
  Input,
  MAX_OFFER_OPTIONS,
  Text,
  currencyLabel,
  useI18n,
  useTheme,
  type TraderMarketRequest,
  listSeparator,
} from '@montra/core';
import { Section } from '../shared/Section';
import { looksLikeContact } from './contactHint';
import { sanitizeDecimalInput, sanitizeWholeInput } from '../shared/format';
import { LinePricesForm } from './LinePricesForm';
import { OfferFile } from './OfferFile';
import { MAX_DELIVERY_DAYS, MAX_WARRANTY_MONTHS, VALIDITY_OPTIONS, newRow, type AgentChoice, type OfferErrors, type OfferFormState } from './offerForm';

export interface OfferFormProps {
  request: TraderMarketRequest;
  state: OfferFormState;
  onChange: (next: OfferFormState) => void;
  errors: OfferErrors;
}

/**
 * The offer fields. Prices use the decimal keypad and are clamped to the
 * request country's minor units while typing (3 for KWD, 0 for IQD…), so the
 * trader cannot enter a value the customer's currency cannot show.
 */
export function OfferForm({ request, state, onChange, errors }: OfferFormProps) {
  const { t, locale } = useI18n();
  const theme = useTheme();
  const [showMore, setShowMore] = useState(!!(state.origin || state.warranty || state.delivery || state.note));
  // Reveal the folded fields when one of them fails validation.
  useEffect(() => {
    if (errors.warranty || errors.delivery) setShowMore(true);
  }, [errors.warranty, errors.delivery]);
  const currency = request.country.currency;
  const decimals = request.country.currencyDecimals;
  const set = (patch: Partial<OfferFormState>) => onChange({ ...state, ...patch });
  const setRow = (key: string, patch: { label?: string; price?: string }) =>
    set({ rows: state.rows.map((r) => (r.key === key ? { ...r, ...patch } : r)) });

  const agentChoices: Array<{ key: AgentChoice; label: string }> = [
    { key: 'yes', label: t('trader.offer.agentYes') },
    { key: 'no', label: t('trader.offer.agentNo') },
    { key: 'unset', label: t('trader.offer.agentUnset') },
  ];

  return (
    <Section title={request.myOffer?.status === 'ACTIVE' ? t('trader.offer.editOfferTitle') : t('trader.offer.yourOfferTitle')} icon="pricetag-outline">
      {state.lineMode ? <LinePricesForm request={request} state={state} onChange={onChange} errors={errors} /> : null}

      {state.lineMode ? null : (
      <>
      <View style={{ gap: 4 }}>
        <Text variant="label">{t('trader.offer.prices')}</Text>
        <Text variant="caption">{t('trader.offer.pricesHint')}</Text>
      </View>

      {state.rows.map((row, i) => (
        <View key={row.key} style={{ flexDirection: 'row', alignItems: 'flex-start', gap: theme.spacing.sm }}>
          <Input
            containerStyle={{ flex: 1 }}
            label={i === 0 ? t('trader.offer.optionLabel') : undefined}
            placeholder={t('trader.offer.optionLabelPlaceholder')}
            accessibilityLabel={t('trader.offer.labelA11y', { index: i + 1 })}
            value={row.label}
            maxLength={80}
            onChangeText={(v: string) => setRow(row.key, { label: v })}
          />
          <Input
            containerStyle={{ width: 130 }}
            label={i === 0 ? t('trader.offer.price', { currency: currencyLabel(currency, locale) }) : undefined}
            accessibilityLabel={t('trader.offer.priceA11y', { index: i + 1 })}
            value={row.price}
            ltr
            keyboardType={decimals > 0 ? 'decimal-pad' : 'number-pad'}
            inputMode={decimals > 0 ? 'decimal' : 'numeric'}
            placeholder={decimals > 0 ? `0.${'0'.repeat(decimals)}` : '0'}
            error={errors.rowErrors?.[row.key]}
            onChangeText={(v: string) => setRow(row.key, { price: sanitizeDecimalInput(v, decimals) })}
          />
          {state.rows.length > 1 ? (
            <Pressable
              onPress={() => set({ rows: state.rows.filter((r) => r.key !== row.key) })}
              accessibilityRole="button"
              accessibilityLabel={t('trader.offer.removeOption', { index: i + 1 })}
              hitSlop={6}
              style={{ width: 44, height: 48, marginTop: i === 0 ? 26 : 0, alignItems: 'center', justifyContent: 'center' }}
            >
              <Icon name="close-circle-outline" size={24} color={theme.colors.danger} />
            </Pressable>
          ) : null}
        </View>
      ))}
      {errors.prices ? (
        <Text variant="caption" tone="danger" accessibilityLiveRegion="polite">
          {errors.prices}
        </Text>
      ) : null}
      {state.rows.length < MAX_OFFER_OPTIONS ? (
        <Button label={t('trader.offer.addOption')} icon="add" variant="outline" size="sm" onPress={() => set({ rows: [...state.rows, newRow()] })} style={{ alignSelf: 'flex-start' }} />
      ) : (
        <Text variant="caption">{t('trader.offer.maxOptions', { max: MAX_OFFER_OPTIONS })}</Text>
      )}
      </>
      )}

      <View style={{ gap: 6 }}>
        <Text variant="label">{t('trader.offer.isAgent')}</Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: theme.spacing.sm }} accessibilityRole="radiogroup">
          {agentChoices.map((c) => (
            <Chip key={c.key} label={c.label} selected={state.agent === c.key} onPress={() => set({ agent: c.key })} />
          ))}
        </View>
      </View>

      <View style={{ gap: 6 }}>
        <Text variant="label">{t('trader.offer.validity')}</Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: theme.spacing.sm }} accessibilityRole="radiogroup">
          {VALIDITY_OPTIONS.map((v) => (
            <Chip key={v.hours} label={t(`trader.offer.${v.key}`)} selected={state.validHours === v.hours} onPress={() => set({ validHours: v.hours })} />
          ))}
        </View>
      </View>

      {/* Optional details folded away: most offers are just a price. */}
      <Pressable
        onPress={() => setShowMore((s) => !s)}
        accessibilityRole="button"
        accessibilityState={{ expanded: showMore }}
        accessibilityLabel={`${t('trader.offer.origin')}${listSeparator()}${t('trader.offer.warranty')}${listSeparator()}${t('trader.offer.delivery')}${listSeparator()}${t('trader.offer.note')}`}
        style={{ flexDirection: 'row', alignItems: 'center', gap: theme.spacing.sm, minHeight: 48 }}
      >
        <Icon name={showMore ? 'chevron-up' : 'chevron-down'} size={18} color={theme.colors.electric} />
        <Text variant="label" tone="electric" style={{ flex: 1 }}>
          {`${t('trader.offer.origin')} · ${t('trader.offer.warranty')} · ${t('trader.offer.delivery')} · ${t('trader.offer.note')}`}
        </Text>
      </Pressable>

      {showMore ? (
        <View style={{ gap: theme.spacing.md }}>
          <Input
            label={t('trader.offer.origin')}
            placeholder={t('trader.offer.originPlaceholder')}
            value={state.origin}
            maxLength={100}
            onChangeText={(v: string) => set({ origin: v })}
          />
          <View style={{ flexDirection: 'row', gap: theme.spacing.sm }}>
            <Input
              containerStyle={{ flex: 1 }}
              label={t('trader.offer.warranty')}
              value={state.warranty}
              ltr
              keyboardType="number-pad"
              maxLength={String(MAX_WARRANTY_MONTHS).length}
              error={errors.warranty}
              onChangeText={(v: string) => set({ warranty: sanitizeWholeInput(v) })}
            />
            <Input
              containerStyle={{ flex: 1 }}
              label={t('trader.offer.delivery')}
              hint={t('trader.offer.deliveryHint')}
              value={state.delivery}
              ltr
              keyboardType="number-pad"
              maxLength={String(MAX_DELIVERY_DAYS).length}
              error={errors.delivery}
              onChangeText={(v: string) => set({ delivery: sanitizeWholeInput(v) })}
            />
          </View>
          <Input
            label={t('trader.offer.note')}
            value={state.note}
            multiline
            maxLength={2000}
            // Gentle: the server hides phones/links from the customer until "contact".
            hint={looksLikeContact(state.note) ? t('trader.offer.noteHint') : undefined}
            onChangeText={(v: string) => set({ note: v })}
          />
        </View>
      ) : null}

      <OfferFile value={state.attachments} onChange={(attachments) => set({ attachments })} />
    </Section>
  );
}
