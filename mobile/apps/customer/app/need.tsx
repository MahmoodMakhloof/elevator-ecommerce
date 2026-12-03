/**
 * «محتاج إيه؟»: two short questions, then a replace-navigation to the existing create
 * flow (open-market quote request, «اطلب فني», or a tender). Every answer and the
 * destination are tracked (docs/ANALYTICS.md, needs.*). Reached from the Home tab.
 */

import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Stack, router, type Href } from 'expo-router';
import { Button, ListItem, Screen, Text, trackUsage, useI18n } from '@montra/core';
import { NEED_ROUTES, nextNeedStep, type NeedKind, type NeedScope } from '../src/features/need/route-need';

export default function NeedScreen() {
  const { t } = useI18n();
  const [kind, setKind] = useState<NeedKind | null>(null);
  const [scope, setScope] = useState<NeedScope | null>(null);

  useEffect(() => {
    trackUsage('needs.opened');
  }, []);

  const step = nextNeedStep(kind, scope);
  const destination = step.type === 'route' ? step.destination : null;

  useEffect(() => {
    if (!destination) return;
    trackUsage('needs.routed', { destination });
    router.replace(NEED_ROUTES[destination] as Href);
  }, [destination]);

  const asking = step.type === 'ask' ? step.step : null;

  return (
    <Screen scroll>
      <Stack.Screen options={{ title: t('need.title') }} />
      <Text variant="caption" tone="muted">
        {t('need.subtitle')}
      </Text>
      {asking ? (
        <View style={styles.gap}>
          <Text variant="caption" tone="muted">
            {t('need.stepOf', { n: asking === 'KIND' ? 1 : 2, total: 2 })}
          </Text>
          <Text variant="title" accessibilityRole="header">
            {asking === 'KIND' ? t('need.kindQuestion') : t('need.scopeQuestion')}
          </Text>
          {asking === 'KIND' ? (
            <>
              <ListItem
                leading="cog-outline"
                title={t('need.kindParts')}
                subtitle={t('need.kindPartsHint')}
                chevron
                onPress={() => {
                  trackUsage('needs.answered', { step: 'KIND', answer: 'PARTS' });
                  setKind('PARTS');
                }}
              />
              <ListItem
                leading="hammer-outline"
                title={t('need.kindWork')}
                subtitle={t('need.kindWorkHint')}
                chevron
                onPress={() => {
                  trackUsage('needs.answered', { step: 'KIND', answer: 'WORK' });
                  setKind('WORK');
                }}
              />
            </>
          ) : (
            <>
              <ListItem
                leading="construct-outline"
                title={t('need.scopeSingle')}
                subtitle={t('need.scopeSingleHint')}
                chevron
                onPress={() => {
                  trackUsage('needs.answered', { step: 'SCOPE', answer: 'SINGLE' });
                  setScope('SINGLE');
                }}
              />
              <ListItem
                leading="briefcase-outline"
                title={t('need.scopeProject')}
                subtitle={t('need.scopeProjectHint')}
                chevron
                onPress={() => {
                  trackUsage('needs.answered', { step: 'SCOPE', answer: 'PROJECT' });
                  setScope('PROJECT');
                }}
              />
              <Button
                variant="ghost"
                label={t('need.back')}
                onPress={() => {
                  setScope(null);
                  setKind(null);
                }}
              />
            </>
          )}
        </View>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  gap: { gap: 12 },
});
