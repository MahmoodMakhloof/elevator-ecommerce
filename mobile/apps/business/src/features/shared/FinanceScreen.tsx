/**
 * OWNER: agent "business-factory-shared" — Finance tab body shared by trader and factory modes.
 *
 * «الفلوس» tab (docs/UX_IA.md §2, glossary name). Mirrors the trader portal's balance page: GET /trader/commissions/position
 * gives the net balance, both halves (dues vs. money held for the account), the last
 * payment, unpaid invoices and the latest statement lines in one call — so the tab
 * opens with a single request on a weak network. The full paginated statement and
 * all invoices live in /account/settlements (the old /traders/me/settlements routes
 * are deprecated server-side and always empty). Unpaid invoices open the invoice, where the
 * receipt is uploaded; factories see the customers' deposits held for them in the hero.
 * Traders also reach their market plan from here.
 */

import { StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { Button, cabinApi, Card, DetailSkeleton, Divider, ErrorState, formatDate, isCabinManufacturer, ListItem, Screen, SectionHeader, Text, useApi, useI18n, useSession } from '@montra/core';
import { InvoiceRow } from './InvoiceRow';
import { usePlatformMoney } from './money';
import { PaymentDetailsCard } from './PaymentDetailsCard';
import { isNettedOut, PositionHero } from './PositionHero';
import { StatCard } from './StatCard';
import { StatementEntryRow } from './StatementEntryRow';

const RECENT_LINES = 5;

export default function FinanceScreen() {
  const { t, locale } = useI18n();
  const money = usePlatformMoney();
  const isFactory = useSession((s) => isCabinManufacturer(s.user));
  const { data: position, error, loading, refreshing, refresh, reload } = useApi((signal) => cabinApi.getPosition(signal), []);

  if (loading) return <DetailSkeleton />;
  if (error && !position) {
    return (
      <Screen>
        <ErrorState error={error} message={t('shared.finance.loadError')} onRetry={reload} />
      </Screen>
    );
  }
  if (!position) return null;

  // "Payable now" = what is already invoiced and unpaid; the next-invoice estimate is not due yet.
  const payableNow = position.unpaidInvoices.reduce((sum, inv) => sum + (Number(inv.amount) || 0), 0);
  const recent = position.recentEntries.slice(0, RECENT_LINES);

  return (
    <Screen scroll refreshing={refreshing} onRefresh={refresh}>
      <PositionHero position={position} isFactory={isFactory} />

      <View style={styles.grid}>
        <StatCard
          icon="arrow-up-circle-outline"
          label={t('shared.finance.statPayableNow')}
          value={money(payableNow)}
          hint={t('shared.finance.statPayableNowHint')}
          tone={payableNow > 0 ? 'warning' : 'default'}
        />
        <StatCard
          icon="arrow-down-circle-outline"
          label={t('shared.finance.statOwedToYou')}
          value={money(position.platformOwesYou)}
          tone={position.platformOwesYou > 0 ? 'success' : 'default'}
        />
        <StatCard
          icon="trending-up-outline"
          label={t('shared.finance.statYouOwe')}
          value={money(position.youOwePlatform)}
          hint={isNettedOut(position) ? t('shared.finance.nettedNote', { held: money(position.heldForYou) }) : undefined}
        />
        <StatCard
          icon="calendar-outline"
          label={t('shared.finance.statNextInvoice')}
          value={money(position.nextInvoiceEstimate)}
          hint={t('shared.finance.statNextInvoiceHint')}
        />
        <StatCard
          icon="checkmark-done-outline"
          label={t('shared.finance.statLastPayment')}
          value={position.lastPayment ? money(position.lastPayment.amount) : t('shared.finance.statNoPayment')}
          hint={
            position.lastPayment
              ? t('shared.finance.statLastPaymentHint', { date: formatDate(position.lastPayment.date, locale) })
              : undefined
          }
        />
      </View>

      <Card style={styles.section}>
        <SectionHeader title={t('shared.finance.unpaidTitle')} />
        {position.unpaidInvoices.length === 0 ? (
          <Text variant="caption">{t('shared.finance.unpaidEmpty')}</Text>
        ) : (
          position.unpaidInvoices.map((inv, i) => (
            <View key={inv.id}>
              {i > 0 ? <Divider /> : null}
              <InvoiceRow id={inv.id} number={inv.number} amount={inv.amount} status={inv.status} dueDate={inv.dueDate} />
            </View>
          ))
        )}
      </Card>

      {position.unpaidInvoices.length > 0 || position.youOwePlatform > 0 ? <PaymentDetailsCard /> : null}

      <Card style={styles.section}>
        <SectionHeader
          title={t('shared.finance.recentTitle')}
          action={{ label: t('common.seeAll'), onPress: () => router.push('/account/settlements') }}
        />
        {recent.length === 0 ? (
          <Text variant="caption">{t('shared.finance.recentEmpty')}</Text>
        ) : (
          recent.map((entry, i) => (
            <View key={entry.id}>
              {i > 0 ? <Divider /> : null}
              <StatementEntryRow entry={entry} isFactory={isFactory} />
            </View>
          ))
        )}
        <Button
          label={t('shared.finance.seeStatement')}
          variant="outline"
          icon="receipt-outline"
          onPress={() => router.push('/account/settlements')}
          fullWidth
        />
      </Card>

      {isFactory ? null : (
        <Card padded={false}>
          <ListItem
            leading="speedometer-outline"
            title={t('shared.finance.marketPlan')}
            subtitle={t('shared.finance.marketPlanHint')}
            chevron
            onPress={() => router.push('/trader/market-plan')}
          />
        </Card>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  section: { gap: 8 },
});
