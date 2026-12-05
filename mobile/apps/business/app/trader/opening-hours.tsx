/**
 * «مواعيد العمل»: the trader's weekly opening hours (docs/API_V2.md §4). The customer
 * sees them, with «مفتوح الآن» / «يفتح السبت 09:00», after choosing to contact the
 * trader. GET /traders/me → openingHours; PATCH /traders/me { openingHours } (null clears).
 * Week starts Saturday; each day closed or 1–2 periods (HH:MM, 24 h, a period may run
 * past midnight); an optional note (≤ 120). Checked here like the server before sending.
 */

import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Switch, View } from 'react-native';
import { Stack, router } from 'expo-router';
import {
  Button,
  Input,
  Screen,
  ScreenState,
  Text,
  apiErrorMessage,
  isApiError,
  toast,
  traderApi,
  useApi,
  useI18n,
  useTheme,
} from '@montra/core';
import { Surface } from '../../src/features/business/dense/Surface';
import { space } from '../../src/features/business/dense/tokens';
import {
  DEFAULT_RANGE,
  MAX_RANGES,
  NOTE_MAX,
  clearedModel,
  fromApi,
  isCleared,
  normalizeModel,
  normalizeTime,
  toApi,
  validate,
  type DayModel,
  type HoursModel,
} from '../../src/features/trader/hours/openingHoursModel';
import { useModeGuard } from '../../src/lib/mode';

export default function OpeningHoursRoute() {
  const redirect = useModeGuard('trader');
  return redirect ?? <OpeningHoursScreen />;
}

function OpeningHoursScreen() {
  const { t } = useI18n();
  const hours = useApi((signal) => traderApi.getOpeningHours(signal), []);
  const [model, setModel] = useState<HoursModel | null>(null);
  const [showErrors, setShowErrors] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (hours.data !== undefined && !model) setModel(fromApi(hours.data));
  }, [hours.data, model]);

  const errors = model ? validate(model) : {};
  const setDay = (day: number, next: DayModel) => setModel((m) => (m ? { ...m, days: m.days.map((d) => (d.day === day ? next : d)) } : m));

  const save = async () => {
    if (!model) return;
    // Times typed without leaving the field («9:5») are normalized here too, not only on blur.
    const ready = normalizeModel(model);
    setModel(ready);
    if (Object.keys(validate(ready)).length) {
      setShowErrors(true);
      return;
    }
    setSaving(true);
    try {
      // All days closed and no note → null: the schedule is cleared on the server.
      await traderApi.setOpeningHours(toApi(ready));
      toast.success(t('trader.hours.saved'));
      if (router.canGoBack()) router.back();
    } catch (err) {
      const code = isApiError(err) ? (err.body as { code?: unknown } | null | undefined)?.code : undefined;
      toast.error(typeof code === 'string' && code.startsWith('OPENING_HOURS_') ? t('trader.hours.serverInvalid') : apiErrorMessage(err, t('trader.hours.saveFailed')));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Screen
      scroll
      refreshing={hours.refreshing}
      onRefresh={hours.refresh}
      footer={model ? <Button label={t('trader.hours.save')} icon="checkmark" variant="electric" size="lg" fullWidth loading={saving} onPress={() => void save()} /> : undefined}
    >
      <Stack.Screen options={{ title: t('trader.hours.title') }} />
      <ScreenState loading={hours.loading} error={hours.error} onRetry={hours.reload} skeleton="detail">
        {model ? (
          <>
            <Text variant="caption" tone="muted">
              {t('trader.hours.intro')}
            </Text>
            <Surface padded={false}>
              {model.days.map((d, i) => (
                <DayRow key={d.day} day={d} first={i === 0} error={showErrors ? errors[d.day] : undefined} onChange={(next) => setDay(d.day, next)} />
              ))}
            </Surface>
            <Input
              label={t('trader.hours.note')}
              placeholder={t('trader.hours.notePlaceholder')}
              value={model.note}
              maxLength={NOTE_MAX}
              onChangeText={(note: string) => setModel({ ...model, note })}
            />
            {isCleared(model) ? (
              <Text variant="small" tone="muted">
                {t('trader.hours.clearHint')}
              </Text>
            ) : (
              <Pressable
                onPress={() => setModel(clearedModel(model))}
                accessibilityRole="button"
                accessibilityLabel={t('trader.hours.clear')}
                style={styles.textAction}
              >
                <Text variant="label" tone="danger">
                  {t('trader.hours.clear')}
                </Text>
              </Pressable>
            )}
          </>
        ) : null}
      </ScreenState>
    </Screen>
  );
}

