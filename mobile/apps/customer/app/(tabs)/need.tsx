/**
 * «ماذا تحتاج؟» — opened by the centre call tab «اطلب» (docs/UX_IA.md §1). One screen with
 * every choice, grouped (parts, a technician or company, a project or a cabin); a tap opens the
 * existing form, with the service already picked. It was two questions one after the other.
 * Every answer and the destination are tracked (docs/ANALYTICS.md, needs.*).
 * A choice whose section is closed in the pilot area is hidden, as on Home.
 */

import { useCallback } from 'react';
import { StyleSheet, View } from 'react-native';
import { router, useFocusEffect, type Href } from 'expo-router';
import { Button, Card, Divider, Icon, ListItem, Screen, Text, pilotApi, trackUsage, useI18n, useMarketCopy, useSession, useTheme, type IconName, type PilotSection } from '@montra/core';
import { usePilot } from '../../src/features/home/usePilot';
import { needAnswers, needDestination, needGroups, needHref, type NeedChoice, type NeedDestination } from '../../src/features/need/route-need';
import { effectiveRole, isProRole } from '../../src/features/onboarding/role';

const ICON: Record<NeedChoice, IconName> = {
  PARTS: 'camera-outline',
  REPAIR: 'construct-outline',
  MAINTENANCE: 'clipboard-outline',
  INSTALLATION: 'business-outline',
  MODERNIZATION: 'arrow-up-circle',
  // The same icon a tender has in «طلباتي».
  PROJECT: 'document-text-outline',
  CABIN: 'cube-outline',
};
const SECTION: Partial<Record<NeedDestination, PilotSection>> = { TECHNICIAN: 'technicians', TENDER: 'tenders', CABIN: 'studio' };

export default function NeedScreen() {
  const { t } = useI18n();
  const { t: mt } = useMarketCopy();
  const theme = useTheme();
  const c = theme.colors;
  const pilot = usePilot();

  // A tab stays mounted: count an open every time it is shown.
  useFocusEffect(
    useCallback(() => {
      trackUsage('needs.opened');
    }, []),
  );

  const choose = (choice: NeedChoice) => {
    for (const answer of needAnswers(choice)) trackUsage('needs.answered', answer);
    trackUsage('needs.routed', { destination: needDestination(choice) });
    // Push, not replace: replacing would drop the tab bar from the stack.
    router.push(needHref(choice) as Href);
  };

  const trade = isProRole(effectiveRole(useSession((s) => s.user)));
  const open = (choice: NeedChoice) => {
    const section = SECTION[needDestination(choice)];
    return !section || pilotApi.isSectionOpen(pilot, section);
  };
  const groups = needGroups(trade)
    .map((g) => ({ ...g, choices: g.choices.filter(open) }))
    .filter((g) => g.choices.length > 0);

  return (
    <Screen scroll>
      {groups.map((g) => (
        <View key={g.key} style={styles.group}>
          <Text variant="subheading" accessibilityRole="header">
            {t(`need.groups.${g.key}`)}
          </Text>
          <Card padded={false}>
            {g.choices.map((choice, i) => {
              const key = choice.toLowerCase();
              return (
                <View key={choice} testID={`need-choice-${key}`}>
                  {i > 0 ? <Divider inset={76} /> : null}
                  <ListItem
                    leading={
                      <View style={[styles.tile, { backgroundColor: c.actionSoft, borderRadius: theme.radius.md }]}>
                        <Icon name={ICON[choice]} size={22} color={c.actionText} />
                      </View>
                    }
                    title={t(`need.${key}`)}
                    subtitle={choice === 'PARTS' ? mt('need.partsHint') : t(`need.${key}Hint`)}
                    onPress={() => choose(choice)}
                  />
                </View>
              );
            })}
          </Card>
        </View>
      ))}
      <Button label={t('need.unsure')} icon="chatbubble-ellipses-outline" variant="ghost" onPress={() => router.push('/project/assistant')} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  group: { gap: 8 },
  tile: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
});
