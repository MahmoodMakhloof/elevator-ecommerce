/**
 * OWNER: agent "business-factory-shared" — Prices of one catalog group (price book editor).
 * Params: `id` = option group id from GET /cabin/manufacturer/price-book.
 *
 * Edits stay local until "save", which PUTs only the changed options (the
 * portal also saves a group at a time). Leaving with unsaved edits asks first,
 * because retyping a dozen prices on a phone is the real cost here.
 */

import { useEffect, useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { router, Stack, useLocalSearchParams, useNavigation } from 'expo-router';
import {
  apiErrorMessage,
  Button,
  Card,
  cabinApi,
  currencyLabel,
  Divider,
  EmptyState,
  ErrorState,
  Loading,
  Screen,
  Text,
  toast,
  useApi,
  useI18n,
  useTheme,
} from '@montra/core';
import { pickName } from '../../../src/features/factory/format';
import { PriceOptionRow } from '../../../src/features/factory/PriceOptionRow';
import { isDirty, toDraft, toInput, validateDraft, type OptionDraft } from '../../../src/features/factory/priceBook';
import { confirmAction } from '../../../src/features/shared/confirm';

export default function FactoryCatalogGroupScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const groupId = String(id ?? '');
  const { t, locale } = useI18n();
  const theme = useTheme();
  const navigation = useNavigation();
  const [drafts, setDrafts] = useState<Record<string, OptionDraft>>({});
  const [saving, setSaving] = useState(false);
  const [showErrors, setShowErrors] = useState(false);

  const { data, error, loading, refreshing, refresh, reload } = useApi(async (signal) => {
    const [book, pricing] = await Promise.all([cabinApi.getPriceBook(signal), cabinApi.getPricing(signal)]);
    return { group: book.groups.find((g) => g.groupId === groupId) ?? null, currency: pricing?.currency ?? 'EGP' };
  }, [groupId]);
  const group = data?.group ?? null;

  // Fresh server data resets the drafts (after load, refresh or save).
  useEffect(() => {
    if (!group) return;
    setDrafts(Object.fromEntries(group.options.map((o) => [o.optionId, toDraft(o)])));
    setShowErrors(false);
  }, [group]);

  const dirty = useMemo(() => (group ? group.options.filter((o) => drafts[o.optionId] && isDirty(drafts[o.optionId], o)) : []), [group, drafts]);
  const errors = useMemo(
    () => Object.fromEntries(Object.values(drafts).map((d) => [d.optionId, validateDraft(d, t)])),
    [drafts, t],
  );

  // Guard leaving with unsaved edits (back button, swipe, header back).
  useEffect(() => {
    if (!dirty.length) return;
    const unsubscribe = navigation.addListener('beforeRemove', (e: { preventDefault: () => void; data: { action: unknown } }) => {
      e.preventDefault();
      void confirmAction({
        title: t('factory.book.discardTitle'),
        message: t('factory.book.discardBody'),
        confirmLabel: t('factory.book.discard'),
        destructive: true,
      }).then((ok) => {
        if (ok) navigation.dispatch(e.data.action);
      });
    });
    return unsubscribe;
  }, [dirty.length, navigation, t]);

  const save = async () => {
    if (!group || !dirty.length) return;
    const invalid = dirty.some((o) => {
      const e = errors[o.optionId];
      return e && (e.price || e.extraDays);
    });
    if (invalid) {
      setShowErrors(true);
      toast.error(t('factory.book.fixErrors'));
      return;
    }
    setSaving(true);
    try {
      await cabinApi.savePrices(dirty.map((o) => toInput(drafts[o.optionId], o)));
      toast.success(t('factory.book.saved'));
      await refresh();
    } catch (err) {
      toast.error(apiErrorMessage(err, t('factory.book.saveFailed')));
    } finally {
      setSaving(false);
    }
  };

  if (loading) return <Loading />;
  if (error && !data) {
    return (
      <Screen>
        <Stack.Screen options={{ title: t('factory.screens.catalogItem') }} />
        <ErrorState error={error} onRetry={reload} />
      </Screen>
    );
  }
  if (!group) {
    return (
      <Screen>
        <Stack.Screen options={{ title: t('factory.screens.catalogItem') }} />
        <EmptyState icon="albums-outline" title={t('factory.book.groupMissing')} action={{ label: t('common.back'), onPress: () => router.back() }} />
      </Screen>
    );
  }

  const name = pickName(group.name, group.nameAr, locale);
  const unit = `${currencyLabel(data?.currency ?? 'EGP', locale)} ${t(`factory.book.units.${group.pricingBasis}`)}`;

  return (
    <Screen
      scroll
      refreshing={refreshing}
      onRefresh={refresh}
      footer={
        dirty.length ? (
          <View style={[styles.footer, { padding: theme.spacing.lg }]}>
            <Text variant="caption" style={styles.flex} accessibilityLiveRegion="polite">
              {t('factory.book.unsaved', { count: dirty.length })}
            </Text>
            <Button label={t('factory.book.save')} variant="electric" loading={saving} onPress={save} />
          </View>
        ) : undefined
      }
    >
      <Stack.Screen options={{ title: name }} />
      <Text variant="caption">{t(`factory.book.unitHints.${group.pricingBasis}`)}</Text>
      {group.isRequired ? (
        <Text variant="caption" tone="warning">
          {t('factory.catalog.required')}
        </Text>
      ) : null}
      <Card style={styles.card}>
        {group.options.map((o, i) => {
          const draft = drafts[o.optionId];
          if (!draft) return null;
          // Errors appear after a save attempt, or as soon as an offered row is edited.
          const changed = isDirty(draft, o);
          return (
            <View key={o.optionId}>
              {i > 0 ? <Divider /> : null}
              <PriceOptionRow
                option={o}
                draft={draft}
                unit={unit}
                errors={showErrors || changed ? errors[o.optionId] ?? {} : {}}
                onChange={(next) => setDrafts((prev) => ({ ...prev, [o.optionId]: next }))}
              />
            </View>
          );
        })}
      </Card>
    </Screen>
  );
}

const styles = StyleSheet.create({
  card: { paddingVertical: 4 },
  footer: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  flex: { flex: 1 },
});
