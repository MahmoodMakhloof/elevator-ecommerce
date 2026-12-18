/**
 * Text-light parts of the request form: title with one-tap suggestions,
 * quick option chips, and the optional specs (brand chips, HP, speed chips)
 * folded away so the form stays short on a small screen.
 */

import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { Chip, Icon, Input, Text, normalizeDigits, useI18n, useTheme, useMarketCopy } from '@montra/core';
import type { RequestDraft } from './draft';
import { looksLikeContact } from './contactHint';
import { technicianRequestHref } from '../services/technicianRequest';

type Update = (patch: Partial<RequestDraft>) => void;

const SUGGESTION_KEYS = ['machine', 'controller', 'inverter', 'door', 'ropes', 'buttons', 'limitSwitch', 'brake'] as const;
/** Brand names are proper nouns written in Latin letters across the region: not translated. */
const BRANDS = ['Montanari', 'Sicor', 'Fermator', 'Otis', 'Schindler', 'KONE', 'Mitsubishi', 'TK Elevator'];
const SPEEDS = ['0.5', '1', '1.5', '1.75', '2'];

export function TitleField({ value, onChange, error }: { value: string; onChange: (v: string) => void; error?: string | null }) {
  const { t } = useI18n();
  const { t: mt } = useMarketCopy();
  return (
    <View style={styles.gap}>
      <Input
        label={t('market.new.titleLabel')}
        placeholder={t('market.new.titlePlaceholder')}
        value={value}
        onChangeText={onChange}
        maxLength={200}
        error={error}
        // Phones typed here are hidden from traders anyway; say so gently.
        hint={looksLikeContact(value) ? mt('market.new.contactHint') : t('market.new.titleHint')}
        returnKeyType="done"
      />
      <View style={styles.chips}>
        {SUGGESTION_KEYS.map((k) => {
          const label = t(`market.new.suggestions.${k}`);
          return <Chip key={k} label={label} selected={value.trim() === label} onPress={() => onChange(value.trim() === label ? '' : label)} />;
        })}
      </View>
    </View>
  );
}

/**
 * Installation is not a part-request option any more (owner 2026-12-06): it is an
 * open-market technician request. A small text link sends the customer there.
 */
export function NeedInstallLink() {
  const { t } = useI18n();
  return (
    <Pressable
      onPress={() => router.push(technicianRequestHref({ service: 'installation' }))}
      accessibilityRole="link"
      accessibilityLabel={t('market.new.needInstall')}
      style={styles.installLink}
    >
      <Text variant="small" tone="link">
        {t('market.new.needInstall')}
      </Text>
    </Pressable>
  );
}

export function QuickOptions({ draft, update }: { draft: RequestDraft; update: Update }) {
  const { t } = useI18n();
  return (
    <View style={styles.gap}>
      <Text variant="label">{t('market.new.quickLabel')}</Text>
      <View style={styles.chips}>
        <Chip
          label={t('market.new.agentOnly')}
          icon="shield-checkmark-outline"
          selected={draft.agentOnly}
          onPress={() => update({ agentOnly: !draft.agentOnly })}
        />
        <Chip
          label={t('market.new.acceptUsed')}
          icon="repeat-outline"
          selected={!!draft.acceptUsed}
          onPress={() => update({ acceptUsed: !draft.acceptUsed })}
        />
      </View>
      {draft.acceptUsed ? <Text variant="caption">{t('market.new.acceptUsedHint')}</Text> : null}
    </View>
  );
}

export function SpecsFields({ draft, update }: { draft: RequestDraft; update: Update }) {
  const theme = useTheme();
  const { t } = useI18n();
  // Open by default when a restored draft already has specs.
  const [open, setOpen] = useState(!!(draft.brand || draft.horsepower || draft.speed));

  return (
    <View style={styles.gap}>
      <Pressable
        onPress={() => setOpen((o) => !o)}
        accessibilityRole="button"
        accessibilityLabel={t('market.new.moreSpecs')}
        accessibilityState={{ expanded: open }}
        style={styles.toggle}
      >
        <Text variant="label" tone="primary" style={styles.flex}>
          {t('market.new.moreSpecs')}
        </Text>
        <Icon name={open ? 'chevron-up' : 'chevron-down'} size={18} color={theme.colors.primary} />
      </Pressable>
      {open ? (
        <View style={styles.gap}>
          <Input
            label={t('market.new.brandLabel')}
            placeholder={t('market.new.brandPlaceholder')}
            value={draft.brand}
            maxLength={100}
            onChangeText={(brand) => update({ brand })}
            autoCapitalize="words"
          />
          <View style={styles.chips}>
            {BRANDS.map((b) => (
              <Chip key={b} label={b} selected={draft.brand === b} onPress={() => update({ brand: draft.brand === b ? '' : b })} />
            ))}
          </View>
          <Input
            label={t('market.new.horsepowerLabel')}
            value={draft.horsepower}
            ltr
            keyboardType="decimal-pad"
            maxLength={6}
            onChangeText={(v) => update({ horsepower: normalizeDigits(v).replace(/[^0-9.]/g, '') })}
          />
          <Input
            label={t('market.new.speedLabel')}
            value={draft.speed}
            ltr
            keyboardType="decimal-pad"
            maxLength={40}
            onChangeText={(v) => update({ speed: normalizeDigits(v) })}
          />
          <View style={styles.chips}>
            {SPEEDS.map((s) => (
              <Chip key={s} label={s} selected={draft.speed === s} onPress={() => update({ speed: draft.speed === s ? '' : s })} />
            ))}
          </View>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  gap: { gap: 10 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  installLink: { minHeight: 44, justifyContent: 'center', alignSelf: 'flex-start' },
  toggle: { flexDirection: 'row', alignItems: 'center', minHeight: 48, gap: 8 },
  flex: { flex: 1 },
});
