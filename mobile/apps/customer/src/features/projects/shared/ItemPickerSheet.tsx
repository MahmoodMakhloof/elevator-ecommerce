import { useEffect, useRef, useState } from 'react';
import { FlatList, Image, Pressable, StyleSheet, View } from 'react-native';
import {
  EmptyState,
  ErrorState,
  Input,
  Loading,
  Modal,
  Price,
  Text,
  assetUrl,
  localizedName,
  projectsApi,
  useI18n,
  useTheme,
} from '@montra/core';

/**
 * Catalog search in a bottom sheet (GET /client/items?search=). Used to add a
 * BOM line and to build a quote request. Debounced so each keystroke on a slow
 * network does not fire a request; results are one page of 20 (refine the
 * search rather than scroll thousands of parts).
 */
export function ItemPickerSheet({
  visible,
  onClose,
  onPick,
  title,
  excludeIds = [],
}: {
  visible: boolean;
  onClose: () => void;
  onPick: (item: projectsApi.CatalogItem) => void;
  title: string;
  excludeIds?: string[];
}) {
  const { t, locale } = useI18n();
  const theme = useTheme();
  const c = theme.colors;
  const [query, setQuery] = useState('');
  const [items, setItems] = useState<projectsApi.CatalogItem[] | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [nonce, setNonce] = useState(0);
  const controller = useRef<AbortController | null>(null);

  useEffect(() => {
    if (!visible) return;
    const timer = setTimeout(async () => {
      controller.current?.abort();
      const ac = new AbortController();
      controller.current = ac;
      setError(null);
      setItems(null);
      try {
        const page = await projectsApi.searchCatalogItems({ search: query.trim() || undefined, limit: 20 }, ac.signal);
        if (!ac.signal.aborted) setItems(page.items ?? []);
      } catch (err) {
        if (!ac.signal.aborted) setError(err);
      }
    }, 350);
    return () => clearTimeout(timer);
  }, [query, visible, nonce]);

  useEffect(() => () => controller.current?.abort(), []);

  const shown = (items ?? []).filter((i) => !excludeIds.includes(i.id));

  return (
    <Modal visible={visible} onClose={onClose} title={title} scroll={false}>
      <View style={{ gap: theme.spacing.md, minHeight: 360 }}>
        <Input
          placeholder={t('projects.picker.searchPlaceholder')}
          value={query}
          onChangeText={setQuery}
          autoFocus
          returnKeyType="search"
          accessibilityLabel={t('projects.picker.searchPlaceholder')}
        />
        {error ? (
          <ErrorState error={error} onRetry={() => setNonce((n) => n + 1)} />
        ) : items === null ? (
          <Loading inline />
        ) : shown.length === 0 ? (
          <EmptyState icon="search-outline" title={t('projects.picker.empty')} />
        ) : (
          <FlatList
            data={shown}
            keyExtractor={(i: projectsApi.CatalogItem) => i.id}
            keyboardShouldPersistTaps="handled"
            style={{ maxHeight: 420 }}
            renderItem={({ item }: { item: projectsApi.CatalogItem }) => {
              const name = localizedName(item, locale);
              const img = assetUrl(item.images?.[0]);
              const priced = Number(item.finalPrice) > 0;
              return (
                <Pressable
                  onPress={() => onPick(item)}
                  accessibilityRole="button"
                  accessibilityLabel={t('projects.picker.pick', { name })}
                  style={({ pressed }) => [styles.row, { gap: theme.spacing.md, backgroundColor: pressed ? c.muted : 'transparent' }]}
                >
                  <View style={[styles.thumb, { backgroundColor: img ? c.photo : c.muted, borderRadius: theme.radius.md }]}>
                    {img ? <Image source={{ uri: img }} style={styles.thumbImg} accessibilityIgnoresInvertColors /> : null}
                  </View>
                  <View style={{ flex: 1, gap: 2 }}>
                    <Text variant="bodyStrong" numberOfLines={2}>
                      {name}
                    </Text>
                    <Text variant="caption" numberOfLines={1}>
                      {localizedName(item.category, locale)}
                    </Text>
                  </View>
                  {priced ? (
                    <Price amount={item.finalPrice} currency={projectsApi.DEFAULT_CURRENCY} variant="label" />
                  ) : (
                    <Text variant="small">{t('projects.picker.priceOnRequest')}</Text>
                  )}
                </Pressable>
              );
            }}
          />
        )}
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', minHeight: 64, paddingVertical: 6 },
  thumb: { width: 48, height: 48, overflow: 'hidden' },
  thumbImg: { width: 48, height: 48 },
});
