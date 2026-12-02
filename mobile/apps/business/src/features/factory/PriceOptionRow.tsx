/**
 * OWNER: agent "business-factory-shared".
 * One catalog option in the price book: offered switch, price (LTR, numeric
 * keypad) and extra lead days. Price fields are hidden while "I offer it" is
 * off — an option the factory does not build needs no price.
 */

import { Image, StyleSheet, Switch, View } from 'react-native';
import { assetUrl, Input, Text, useI18n, useTheme, type cabinApi } from '@montra/core';
import { pickName } from './format';
import type { DraftErrors, OptionDraft } from './priceBook';

export interface PriceOptionRowProps {
  option: cabinApi.PriceBookOption;
  draft: OptionDraft;
  errors: DraftErrors;
  unit: string;
  onChange: (next: OptionDraft) => void;
}

export function PriceOptionRow({ option, draft, errors, unit, onChange }: PriceOptionRowProps) {
  const { t, locale } = useI18n();
  const theme = useTheme();
  const name = pickName(option.name, option.nameAr, locale);
  const image = assetUrl(option.image);

  return (
    <View style={styles.wrap}>
      <View style={styles.head}>
        {image ? <Image source={{ uri: image }} style={[styles.swatch, { borderRadius: theme.radius.md }]} accessibilityIgnoresInvertColors /> : null}
        <View style={styles.flex}>
          <Text variant="bodyStrong">{name}</Text>
          <Text variant="small" tone={draft.isOffered ? (errors.price ? 'danger' : 'muted') : 'muted'}>
            {draft.isOffered ? (errors.price ? t('factory.book.needsPrice') : t('factory.book.offered')) : t('factory.book.notOffered')}
          </Text>
        </View>
        <Switch
          value={draft.isOffered}
          onValueChange={(v: boolean) => onChange({ ...draft, isOffered: v })}
          accessibilityRole="switch"
          accessibilityLabel={t('factory.book.offeredA11y', { name })}
          accessibilityState={{ checked: draft.isOffered }}
          trackColor={{ true: theme.colors.success, false: theme.colors.borderStrong }}
        />
      </View>
      {draft.isOffered ? (
        <View style={styles.fields}>
          <Input
            containerStyle={styles.price}
            label={t('factory.book.price', { unit })}
            accessibilityLabel={t('factory.book.priceFor', { name })}
            value={draft.price}
            onChangeText={(v) => onChange({ ...draft, price: v })}
            keyboardType="decimal-pad"
            ltr
            error={errors.price}
          />
          <Input
            containerStyle={styles.days}
            label={t('factory.book.extraDays')}
            accessibilityLabel={t('factory.book.extraDaysFor', { name })}
            value={draft.extraDays}
            onChangeText={(v) => onChange({ ...draft, extraDays: v })}
            keyboardType="number-pad"
            placeholder="0"
            ltr
            error={errors.extraDays}
          />
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 8, paddingVertical: 10 },
  head: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  swatch: { width: 44, height: 44 },
  flex: { flex: 1, gap: 2 },
  fields: { flexDirection: 'row', gap: 8 },
  price: { flex: 2 },
  days: { flex: 1 },
});
