/**
 * «الدليل السريع» of an article (native twin of web GuideQuick): the part a person reads first.
 * Order: trapped pill → what it answers + who it is for → stop now → symptoms → likely causes
 * (simplest to check first) → check yourself (safe) → certified technician only (the stop line)
 * → common parts (open a prefilled quote request) → fault codes. The long text stays below it.
 * Data: content/quick.ts (packages/guides). Owner checks are observation only (quick.test.ts).
 */

import { Pressable, StyleSheet, View } from 'react-native';
import { useI18n } from '../i18n/I18nProvider';
import { Badge } from '../ui/Badge';
import { Icon } from '../ui/Icon';
import { Text } from '../ui/Text';
import { useTheme } from '../ui/theme';
import type { MaintenanceGuide } from './content/types';
import { GUIDE_ENTRAPMENT_SLUG, guideAudience, guideTopic, splitGuideTitle } from './content/hub';
import { quickOf } from './content/quick';
import { Block, BlockTitle, BulletList, PROSE } from './ArticleParts';
import { partSearchTerms } from './guideLinks';
import { useGuideNav } from './nav';
import { GuideCodes, TechPath } from './TechParts';

export function QuickGuide({ guide }: { guide: MaintenanceGuide }) {
  const quick = quickOf(guide.slug);
  const { t } = useI18n();
  const nav = useGuideNav();
  const theme = useTheme();
  const c = theme.colors;
  if (!quick) return null;
  const [name] = splitGuideTitle(guide.titleAr);
  const audience = guideAudience(guide);
  const terms = guide.relatedPartCategories.length ? partSearchTerms(guide, 3) : [];
  const hasCauses = quick.causes.length > 0;
  const referenceOnly = guide.category === 'foundational' && !hasCauses && audience === 'technician';


  return (
    <View style={styles.gap16}>
      {guide.slug !== GUIDE_ENTRAPMENT_SLUG ? (
        <Pressable
          onPress={() => nav.openGuide(GUIDE_ENTRAPMENT_SLUG)}
          accessibilityRole="button"
          accessibilityLabel={t('common.guides.article.quick.trapped')}
          style={({ pressed }) => [styles.pill, { backgroundColor: c.warningSoft, borderRadius: theme.radius.md, opacity: pressed ? 0.85 : 1 }]}
        >
          <Icon name="call-outline" size={20} color={c.warning} />
          <Text variant="label" style={styles.flex}>
            {t('common.guides.article.quick.trapped')}
          </Text>
          <Icon name="chevron-forward" size={20} color={c.warning} flipRTL />
        </Pressable>
      ) : null}

      <View style={styles.gap8}>
        <Text variant="subheading" accessibilityRole="header">
          {t('common.guides.article.quick.title')}
        </Text>
        <Text variant="body" style={PROSE}>
          {quick.oneLineAr}
        </Text>
        <View style={styles.wrap}>
          <Badge label={t(`common.guides.topics.${guideTopic(guide)}`)} tone="neutral" />
          <Badge label={t(`common.guides.audience.${audience}`)} tone="primary" />
          <Badge label={t(`common.guides.level.${quick.level}`)} tone={quick.level === 'expert' ? 'warning' : 'neutral'} />
        </View>
      </View>

      {quick.stopNow?.length ? (
        <View style={[styles.pad, styles.gap8, { backgroundColor: c.dangerSoft, borderRadius: theme.radius.lg }]}>
          <BlockTitle icon="alert-circle-outline" tone="danger">
            {t('common.guides.article.quick.stopNow')}
          </BlockTitle>
          {quick.stopNow.map((s, i) => (
            <Text key={i} variant="body" style={PROSE}>
              {s}
            </Text>
          ))}
        </View>
      ) : null}

      {guide.symptoms.length ? (
        <Block>
          <BlockTitle icon="search-outline">{t('common.guides.article.symptoms')}</BlockTitle>
          <BulletList items={guide.symptoms} />
        </Block>
      ) : null}

      {hasCauses ? (
        <Block>
          <BlockTitle icon="list-outline">{t('common.guides.article.quick.causes')}</BlockTitle>
          <Text variant="caption" tone="muted">
            {t('common.guides.article.quick.causesNote')}
          </Text>
          <BulletList items={quick.causes} ordered />
        </Block>
      ) : null}

      <TechPath slug={guide.slug} />
      <GuideCodes slug={guide.slug} />

      {referenceOnly ? (
        <Text variant="caption" tone="muted">
          {t('common.guides.article.quick.referenceOnly')}
        </Text>
      ) : (
        <Block>
          <BlockTitle icon="checkmark-circle-outline">{t('common.guides.article.quick.check')}</BlockTitle>
          <Text variant="caption" tone="muted">
            {t('common.guides.article.quick.checkNote')}
          </Text>
          <BulletList items={quick.ownerChecks} />
        </Block>
      )}

      <View style={[styles.pad, styles.gap8, { backgroundColor: c.card, borderRadius: theme.radius.lg, borderColor: c.danger, borderWidth: 1.5 }]}>
        <BlockTitle icon="lock-closed-outline" tone="danger">
          {t('common.guides.article.quick.tech')}
        </BlockTitle>
        <Text variant="caption" tone="muted">
          {t('common.guides.article.quick.techNote')}
        </Text>
        <BulletList items={quick.techOnly} />
        {nav.hireTechnician ? (
          <Pressable
            onPress={() => nav.hireTechnician?.(name)}
            accessibilityRole="button"
            accessibilityLabel={t('common.guides.article.quick.hireTech')}
            style={({ pressed }) => [styles.action, { backgroundColor: pressed ? c.actionSoft : 'transparent', borderColor: c.action, borderRadius: theme.radius.md }]}
          >
            <Icon name="construct-outline" size={20} color={c.actionText} />
            <Text variant="label" tone="link">
              {t('common.guides.article.quick.hireTech')}
            </Text>
          </Pressable>
        ) : null}
      </View>

      {terms.length && nav.requestPart ? (
        <Block>
          <BlockTitle icon="storefront-outline">{t('common.guides.article.quick.parts')}</BlockTitle>
          <Text variant="caption" tone="muted">
            {t('common.guides.article.quick.partsNote')}
          </Text>
          <View style={styles.wrap}>
            {terms.map((term) => (
              <Pressable
                key={term}
                onPress={() => nav.requestPart?.(term, name)}
                accessibilityRole="button"
                accessibilityLabel={t('common.guides.article.quick.requestPart', { term })}
                style={({ pressed }) => [styles.partChip, { backgroundColor: pressed ? c.actionSoft : c.card, borderColor: c.border, borderRadius: theme.radius.md }]}
              >
                <Icon name="send-outline" size={20} color={c.actionText} />
                <Text variant="label" tone="link" numberOfLines={1}>
                  {t('common.guides.article.quick.requestPart', { term })}
                </Text>
              </Pressable>
            ))}
          </View>
        </Block>
      ) : null}

      {quick.faultCodes ? (
        <Pressable
          onPress={() => nav.openFaults()}
          accessibilityRole="button"
          accessibilityLabel={t('common.guides.article.quick.faultCodes')}
          style={({ pressed }) => [styles.pill, { backgroundColor: c.actionSoft, borderRadius: theme.radius.md, opacity: pressed ? 0.85 : 1 }]}
        >
          <Icon name="hardware-chip-outline" size={20} color={c.actionText} />
          <Text variant="label" style={styles.flex}>
            {t('common.guides.article.quick.faultCodes')}
          </Text>
          <Icon name="chevron-forward" size={20} color={c.actionText} flipRTL />
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  gap8: { gap: 8 },
  gap16: { gap: 16 },
  pad: { padding: 16 },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  pill: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 48, paddingHorizontal: 16, paddingVertical: 10 },
  action: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, minHeight: 48, borderWidth: 1.5, marginTop: 4 },
  partChip: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 44, paddingHorizontal: 12, borderWidth: 1 },
});
