/**
 * The newest request that waits for a price, as the first card of the trader's inbox: photo,
 * «جديد» until it is opened, how long ago, what and where, who is asking, and the two answers
 * in place: «سعّر الآن» (the screen's one primary button, opens the offer form) and
 * «غير متوفر» (asks why, then hides the request).
 */

import { Pressable, StyleSheet, View } from 'react-native';
import { Badge, Button, Text, elevation, inReadingOrder, joinList, useI18n, useTheme, type IconName } from '@montra/core';
import { InboxThumb } from './InboxCardRow';

export interface InboxRequestCardProps {
  title: string;
  /** «منذ 4 دقائق». */
  when: string | null;
  /** «قطعة واحدة · القاهرة · فني PRO». */
  detail: string | null;
  fresh: boolean;
  image: string | null;
  icon: IconName;
  onOpen: () => void;
  onDecline: () => void;
}

export function InboxRequestCard({ title, when, detail, fresh, image, icon, onOpen, onDecline }: InboxRequestCardProps) {
  const { t, locale } = useI18n();
  const theme = useTheme();
  const c = theme.colors;
  return (
    <View style={[styles.card, { backgroundColor: c.card, borderRadius: theme.radius.lg }, elevation(2)]}>
      <Pressable
        onPress={onOpen}
        accessibilityRole="button"
        accessibilityLabel={joinList([fresh ? t('business.inbox.new') : null, title, detail, when], locale)}
        style={({ pressed }) => [styles.top, pressed && styles.pressed]}
      >
        <InboxThumb image={image} icon={icon} size={72} />
        <View style={styles.body}>
          <View style={styles.when}>
            {fresh ? <Badge label={t('business.inbox.new')} tone="signal" /> : null}
            <Text variant="small" tabular style={styles.detail}>
              {when}
            </Text>
          </View>
          <Text variant="subheading" numberOfLines={2} style={styles.title}>
            {inReadingOrder(title, locale)}
          </Text>
          {detail ? (
            <Text variant="small" tabular numberOfLines={2} style={styles.detail}>
              {inReadingOrder(detail, locale)}
            </Text>
          ) : null}
        </View>
      </Pressable>
      <View style={styles.actions}>
        <Button label={t('business.inbox.tags.price')} onPress={onOpen} style={styles.main} testID="inbox-price-now" />
        <Button label={t('trader.offer.decline')} variant="outline" onPress={onDecline} testID="inbox-decline" />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { padding: 16, gap: 14 },
  top: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  pressed: { opacity: 0.7 },
  body: { flex: 1, minWidth: 0, gap: 2 },
  when: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  title: { fontSize: 17 },
  detail: { fontSize: 13 },
  actions: { flexDirection: 'row', gap: 8 },
  main: { flex: 1 },
});
