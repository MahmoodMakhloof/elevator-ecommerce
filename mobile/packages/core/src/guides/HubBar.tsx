/**
 * The guide's one bar: back, the ways in, and a search that takes their place while it is used. A title, a field and a
 * row of tabs stacked over the lift left it, and the parts under it, half a screen (owner, 2026-12-26).
 */
import { useEffect } from 'react';
import { BackHandler, Pressable, StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { useI18n } from '../i18n/I18nProvider';
import { Icon } from '../ui/Icon';
import type { IconName } from '../ui/iconMap';
import { SearchField } from '../ui/SearchField';
import { Text } from '../ui/Text';
import { useTheme } from '../ui/theme';
import type { GuideTab } from './GuideTabs';

const ROW = 52;

export function HubBar<K extends string>({
  tabs,
  value,
  onChange,
  query,
  onQuery,
}: {
  tabs: GuideTab<K>[];
  value: K;
  onChange: (key: K) => void;
  /** What is typed; null while the tabs are on show. */
  query: string | null;
  onQuery: (q: string | null) => void;
}) {
  const c = useTheme().colors;
  const { t } = useI18n();
  const searching = query !== null;
  // Back leaves the search first, then the guide.
  useEffect(() => {
    if (!searching) return;
    const back = BackHandler.addEventListener('hardwareBackPress', () => {
      onQuery(null);
      return true;
    });
    return () => back.remove();
  }, [searching, onQuery]);
  // Opened from a link there is nothing behind it.
  const leave = () => (router.canGoBack() ? router.back() : router.replace('/'));

  return (
    <View style={[styles.bar, { backgroundColor: c.card, borderBottomColor: c.border }]}>
      <BarButton icon="arrow-back" label={t('common.a11y.back')} onPress={searching ? () => onQuery(null) : leave} />
      {searching ? (
        <SearchField
          autoFocus
          value={query}
          onChangeText={onQuery}
          placeholder={t('common.guides.hub.searchPlaceholder')}
          clearLabel={t('common.guides.hub.clear')}
          containerStyle={[styles.field, { backgroundColor: c.background }]}
        />
      ) : (
        <>
          <View style={styles.tabs} accessibilityRole="tablist" accessibilityLabel={t('common.guides.title')}>
            {tabs.map((x) => {
              const on = x.key === value;
              return (
                <Pressable
                  key={x.key}
                  onPress={() => onChange(x.key)}
                  accessibilityRole="tab"
                  accessibilityState={{ selected: on }}
                  accessibilityLabel={x.label}
                  style={({ pressed }) => [styles.tab, { opacity: pressed ? 0.7 : 1 }]}
                >
                  <Text variant="subheading" style={{ color: on ? c.actionText : c.textMuted, fontWeight: on ? '700' : '500' }}>
                    {x.label}
                  </Text>
                  <View style={[styles.line, { backgroundColor: on ? c.action : 'transparent' }]} />
                </Pressable>
              );
            })}
          </View>
          <BarButton icon="search" label={t('common.guides.hub.searchPlaceholder')} onPress={() => onQuery('')} />
        </>
      )}
    </View>
  );
}

function BarButton({ icon, label, onPress }: { icon: IconName; label: string; onPress: () => void }) {
  const c = useTheme().colors;
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={label} style={({ pressed }) => [styles.button, { opacity: pressed ? 0.6 : 1 }]}>
      <Icon name={icon} size={24} color={c.text} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  bar: { height: ROW, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 4, borderBottomWidth: StyleSheet.hairlineWidth },
  button: { width: 48, height: ROW, alignItems: 'center', justifyContent: 'center' },
  tabs: { flex: 1, height: ROW, flexDirection: 'row' },
  tab: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  line: { position: 'absolute', bottom: 0, start: 16, end: 16, height: 3, borderRadius: 2 },
  field: { flex: 1, height: 44, marginEnd: 8 },
});
