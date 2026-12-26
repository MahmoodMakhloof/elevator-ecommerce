/** Somewhere on the lift one contact is open: read the lamps, measure, name it. The twin of the site's ChainDrill. */
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { useI18n } from '../i18n/I18nProvider';
import { Button } from '../ui/Button';
import { Divider } from '../ui/Divider';
import { Icon } from '../ui/Icon';
import { Text } from '../ui/Text';
import { useTheme } from '../ui/theme';
import { Block, PROSE } from './ArticleParts';
import { CHAIN_GROUPS, CHAIN_LAMPS, SAFETY_CHAIN, fewestMeasures, lampsFor, liveAfter, suspects } from './content/chain';
import type { Stage } from './stage/useStage';

/** The first fault is in the longest stretch, where measuring from the middle pays. */
const first = () => Math.floor(Math.random() * SAFETY_CHAIN.filter((p) => p.group === 'stop').length);
const another = (not: number) => (not + 1 + Math.floor(Math.random() * (SAFETY_CHAIN.length - 1))) % SAFETY_CHAIN.length;

export function ChainDrill({ stage }: { stage: Stage }) {
  const theme = useTheme();
  const c = theme.colors;
  const { t } = useI18n();
  const [open, setOpen] = useState(first);
  const [measured, setMeasured] = useState<number[]>([]);
  const [guess, setGuess] = useState<number | null>(null);
  const lamps = lampsFor(open);
  const rows = suspects(open);
  const found = guess === open;
  const fewest = fewestMeasures(rows.length);
  const again = () => {
    setOpen(another(open));
    setMeasured([]);
    setGuess(null);
    stage.reset();
  };
  const point = (i: number) => stage.show({ piece: SAFETY_CHAIN[i].node });
  return (
    <View style={styles.gap16}>
      <Text variant="heading" accessibilityRole="header">
        {t('common.guides.chain.title')}
      </Text>
      <View style={styles.lamps}>
        {CHAIN_GROUPS.map((g) => (
          <View
            key={g}
            accessible
            accessibilityLabel={`${CHAIN_LAMPS[g].nameAr}: ${lamps[g] ? t('common.guides.chain.lit') : t('common.guides.chain.dark')}`}
            style={[styles.lamp, { borderRadius: theme.radius.md, borderColor: lamps[g] ? c.success : c.border, backgroundColor: lamps[g] ? c.successSoft : c.card }]}
          >
            <View style={[styles.bulb, { backgroundColor: lamps[g] ? c.success : c.borderStrong }]} />
            <Text variant="label" style={styles.bold}>
              {CHAIN_LAMPS[g].nameAr}
            </Text>
            <Text variant="small" tone="muted">
              {lamps[g] ? t('common.guides.chain.lit') : t('common.guides.chain.dark')}
            </Text>
          </View>
        ))}
      </View>
      <Text variant="body" style={PROSE}>
        {t('common.guides.chain.explain', { lamp: CHAIN_LAMPS[SAFETY_CHAIN[open].group].nameAr })}
      </Text>
      <Block padded={false}>
        {rows.map((i, at) => {
          const p = SAFETY_CHAIN[i];
          const read = measured.includes(i);
          const live = liveAfter(open, i);
          const wrong = guess === i && !found;
          return (
            <View key={p.node} style={found && i === open ? { backgroundColor: c.successSoft } : null}>
              {at > 0 ? <Divider /> : null}
              <View style={styles.row}>
                <Pressable onPress={() => point(i)} accessibilityRole="button" accessibilityLabel={`${p.nameAr}. ${p.whereAr}`} style={styles.flex}>
                  <Text variant="bodyStrong" style={styles.bold}>
                    {p.nameAr}
                  </Text>
                  <Text variant="small" tone="muted">
                    {p.whereAr}
                  </Text>
                </Pressable>
                {read ? (
                  <View accessible accessibilityLabel={live ? t('common.guides.chain.live') : t('common.guides.chain.dead')} style={[styles.reading, { borderRadius: theme.radius.sm, backgroundColor: live ? c.successSoft : c.muted }]}>
                    <Text variant="label" tabular tone={live ? 'success' : 'muted'} style={styles.bold}>
                      {live ? '110 V' : '0 V'}
                    </Text>
                  </View>
                ) : found ? null : (
                  <Pressable
                    onPress={() => {
                      setMeasured((m) => [...m, i]);
                      point(i);
                    }}
                    accessibilityRole="button"
                    accessibilityLabel={t('common.guides.chain.measureAfter', { point: p.nameAr })}
                    style={({ pressed }) => [styles.reading, { borderRadius: theme.radius.sm, borderWidth: 1.5, borderColor: c.borderStrong, backgroundColor: pressed ? c.muted : c.card }]}
                  >
                    <Icon name="flash-outline" size={16} color={c.actionText} />
                    <Text variant="label">{t('common.guides.chain.measure')}</Text>
                  </Pressable>
                )}
                {found ? null : (
                  <Pressable onPress={() => setGuess(i)} accessibilityRole="button" accessibilityLabel={t('common.guides.chain.isOpen', { point: p.nameAr })} style={styles.guess}>
                    <Text variant="label" tone="link">
                      {t('common.guides.chain.thisOne')}
                    </Text>
                  </Pressable>
                )}
              </View>
              {wrong ? (
                <Text variant="caption" tone="danger" accessibilityLiveRegion="polite" style={styles.wrong}>
                  {t(`common.guides.chain.${read ? (live ? 'wrongLive' : 'wrongDead') : 'wrongGuess'}`)}
                </Text>
              ) : null}
            </View>
          );
        })}
      </Block>
      {found ? (
        <View accessibilityLiveRegion="polite" style={[styles.done, { backgroundColor: c.actionSoft, borderRadius: theme.radius.md }]}>
          <Text variant="subheading" tabular>
            {t('common.guides.chain.found', { count: measured.length })}
          </Text>
          <Text variant="body" style={PROSE}>
            {`${SAFETY_CHAIN[open].nameAr}: ${SAFETY_CHAIN[open].opensAr}`}
            {rows.length > 3 ? ` ${measured.length <= fewest ? t('common.guides.chain.best') : t('common.guides.chain.halving', { count: fewest })}` : ''}
          </Text>
          <Button label={t('common.guides.chain.another')} icon="refresh" fullWidth onPress={again} />
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  bold: { fontWeight: '700' },
  gap16: { gap: 16 },
  lamps: { flexDirection: 'row', gap: 8 },
  lamp: { flex: 1, borderWidth: 1.5, alignItems: 'center', gap: 2, paddingVertical: 12 },
  bulb: { width: 16, height: 16, borderRadius: 8, marginBottom: 4 },
  row: { minHeight: 60, flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 12, paddingVertical: 6 },
  reading: { minWidth: 72, height: 44, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 4 },
  guess: { minWidth: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  wrong: { paddingHorizontal: 12, paddingBottom: 10 },
  done: { gap: 8, padding: 16 },
});
