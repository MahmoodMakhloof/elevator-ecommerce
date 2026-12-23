/**
 * The top of the customer Home: who it is for, then the one field (HomeSearch).
 *   signed in  «صباح الخير يا أحمد» and what changed: «وصلتك 4 عروض على طلبين» (from traders,
 *              technicians and companies), else «ننتظر عروض التجار على طلبك» («ننتظر العروض»
 *              when a technician or a company was asked too), else the reassurance line;
 *   guest      the platform's promise as the title, with the reassurance line under it.
 * The four needs moved to HomeNeeds, under the requests that wait for a reply.
 */

import { StyleSheet, View } from 'react-native';
import { Rise, SkeletonBox, Text, useI18n, useMarketCopy, useSession } from '@montra/core';
import { motionLoading } from './HomeActivity';
import { HomeSearch } from './HomeSearch';
import { useNarrow } from './HomeParts';
import { firstName, greetingKey, type RoleHome } from './useRoleHome';

export function HomeHero({ home }: { home: RoleHome }) {
  const { t } = useI18n();
  const { t: mt } = useMarketCopy();
  const user = useSession((s) => s.user);
  const narrow = useNarrow();
  const name = firstName(user?.name);
  const { offers, waiting } = home.motion;

  const title = !home.signedIn
    ? t('roleHome.customer.title')
    : name
      ? t(`roleHome.greeting.${greetingKey()}`, { name })
      : t(`roleHome.greetingNoName.${greetingKey()}`);
  const line = offers.count
    ? t('roleHome.customer.arrived', { count: offers.count, on: t('roleHome.customer.onRequests', { count: offers.on }) })
    : waiting.jobs
      ? t('roleHome.customer.waitingOnAny', { count: waiting.requests + waiting.jobs })
      : waiting.requests
        ? mt('roleHome.customer.waitingOn', { count: waiting.requests })
        : t('roleHome.customer.free');
  const loading = motionLoading(home);

  return (
    <View style={styles.hero}>
      <Rise index={0} style={styles.head}>
        <Text variant="title" accessibilityRole="header" style={narrow && !home.signedIn ? styles.promiseNarrow : undefined}>
          {title}
        </Text>
        {loading ? (
          <View style={styles.lineBox}>
            <SkeletonBox width={184} height={14} />
          </View>
        ) : (
          <Text variant="caption" tone="muted" tabular>
            {line}
          </Text>
        )}
      </Rise>
      <Rise index={1}>
        <HomeSearch />
      </Rise>
    </View>
  );
}

const styles = StyleSheet.create({
  hero: { gap: 12 },
  head: { gap: 0 },
  // The promise stays on one line on a 360 screen.
  promiseNarrow: { fontSize: 20, lineHeight: 30 },
  lineBox: { minHeight: 22, justifyContent: 'center' },
});
