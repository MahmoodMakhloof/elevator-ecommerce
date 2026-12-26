/**
 * The parts for a fault as one row to swipe: products of each part first, then the rest of its shelf; a part the store
 * does not list is a request to the traders. The twin of the site's components/guides/parts/PartsRow.tsx.
 */
import type { ReactNode } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { Image } from 'expo-image';
import type { FoundPart } from '../api/parts';
import { STORE_CURRENCY } from '../api/store';
import { assetUrl, shelfPicture } from '../config';
import { useI18n } from '../i18n/I18nProvider';
import { Icon } from '../ui/Icon';
import { Price } from '../ui/Price';
import { SkeletonBox } from '../ui/Skeleton';
import { Text } from '../ui/Text';
import { useTheme } from '../ui/theme';

/** One part to show. `found` undefined or null: the store has none, so it is asked for by name. */
export interface PartEntry {
  key: string;
  name: string;
  found?: FoundPart | null;
  onAsk: () => void;
}

export interface PartsRowProps {
  entries: PartEntry[];
  loading?: boolean;
  onItem: (id: string) => void;
  onShelf: (idOrSlug: string) => void;
  /** How far the row may run past its box on both sides, so cards slide off the edge and not off a margin. */
  bleed?: number;
}

const WIDTH = 136;
const PICTURE = 96;
const HEIGHT = PICTURE + 92;

function PartCard({ label, picture, icon, name, foot, narrow, onPress }: { label: string; picture?: string | null; icon?: 'send' | 'cube-outline'; name: string; foot: ReactNode; narrow?: boolean; onPress: () => void }) {
  const theme = useTheme();
  const c = theme.colors;
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={({ pressed }) => [styles.card, narrow ? styles.narrow : null, { borderRadius: theme.radius.md, borderColor: pressed ? c.action : c.border, backgroundColor: c.card }]}
    >
      {picture ? (
        <Image source={{ uri: picture }} style={[styles.picture, { backgroundColor: c.photo }]} contentFit="contain" cachePolicy="memory-disk" recyclingKey={picture} transition={150} />
      ) : (
        <View style={[styles.picture, styles.sign, { backgroundColor: c.actionSoft }]}>
          <Icon name={icon ?? 'cube-outline'} size={30} color={c.actionText} flipRTL={icon === 'send'} />
        </View>
      )}
      <View style={styles.words}>
        <Text variant="label" numberOfLines={2} style={styles.name}>
          {name}
        </Text>
        {foot}
      </View>
    </Pressable>
  );
}

export function PartsRow({ entries, loading, onItem, onShelf, bleed = 0 }: PartsRowProps) {
  const { t, locale } = useI18n();
  const c = useTheme().colors;
  const nameOf = (x: { name: string; nameAr?: string | null }) => (locale === 'ar' ? x.nameAr || x.name : x.name);
  const say = (label: string) => (
    <Text variant="label" tone="link" numberOfLines={1} style={styles.bold}>
      {label}
    </Text>
  );
  // One part shows four products; two or three share the row.
  const each = entries.filter((e) => e.found?.items.length).length > 1 ? 2 : 4;
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -bleed }} contentContainerStyle={[styles.row, { paddingHorizontal: bleed }]}>
      {loading
        ? [0, 1, 2].map((i) => <SkeletonBox key={i} width={WIDTH} height={HEIGHT} />)
        : entries.map((e) => {
            const items = e.found?.items.slice(0, each) ?? [];
            if (!e.found || !items.length)
              return <PartCard key={e.key} label={`${e.name}. ${t('common.guides.buy.ask')}`} icon="send" name={e.name} foot={say(t('common.guides.buy.ask'))} onPress={e.onAsk} />;
            const { shelf, total } = e.found;
            const all = t('common.guides.buy.all', { name: nameOf(shelf) });
            return [
              ...items.map((it) => (
                <PartCard
                  key={it.id}
                  label={nameOf(it)}
                  picture={assetUrl(it.images?.[0]) ?? shelfPicture(shelf.image)}
                  name={nameOf(it)}
                  foot={it.finalPrice > 0 ? <Price amount={it.finalPrice} currency={STORE_CURRENCY} variant="bodyStrong" numberOfLines={1} style={styles.bold} /> : say(t('common.guides.buy.quote'))}
                  onPress={() => onItem(it.id)}
                />
              )),
              total > items.length ? (
                <PartCard
                  key={`${e.key}-all`}
                  narrow
                  label={all}
                  picture={shelfPicture(shelf.image)}
                  name={all}
                  foot={
                    <View style={styles.more}>
                      <Text variant="label" tone="link" tabular style={styles.bold}>
                        {String(total)}
                      </Text>
                      <Icon name="chevron-forward" size={16} color={c.actionText} flipRTL />
                    </View>
                  }
                  onPress={() => onShelf(shelf.id)}
                />
              ) : null,
            ];
          })}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  row: { gap: 8 },
  card: { width: WIDTH, borderWidth: 1, overflow: 'hidden' },
  narrow: { width: 112 },
  picture: { width: '100%', height: PICTURE },
  sign: { alignItems: 'center', justifyContent: 'center' },
  words: { flex: 1, minHeight: HEIGHT - PICTURE - 2, justifyContent: 'space-between', gap: 4, paddingHorizontal: 10, paddingVertical: 8 },
  name: { fontSize: 14, lineHeight: 21, fontWeight: '500' },
  bold: { fontWeight: '700' },
  more: { flexDirection: 'row', alignItems: 'center', gap: 2 },
});
