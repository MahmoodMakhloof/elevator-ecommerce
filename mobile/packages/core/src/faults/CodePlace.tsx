/**
 * Where to go for a code: the part it speaks of, marked on a close-up of the lift, and the way to its 3D lesson. The twin
 * of the site's components/fault-codes/CodePlace.tsx.
 */
import { Pressable, StyleSheet, View } from 'react-native';
import { Image } from 'expo-image';
import { ELEVATOR_MODEL } from '../guides/content/lessons/elevator';
import { spotOn } from '../guides/content/places';
import { GUIDE_VIEWS } from '../guides/content/views';
import { partCard } from '../guides/guideNames';
import { partPicture } from '../guides/stage/pictures';
import { useI18n } from '../i18n/I18nProvider';
import { listSeparator } from '../i18n/list';
import { Icon } from '../ui/Icon';
import { Text } from '../ui/Text';
import { elevation, useTheme } from '../ui/theme';

const WIDE = 148;
const TALL = WIDE * 0.75;
const RING = 28;

export function CodePlace({ slug, onOpen }: { slug: string; onOpen: () => void }) {
  const theme = useTheme();
  const c = theme.colors;
  const { t } = useI18n();
  const at = spotOn(slug);
  const part = partCard(slug);
  const spot = at && GUIDE_VIEWS[ELEVATOR_MODEL.key]?.viewSpots?.[at.place.key]?.[at.node];
  if (!at || !part || !spot) return null;
  return (
    <View style={[{ backgroundColor: c.card, borderRadius: theme.radius.lg }, elevation(1)]}>
      <Pressable
        onPress={onOpen}
        accessibilityRole="button"
        accessibilityLabel={[t('common.faults.place'), part.nameAr, at.place.nameAr, t('common.faults.openPlace')].join(listSeparator())}
        style={({ pressed }) => [styles.row, { borderRadius: theme.radius.lg, opacity: pressed ? 0.8 : 1 }]}
      >
        <View style={[styles.picture, { backgroundColor: c.photo }]}>
          <Image source={{ uri: partPicture(ELEVATOR_MODEL.key, `-${at.place.key}-m`) }} style={StyleSheet.absoluteFill} contentFit="contain" cachePolicy="disk" />
          <View style={[styles.ring, { start: spot[0] * WIDE - RING / 2, top: spot[1] * TALL - RING / 2, borderColor: c.action }]} />
        </View>
        <View style={styles.words}>
          <Text variant="small" tone="muted">
            {t('common.faults.place')}
          </Text>
          <Text variant="subheading">{part.nameAr}</Text>
          <Text variant="caption" tone="muted">
            {at.place.nameAr}
          </Text>
          <View style={styles.open}>
            <Icon name="cube-outline" size={16} color={c.actionText} />
            <Text variant="label" tone="link">
              {t('common.faults.openPlace')}
            </Text>
          </View>
        </View>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', overflow: 'hidden' },
  // The spot is measured from the picture's left, whatever the language.
  picture: { width: WIDE, height: TALL, direction: 'ltr' },
  ring: { position: 'absolute', width: RING, height: RING, borderRadius: RING / 2, borderWidth: 3 },
  words: { flex: 1, minWidth: 0, gap: 2, paddingHorizontal: 16, paddingVertical: 10 },
  open: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 4 },
});
