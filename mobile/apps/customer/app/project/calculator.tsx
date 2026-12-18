/**
 * Elevator price calculator (web /elevator-price-calculator): a total range
 * for a new installation or a yearly maintenance contract. Public; the rate
 * card stays on the server (GET /client/calculator/config says which choices
 * are priced, /estimate returns only low–high). Choices are chips and a
 * stepper — no typing. The range is a guide; the CTA asks for a real quote.
 */

import { useEffect, useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { router, Stack } from 'expo-router';
import {
  Button,
  Card,
  EmptyState,
  ErrorState,
  Loading,
  Screen,
  SegmentedTabs,
  Text,
  errorMessage,
  formatMoney,
  projectsApi,
  useApi,
  useI18n,
} from '@montra/core';
import { ChoiceChips } from '../../src/features/projects/shared/ChoiceChips';
import { QuantityStepper } from '../../src/features/store/components/QuantityStepper';
import { technicianRequestHref } from '../../src/features/services/technicianRequest';

type Mode = 'installation' | 'maintenance';
type Tier = projectsApi.CalcTier;
type Capacity = projectsApi.CalcCapacity;

const MAX_FLOORS = 40;

export default function ProjectCalculatorScreen() {
  const { t, locale } = useI18n();
  const config = useApi((signal) => projectsApi.calculatorConfig(signal), []);
  const [mode, setMode] = useState<Mode>('installation');
  const [building, setBuilding] = useState<projectsApi.CalcBuilding>('RESIDENTIAL');
  const [floors, setFloors] = useState(5);
  const [capacity, setCapacity] = useState<Capacity>(630);
  const [tier, setTier] = useState<Tier>('STANDARD');
  const [door, setDoor] = useState<projectsApi.CalcDoor | undefined>(undefined);
  const [machine, setMachine] = useState<projectsApi.CalcMachine | undefined>(undefined);
  const [result, setResult] = useState<projectsApi.CalculatorEstimate | null>(null);
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);

  const cfg = config.data && config.data.enabled ? config.data : null;
  const priced = cfg?.options?.[tier]?.[String(capacity)] ?? { doors: [], machines: [] };
  const minFloors = building === 'VILLA' ? 1 : 2;

  // Keep door/machine valid for the tier × capacity chosen.
  useEffect(() => {
    if (!door || !priced.doors.includes(door)) setDoor(priced.doors[0]);
    if (!machine || !priced.machines.includes(machine)) setMachine(priced.machines[0]);
  }, [priced.doors.join(','), priced.machines.join(',')]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (floors < minFloors) setFloors(minFloors);
  }, [minFloors, floors]);

  // Any change invalidates the shown range.
  useEffect(() => {
    setResult(null);
    setFailure(null);
  }, [mode, building, floors, capacity, tier, door, machine]);

  const modes = useMemo(() => {
    const out: Array<{ key: Mode; label: string }> = [];
    if (cfg?.elevatorEnabled) out.push({ key: 'installation', label: t('projects.calculator.installation') });
    if (cfg?.maintenanceEnabled) out.push({ key: 'maintenance', label: t('projects.calculator.maintenance') });
    return out;
  }, [cfg, t]);

  useEffect(() => {
    if (modes.length && !modes.some((m) => m.key === mode)) setMode(modes[0].key);
  }, [modes, mode]);

  const header = <Stack.Screen options={{ title: t('projects.calculator.title') }} />;
  if (config.loading) {
    return (
      <Screen>
        {header}
        <Loading />
      </Screen>
    );
  }
  if (config.error) {
    return (
      <Screen>
        {header}
        <ErrorState error={config.error} onRetry={config.reload} />
      </Screen>
    );
  }
  if (!cfg || modes.length === 0) {
    return (
      <Screen>
        {header}
        <EmptyState
          icon="calculator-outline"
          title={t('projects.calculator.unavailable')}
          message={t('projects.calculator.unavailableHint')}
          action={{ label: t('projects.calculator.unavailableAction'), onPress: () => router.push('/need') }}
        />
      </Screen>
    );
  }

  const canEstimate = mode === 'maintenance' || (!!door && !!machine);
  const estimate = async () => {
    if (!canEstimate) return;
    setBusy(true);
    setFailure(null);
    try {
      const q: projectsApi.CalculatorQuery =
        mode === 'installation'
          ? { mode, buildingType: building, floors, capacity, tier, doorType: door!, machineType: machine! }
          : { mode, buildingType: building, floors, tier };
      setResult(await projectsApi.calculatorEstimate(q));
    } catch (err) {
      setFailure(errorMessage(err, t));
    } finally {
      setBusy(false);
    }
  };

  const money = (n: number) => formatMoney(n, projectsApi.DEFAULT_CURRENCY, null, locale);

  return (
    <Screen scroll>
      {header}
      <Text variant="caption">{t('projects.calculator.intro')}</Text>
      {modes.length > 1 ? <SegmentedTabs options={modes} value={mode} onChange={setMode} /> : null}

      <ChoiceChips
        label={t('projects.calculator.building')}
        options={projectsApi.CALC_BUILDINGS.map((k) => ({ key: k, label: t(`projects.calculator.buildings.${k}`) }))}
        value={building}
        onChange={(k) => k && setBuilding(k)}
      />

      <View style={styles.field}>
        <Text variant="label">{t('projects.calculator.floors')}</Text>
        <QuantityStepper value={floors} onChange={setFloors} min={minFloors} max={MAX_FLOORS} />
      </View>

      {mode === 'installation' ? (
        <ChoiceChips
          label={t('projects.calculator.capacity')}
          options={projectsApi.CALC_CAPACITIES.map((c) => ({
            key: String(c) as `${Capacity}`,
            label: t('projects.calculator.capacityOption', { kg: c, persons: projectsApi.CALC_PERSONS[c] }),
          }))}
          value={String(capacity) as `${Capacity}`}
          onChange={(k) => k && setCapacity(Number(k) as Capacity)}
        />
      ) : null}

      <ChoiceChips
        label={t('projects.calculator.tier')}
        options={projectsApi.CALC_TIERS.map((k) => ({ key: k, label: t(`projects.calculator.tiers.${k}`) }))}
        value={tier}
        onChange={(k) => k && setTier(k)}
      />

      {mode === 'installation' ? (
        priced.doors.length && priced.machines.length ? (
          <>
            <ChoiceChips
              label={t('projects.calculator.door')}
              options={priced.doors.map((k) => ({ key: k, label: t(`projects.calculator.doors.${k}`) }))}
              value={door}
              onChange={(k) => k && setDoor(k)}
            />
            <ChoiceChips
              label={t('projects.calculator.machine')}
              options={priced.machines.map((k) => ({ key: k, label: t(`projects.calculator.machines.${k}`) }))}
              value={machine}
              onChange={(k) => k && setMachine(k)}
            />
          </>
        ) : (
          <Text variant="caption" tone="warning">
            {t('projects.calculator.notPriced')}
          </Text>
        )
      ) : null}

      <Button
        label={t('projects.calculator.estimate')}
        variant="electric"
        icon="calculator-outline"
        loading={busy}
        disabled={!canEstimate}
        onPress={() => void estimate()}
        fullWidth
      />

      {failure ? (
        <Text variant="caption" tone="danger">
          {failure}
        </Text>
      ) : null}

      {result ? (
        <Card style={styles.result}>
          {result.priced ? (
            <>
              <Text variant="label">{t(mode === 'installation' ? 'projects.calculator.rangeInstall' : 'projects.calculator.rangeMaintenance')}</Text>
              <Text variant="title" tone="primary">
                {t('projects.calculator.range', { low: money(result.low), high: money(result.high) })}
              </Text>
              <Text variant="caption">{t('projects.calculator.stops', { count: result.stops })}</Text>
              <Text variant="caption">{t('projects.calculator.disclaimer')}</Text>
            </>
          ) : (
            <Text variant="body">{t('projects.calculator.notPriced')}</Text>
          )}
          <Button
            label={t('projects.calculator.getQuote')}
            variant="outline"
            icon="document-text-outline"
            onPress={() =>
              router.push(
                technicianRequestHref({
                  service: mode === 'installation' ? 'installation' : 'maintenance',
                  floors,
                  buildingType: building,
                  // Capacity and door only describe a new installation.
                  ...(mode === 'installation' ? { capacityKg: capacity, doorType: door } : {}),
                }),
              )
            }
            fullWidth
          />
        </Card>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  field: { gap: 8 },
  result: { gap: 8 },
});