function DayRow({ day, first, error, onChange }: { day: DayModel; first: boolean; error?: string; onChange: (d: DayModel) => void }) {
  const { t } = useI18n();
  const theme = useTheme();
  const c = theme.colors;
  const open = day.ranges.length > 0;
  const name = t(`trader.hours.days.${day.day}`);
  const setRange = (i: number, patch: Partial<DayModel['ranges'][number]>) =>
    onChange({ ...day, ranges: day.ranges.map((r, j) => (j === i ? { ...r, ...patch } : r)) });

  return (
    <View style={[styles.day, { borderTopColor: c.divider, borderTopWidth: first ? 0 : 1 }]}>
      <View style={styles.dayHead}>
        <Text variant="label" style={styles.flex}>
          {name}
        </Text>
        <Text variant="small" tone="muted">
          {open ? t('trader.hours.open') : t('trader.hours.closed')}
        </Text>
        <Switch
          value={open}
          onValueChange={(v: boolean) => onChange({ ...day, ranges: v ? [{ ...DEFAULT_RANGE }] : [] })}
          trackColor={{ true: c.action, false: c.borderStrong }}
          accessibilityRole="switch"
          accessibilityLabel={t('trader.hours.openA11y', { day: name })}
          accessibilityState={{ checked: open }}
        />
      </View>
      {day.ranges.map((r, i) => (
        <View key={i} style={styles.range}>
          <Input
            containerStyle={styles.flex}
            label={t('trader.hours.from')}
            accessibilityLabel={t('trader.hours.fromA11y', { day: name, n: i + 1 })}
            value={r.open}
            ltr
            keyboardType="numbers-and-punctuation"
            maxLength={5}
            placeholder="09:00"
            onChangeText={(v: string) => setRange(i, { open: v })}
            onBlur={() => setRange(i, { open: normalizeTime(r.open) })}
          />
          <Input
            containerStyle={styles.flex}
            label={t('trader.hours.to')}
            accessibilityLabel={t('trader.hours.toA11y', { day: name, n: i + 1 })}
            value={r.close}
            ltr
            keyboardType="numbers-and-punctuation"
            maxLength={5}
            placeholder="21:00"
            onChangeText={(v: string) => setRange(i, { close: v })}
            onBlur={() => setRange(i, { close: normalizeTime(r.close) })}
          />
          {day.ranges.length > 1 ? (
            <Pressable
              onPress={() => onChange({ ...day, ranges: day.ranges.filter((_, j) => j !== i) })}
              accessibilityRole="button"
              accessibilityLabel={t('trader.hours.removePeriod')}
              style={styles.textAction}
            >
              <Text variant="label" tone="danger">
                {t('trader.hours.remove')}
              </Text>
            </Pressable>
          ) : null}
        </View>
      ))}
      {open && day.ranges.length < MAX_RANGES ? (
        <Pressable
          onPress={() => onChange({ ...day, ranges: [...day.ranges, { open: '17:00', close: '22:00' }] })}
          accessibilityRole="button"
          accessibilityLabel={t('trader.hours.addPeriodA11y', { day: name })}
          style={styles.textAction}
        >
          <Text variant="label" tone="link">
            {t('trader.hours.addPeriod')}
          </Text>
        </Pressable>
      ) : null}
      {error ? (
        <Text variant="small" tone="danger" accessibilityRole="alert">
          {t(`trader.hours.errors.${error}`)}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  day: { padding: space.s16, gap: space.s8 },
  dayHead: { flexDirection: 'row', alignItems: 'center', gap: space.s12, minHeight: 44 },
  range: { flexDirection: 'row', alignItems: 'flex-end', gap: space.s12 },
  textAction: { minHeight: 44, justifyContent: 'center', alignSelf: 'flex-start' },
});
