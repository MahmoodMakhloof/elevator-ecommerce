/**
 * «ماذا تحتاج؟» — opened by the centre call tab «اطلب» (docs/UX_IA.md §1): two
 * short questions, then a push to the existing create flow (open-market quote
 * request, «اطلب فني», or a tender). Every answer and the destination are
 * tracked (docs/ANALYTICS.md, needs.*). The answers reset each time the tab is
 * shown, so coming back from a flow starts over. `/need` still resolves here.
 * v2: the question is the hero (24/700), answers are shadow-1 cards with an
 * icon tile; the step bar shows 1 / 2.
 */

import { useCallback, useEffect, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { router, useFocusEffect, type Href } from 'expo-router';
import { Icon, Rise, Screen, StepProgress, Text, elevation, trackUsage, useI18n, useTheme, type IconName, useMarketCopy } from '@montra/core';
import { NEED_ROUTES, nextNeedStep, type NeedKind, type NeedScope } from '../../src/features/need/route-need';

export default function NeedScreen() {
  const { t } = useI18n();
  const { t: mt } = useMarketCopy();
  const [kind, setKind] = useState<NeedKind | null>(null);
  const [scope, setScope] = useState<NeedScope | null>(null);

  // A tab stays mounted: start over (and count an open) every time it is shown.
  useFocusEffect(
    useCallback(() => {
      setKind(null);
      setScope(null);
      trackUsage('needs.opened');
    }, []),
  );

  const step = nextNeedStep(kind, scope);
  const destination = step.type === 'route' ? step.destination : null;

  useEffect(() => {
    if (!destination) return;
    trackUsage('needs.routed', { destination });
    // Push, not replace: replacing would drop the tab bar from the stack.
    router.push(NEED_ROUTES[destination] as Href);
  }, [destination]);

  const asking = step.type === 'ask' ? step.step : null;

  return (
    <Screen scroll>
      {asking ? (
        <View style={styles.gap} key={asking}>
          <StepProgress step={asking === 'KIND' ? 1 : 2} total={2} />
          <View style={styles.heading}>
            <Text variant="title" accessibilityRole="header" style={styles.h1}>
              {asking === 'KIND' ? t('need.kindQuestion') : t('need.scopeQuestion')}
            </Text>
            <Text variant="caption" tone="muted">
              {t('need.subtitle')}
            </Text>
          </View>
          {asking === 'KIND' ? (
            <>
              <Choice
                index={0}
                icon="camera-outline"
                title={t('need.kindParts')}
                hint={mt('need.kindPartsHint')}
                onPress={() => {
                  trackUsage('needs.answered', { step: 'KIND', answer: 'PARTS' });
                  setKind('PARTS');
                }}
              />
              <Choice
                index={1}
                icon="construct-outline"
                title={t('need.kindWork')}
                hint={t('need.kindWorkHint')}
                onPress={() => {
                  trackUsage('needs.answered', { step: 'KIND', answer: 'WORK' });
                  setKind('WORK');
                }}
              />
            </>
          ) : (
            <>
              <Choice
                index={0}
                icon="hammer-outline"
                title={t('need.scopeSingle')}
                hint={t('need.scopeSingleHint')}
                onPress={() => {
                  trackUsage('needs.answered', { step: 'SCOPE', answer: 'SINGLE' });
                  setScope('SINGLE');
                }}
              />
              <Choice
                index={1}
                icon="business-outline"
                title={t('need.scopeProject')}
                hint={t('need.scopeProjectHint')}
                onPress={() => {
                  trackUsage('needs.answered', { step: 'SCOPE', answer: 'PROJECT' });
                  setScope('PROJECT');
                }}
              />
              <Pressable
                onPress={() => {
                  setScope(null);
                  setKind(null);
                }}
                accessibilityRole="button"
                style={styles.back}
              >
                <Text variant="label" tone="link">
                  {t('need.back')}
                </Text>
              </Pressable>
            </>
          )}
        </View>
      ) : null}
    </Screen>
  );
}

function Choice({ icon, title, hint, onPress, index }: { icon: IconName; title: string; hint: string; onPress: () => void; index: number }) {
  const theme = useTheme();
  const c = theme.colors;
  return (
    <Rise index={index + 1}>
      <Pressable
        onPress={onPress}
        accessibilityRole="button"
        accessibilityLabel={`${title}. ${hint}`}
        style={({ pressed }) => [styles.choice, { backgroundColor: pressed ? c.background : c.card, borderRadius: theme.radius.lg }, elevation(1)]}
      >
        <View style={[styles.tile, { backgroundColor: c.actionSoft, borderRadius: theme.radius.md }]}>
          <Icon name={icon} size={24} color={c.actionText} />
        </View>
        <View style={styles.text}>
          <Text variant="bodyStrong" style={styles.title}>
            {title}
          </Text>
          <Text variant="small" tone="muted">
            {hint}
          </Text>
        </View>
        <Icon name="chevron-forward" size={20} color={c.iconFaint} flipRTL />
      </Pressable>
    </Rise>
  );
}

const styles = StyleSheet.create({
  gap: { gap: 12 },
  heading: { gap: 8, marginTop: 12, marginBottom: 12 },
  h1: { fontSize: 24, lineHeight: 32 },
  choice: { flexDirection: 'row', alignItems: 'center', gap: 16, padding: 16, minHeight: 84 },
  tile: { width: 48, height: 48, alignItems: 'center', justifyContent: 'center' },
  text: { flex: 1, gap: 4 },
  title: { fontSize: 16 },
  back: { minHeight: 44, justifyContent: 'center', alignSelf: 'center', paddingHorizontal: 16 },
});
