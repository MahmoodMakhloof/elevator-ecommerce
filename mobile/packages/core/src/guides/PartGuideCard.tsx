/**
 * On a product, or on its shelf: the lesson of the part, so it is bought because it is the one at fault. Nothing for a part
 * no guide teaches. The twin of the site's components/guides/PartGuideCard.tsx.
 */
import { Pressable, StyleSheet, View } from 'react-native';
import { Image } from 'expo-image';
import { useI18n } from '../i18n/I18nProvider';
import { Icon } from '../ui/Icon';
import { Text } from '../ui/Text';
import { elevation, useTheme } from '../ui/theme';
import { guideBySlug } from './content';
import { guideForItem } from './content/store';
import { partCard } from './guideNames';

export function PartGuideCard({ name = '', shelf, onOpen }: { name?: string; shelf?: string | null; onOpen: (slug: string) => void }) {
  const theme = useTheme();
  const c = theme.colors;
  const { t } = useI18n();
  const slug = guideForItem(name, shelf);
  const part = slug ? partCard(slug) : null;
  const title = slug ? guideBySlug(slug)?.titleAr : undefined;
  if (!slug || !part || !title) return null;
  return (
    <View style={[{ backgroundColor: c.card, borderRadius: theme.radius.lg }, elevation(1)]}>
      <Pressable
        onPress={() => onOpen(slug)}
        accessibilityRole="button"
        accessibilityLabel={`${t('common.guides.partCard')}: ${title}`}
        style={({ pressed }) => [styles.row, { opacity: pressed ? 0.8 : 1 }]}
      >
        <Image source={{ uri: part.thumb }} style={[styles.thumb, { backgroundColor: c.photo, borderRadius: theme.radius.md }]} contentFit="contain" cachePolicy="disk" />
        <View style={styles.words}>
          <Text variant="small" tone="muted">
            {t('common.guides.partCard')}
          </Text>
          <Text variant="bodyStrong" style={styles.title} numberOfLines={2}>
            {title}
          </Text>
        </View>
        <Icon name="chevron-forward" size={18} color={c.iconFaint} flipRTL />
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12 },
  thumb: { width: 88, height: 66 },
  words: { flex: 1, minWidth: 0, gap: 2 },
  title: { fontWeight: '700' },
});
