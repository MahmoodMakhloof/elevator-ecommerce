/**
 * Elevator price calculator (web /elevator-price-calculator): a new lift, or a month of maintenance. Public. The owner's
 * published list is read once; the screen itself is features/calculator. A link may say the lift to open with:
 * /project/calculator?floors=6&cabin=450&package=STANDARD, and mode=maintenance.
 */
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { EmptyState, ErrorState, Loading, Screen, liftPrices, projectsApi, useApi, useI18n } from '@montra/core';
import { LiftCalculator, type Mode } from '../../src/features/calculator/LiftCalculator';

export default function ProjectCalculatorScreen() {
  const { t } = useI18n();
  const params = useLocalSearchParams<Record<string, string>>();
  const prices = useApi((signal) => projectsApi.liftPriceList(signal), []);
  const list = prices.data?.enabled ? prices.data : null;
  const header = <Stack.Screen options={{ title: t('projects.calculator.title') }} />;

  if (list) {
    const modes: Mode[] = [...(list.elevatorEnabled ? (['installation'] as const) : []), ...(list.maintenanceEnabled ? (['maintenance'] as const) : [])];
    const said = liftPrices.liftInAddress(
      Object.entries(params)
        .map(([k, v]) => `${k}=${v}`)
        .join('&'),
    );
    return (
      <>
        {header}
        <LiftCalculator list={liftPrices.priceListOf(list)} modes={modes} start={{ ...said, mode: params.mode === 'maintenance' ? 'maintenance' : undefined }} />
      </>
    );
  }
  return (
    <Screen>
      {header}
      {prices.loading ? (
        <Loading />
      ) : prices.error ? (
        <ErrorState error={prices.error} onRetry={prices.reload} />
      ) : (
        <EmptyState
          icon="calculator-outline"
          title={t('projects.calculator.unavailable')}
          message={t('projects.calculator.unavailableHint')}
          action={{ label: t('projects.calculator.unavailableAction'), onPress: () => router.push('/need') }}
        />
      )}
    </Screen>
  );
}
