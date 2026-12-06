/**
 * OWNER: agent "business-factory-shared" — Finance tab body shared by trader and factory modes.
 *
 * «الفلوس» tab (docs/UX_IA.md §2, glossary name), v2 dense. GET /trader/commissions/position
 * gives the net balance, both halves (dues vs. money held for the account), the last
 * payment, unpaid invoices and the latest statement lines in one call — so the tab
 * opens with a single request on a weak network. Layout: the position hero (one big
 * number + «ادفع المستحقات» when invoiced dues are unpaid), the breakdown as one list
 * with every amount on the same vertical line, unpaid invoices, how to pay, the latest
 * statement lines (full statement and invoices in /account/settlements), «الأداء»
 * (/account/performance) and, for traders, the market plan.
 */

import { Pressable, StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import {
  DetailSkeleton,
  Divider,
  ErrorState,
  Icon,
  ListItem,
  Price,
  Screen,
  Text,
  cabinApi,
  formatDate,
  useApi,
  useI18n,
  useTheme,
} from '@montra/core';
import { Surface } from '../business/dense/Surface';
import { Enter } from '../business/dense/Enter';
import { space } from '../business/dense/tokens';
import { InvoiceRow } from './InvoiceRow';
import { usePlatformMoney } from './money';
import { useBusinessIsFactory } from '../../lib/teamRole';
import { PaymentDetailsCard } from './PaymentDetailsCard';
import { heroAmount, isNettedOut, PositionHero } from './PositionHero';
import { StatementEntryRow } from './StatementEntryRow';

const RECENT_LINES = 5;

export default function FinanceScreen() {
  const { t, locale } = useI18n();
  const theme = useTheme();
  const money = usePlatformMoney();
  // From the business's capabilities (a team member's own role is CUSTOMER).
  const isFactory = useBusinessIsFactory();
  const { data: position, error, loading, refreshing, refresh, reload } = useApi((signal) => cabinApi.getPosition(signal), []);

  if (loading) return <DetailSkeleton blocks={3} />;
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

  const allRows: Array<{ key: string; label: string; hint?: string; amount: number | null; text?: string }> = [
    { key: 'payable', label: t('shared.finance.statPayableNow'), hint: t('shared.finance.statPayableNowHint'), amount: payableNow },
    { key: 'owed', label: t('shared.finance.statOwedToYou'), amount: position.platformOwesYou },
    {
      key: 'owe',
      label: t('shared.finance.statYouOwe'),
      hint: isNettedOut(position) ? t('shared.finance.nettedNote', { held: money(position.heldForYou) }) : undefined,
      amount: position.youOwePlatform,
    },
    { key: 'next', label: t('shared.finance.statNextInvoice'), hint: t('shared.finance.statNextInvoiceHint'), amount: position.nextInvoiceEstimate },
    position.lastPayment
      ? {
          key: 'last',
          label: t('shared.finance.statLastPayment'),
          hint: t('shared.finance.statLastPaymentHint', { date: formatDate(position.lastPayment.date, locale) }),
          amount: position.lastPayment.amount,
        }
      : { key: 'last', label: t('shared.finance.statLastPayment'), amount: null, text: t('shared.finance.statNoPayment') },
  ];
  // The hero already says «عليك» / «لك» with its number: the breakdown does not open by repeating it.
  const hero = heroAmount(position);
  const heroKey = position.netDirection === 'YOU_OWE_PLATFORM' ? 'owe' : position.netDirection === 'PLATFORM_OWES_YOU' ? 'owed' : null;
  const breakdown = allRows.filter((row) => row.key !== heroKey && !(row.key === 'payable' && heroKey === 'owe' && row.amount === hero));

  return (
    <Screen scroll refreshing={refreshing} onRefresh={refresh}>
      <Enter index={0}>
        <PositionHero position={position} isFactory={isFactory} />
      </Enter>

      <Enter index={1}>
        <Surface padded={false}>
          {breakdown.map((row, i) => (
            <View key={row.key}>
              {i > 0 ? <Divider /> : null}
              <View style={styles.line} accessible accessibilityLabel={`${row.label}: ${row.amount !== null ? money(row.amount) : row.text}`}>
                <View style={styles.lineText}>
                  <Text variant="label">{row.label}</Text>
                  {row.hint ? (
                    <Text variant="small" tone="muted">
                      {row.hint}
                    </Text>
                  ) : null}
                </View>
                {row.amount !== null ? (
                  <Price amount={row.amount} currency={cabinApi.PLATFORM_CURRENCY} variant="bodyStrong" currencyStyle={{ fontSize: 12 }} />
                ) : (
                  <Text variant="caption" tone="muted">
                    {row.text}
                  </Text>
                )}
              </View>
            </View>
          ))}
        </Surface>
      </Enter>

      <Enter index={2}>
        <Surface style={styles.section}>
          <Text variant="subheading" accessibilityRole="header" style={styles.sectionTitle}>
            {t('shared.finance.unpaidTitle')}
          </Text>
          {position.unpaidInvoices.length === 0 ? (
            <Text variant="caption" tone="muted">
              {t('shared.finance.unpaidEmpty')}
            </Text>
          ) : (
            position.unpaidInvoices.map((inv, i) => (
              <View key={inv.id}>
                {i > 0 ? <Divider /> : null}
                <InvoiceRow id={inv.id} number={inv.number} amount={inv.amount} status={inv.status} dueDate={inv.dueDate} />
              </View>
            ))
          )}
        </Surface>
      </Enter>

      {position.unpaidInvoices.length > 0 || position.youOwePlatform > 0 ? <PaymentDetailsCard /> : null}

      <Surface style={styles.section}>
        <View style={styles.sectionHead}>
          <Text variant="subheading" accessibilityRole="header" style={[styles.sectionTitle, styles.flex]}>
            {t('shared.finance.recentTitle')}
          </Text>
          <Pressable
            onPress={() => router.push('/account/settlements')}
            accessibilityRole="link"
            accessibilityLabel={t('shared.finance.seeStatement')}
            hitSlop={8}
            style={styles.link}
          >
            <Text variant="label" tone="link">
              {t('shared.finance.seeStatement')}
            </Text>
            <Icon name="chevron-forward" size={20} color={theme.colors.actionText} flipRTL />
          </Pressable>
        </View>
        {recent.length === 0 ? (
          <Text variant="caption" tone="muted">
            {t('shared.finance.recentEmpty')}
          </Text>
        ) : (
          recent.map((entry, i) => (
            <View key={entry.id}>
              {i > 0 ? <Divider /> : null}
              <StatementEntryRow entry={entry} isFactory={isFactory} />
            </View>
          ))
        )}
      </Surface>

      <Surface padded={false}>
        <ListItem
          leading="stats-chart-outline"
          title={t('business.performance.title')}
          subtitle={t('business.performance.rowHint')}
          chevron
          onPress={() => router.push('/account/performance')}
        />
      </Surface>

      {isFactory ? null : (
        <Surface padded={false}>
          <ListItem
            leading="speedometer-outline"
            title={t('shared.finance.marketPlan')}
            subtitle={t('shared.finance.marketPlanHint')}
            chevron
            onPress={() => router.push('/trader/market-plan')}
          />
        </Surface>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  line: { flexDirection: 'row', alignItems: 'center', gap: space.s12, paddingHorizontal: space.s16, paddingVertical: space.s12, minHeight: 56 },
  lineText: { flex: 1, gap: space.s4 },
  section: { gap: space.s8 },
  sectionHead: { flexDirection: 'row', alignItems: 'center', gap: space.s8 },
  sectionTitle: { fontWeight: '600' },
  flex: { flex: 1 },
  link: { flexDirection: 'row', alignItems: 'center', gap: space.s4, minHeight: 44 },
});
