/**
 * One guide in a list: category icon on actionSoft, the part or symptom
 * (before the colon of the title), what the guide answers in one line (the quick
 * layer's sentence) and who it is for. While searching, matching words in the title
 * are highlighted and a line says what matched («ظهر لأنه يحتوي: …»).
 * Rows sit inside one shadow-1 card, separated by dividers (no card in card).
 */

import { Pressable, StyleSheet, View } from 'react-native';
import { useI18n } from '../i18n/I18nProvider';
import { listSeparator } from '../i18n/list';
import { Divider } from '../ui/Divider';
import { Icon } from '../ui/Icon';
import { Text } from '../ui/Text';
import { useTheme } from '../ui/theme';
import type { MaintenanceGuide } from './content/types';
import { guideAudience, highlightParts, matchReason, splitGuideTitle } from './content/hub';
import { quickOf } from './content/quick';
import { CATEGORY_ICON } from './guideLinks';
import { useGuideNav } from './nav';

export function GuideRow({ guide, index, first, query }: { guide: MaintenanceGuide; index?: number; first?: boolean; query?: string }) {
  const theme = useTheme();
  const { t } = useI18n();
  const nav = useGuideNav();
  const c = theme.colors;
  const [name, angle] = splitGuideTitle(guide.titleAr);
  const quick = quickOf(guide.slug);
  const line = quick?.oneLineAr ?? angle;
  const reason = query ? matchReason(guide, query) : null;
  const audience = t(`common.guides.audience.${guideAudience(guide)}`);
  return (
    <>
      {first ? null : <Divider inset={68} />}
      <Pressable
        onPress={() => nav.openGuide(guide.slug)}
        accessibilityRole="button"
        accessibilityLabel={[name, line, audience].filter(Boolean).join(listSeparator())}
        style={({ pressed }) => [styles.row, { backgroundColor: pressed ? c.background : 'transparent' }]}
      >
        {index !== undefined ? (
          <View style={[styles.badge, { borderColor: c.border, borderWidth: 1, borderRadius: theme.radius.full }]}>
            <Text variant="label" tone="link" tabular>
              {String(index + 1)}
            </Text>
          </View>
        ) : (
          <View style={[styles.badge, { backgroundColor: c.actionSoft, borderRadius: theme.radius.md }]}>
            <Icon name={CATEGORY_ICON[guide.category]} size={20} color={c.actionText} />
          </View>
        )}
        <View style={styles.body}>
          <Text variant="bodyStrong" numberOfLines={2}>
            {query
              ? highlightParts(name, query).map((p, i) => (
                  <Text key={i} variant="bodyStrong" style={p.hit ? { backgroundColor: c.actionSoft, color: c.actionText } : undefined}>
                    {p.text}
                  </Text>
                ))
              : name}
          </Text>
          {line ? (
            <Text variant="caption" tone="muted" numberOfLines={2}>
              {line}
            </Text>
          ) : null}
          {reason ? (
            <Text variant="small" tone="link" numberOfLines={1}>
              {t('common.guides.hub.matchedBy', { term: reason })}
            </Text>
          ) : null}
          <Text variant="small" tone="muted">
            {audience}
          </Text>
        </View>
        <Icon name="chevron-forward" size={20} color={c.iconFaint} flipRTL />
      </Pressable>
    </>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 64, paddingHorizontal: 16, paddingVertical: 12 },
  badge: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center' },
  body: { flex: 1, gap: 2 },
});
