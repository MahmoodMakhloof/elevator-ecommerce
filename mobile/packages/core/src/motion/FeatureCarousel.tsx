/**
 * A swipeable row of feature scenes: one card per feature (scene + tag +
 * title), a tap opens the real screen. Only the slide in view plays; the
 * others are parked (no hidden work). Dots show the position.
 * Used by the customer Home («جرّب مونترا») and the business app
 * («ما يمكنك فعله»).
 */

import { useCallback, useRef, useState, type ReactNode } from 'react';
import { FlatList, Pressable, StyleSheet, View, useWindowDimensions } from 'react-native';
import { useI18n } from '../i18n/I18nProvider';
import { Icon } from '../ui/Icon';
import { Text } from '../ui/Text';
import { elevation, useTheme } from '../ui/theme';

export interface FeatureSlide {
  key: string;
  tag: string;
  title: string;
  /** The scene; `active` is true only while the slide is in view. */
  render: (active: boolean) => ReactNode;
  onPress: () => void;
}

export function FeatureCarousel({ title, slides, inset = 20 }: { title?: string; slides: FeatureSlide[]; inset?: number }) {
  const { t } = useI18n();
  const theme = useTheme();
  const c = theme.colors;
  const { width } = useWindowDimensions();
  const itemW = Math.min(420, width - inset * 2);
  const [index, setIndex] = useState(0);
  const onViewable = useRef(({ viewableItems }: { viewableItems: Array<{ index: number | null; isViewable: boolean }> }) => {
    const first = viewableItems.find((v) => v.isViewable);
    if (first?.index != null) setIndex(first.index);
  }).current;
  const viewability = useRef({ itemVisiblePercentThreshold: 60 }).current;
  const renderItem = useCallback(
    ({ item, index: i }: { item: FeatureSlide; index: number }) => (
      <Pressable
        onPress={item.onPress}
        accessibilityRole="button"
        accessibilityLabel={`${item.tag}. ${item.title}`}
        accessibilityHint={t('common.motion.slides.page', { n: String(i + 1), total: String(slides.length) })}
        style={({ pressed }) => [styles.card, { width: itemW, backgroundColor: c.card, borderRadius: theme.radius.lg, opacity: pressed ? 0.92 : 1 }, elevation(1)]}
      >
        {item.render(i === index)}
        <View style={styles.text}>
          <View style={styles.flex}>
            <Text variant="caption" style={{ color: c.actionText }}>{item.tag}</Text>
            <Text variant="bodyStrong" numberOfLines={2}>{item.title}</Text>
          </View>
          <Icon name="chevron-forward" size={20} color={c.iconFaint} flipRTL />
        </View>
      </Pressable>
    ),
    [c, index, itemW, slides.length, t, theme.radius.lg],
  );
  return (
    <View style={styles.gap}>
      {title ? (
        <Text variant="subheading" accessibilityRole="header">
          {title}
        </Text>
      ) : null}
      <FlatList
        data={slides}
        keyExtractor={(s) => s.key}
        renderItem={renderItem}
        extraData={index}
        horizontal
        showsHorizontalScrollIndicator={false}
        snapToInterval={itemW + 12}
        decelerationRate="fast"
        ItemSeparatorComponent={Separator}
        onViewableItemsChanged={onViewable}
        viewabilityConfig={viewability}
        style={{ marginHorizontal: -inset }}
        contentContainerStyle={{ paddingHorizontal: inset, paddingVertical: 4 }}
      />
      <View style={styles.dots} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
        {slides.map((s, i) => (
          <View key={s.key} style={[styles.dot, { backgroundColor: i === index ? c.action : c.borderStrong, width: i === index ? 18 : 6 }]} />
        ))}
      </View>
    </View>
  );
}

function Separator() {
  return <View style={styles.sep} />;
}

const styles = StyleSheet.create({
  gap: { gap: 12 },
  flex: { flex: 1, gap: 2 },
  card: { padding: 8, gap: 8 },
  text: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 8, paddingBottom: 8, minHeight: 56 },
  dots: { flexDirection: 'row', justifyContent: 'center', gap: 6 },
  dot: { height: 6, borderRadius: 3 },
  sep: { width: 12 },
});
