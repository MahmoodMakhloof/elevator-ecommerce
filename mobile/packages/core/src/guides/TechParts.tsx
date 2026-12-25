/**
 * The technician's half of a guide: the order of checks, the fault codes that lead here (card by card, from the
 * reviewed library) and the visit checklist. Data: content/tech.ts (packages/guides) and public/fault-codes/by-guide.
 */
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { listCodesByGuide } from '../api/faultCodes';
import { useFaultText } from '../faults/FaultLibrary';
import { useApi } from '../hooks/useApi';
import { useI18n } from '../i18n/I18nProvider';
import { Chip } from '../ui/Chip';
import { Icon } from '../ui/Icon';
import { Text } from '../ui/Text';
import { useTheme } from '../ui/theme';
import { Block, BlockTitle, BulletList } from './ArticleParts';
import { useSessionChecklist } from './checklistSession';
import { VISIT_CHECKLIST, techPath } from './content/tech';
import { useGuideNav } from './nav';

export function TechPath({ slug }: { slug: string }) {
  const { t } = useI18n();
  const path = techPath(slug);
  if (!path.length) return null;
  return (
    <Block>
      <BlockTitle icon="construct-outline">{t('common.guides.tech.path')}</BlockTitle>
      <Text variant="caption" tone="muted">
        {t('common.guides.tech.pathNote')}
      </Text>
      <BulletList items={path} ordered />
    </Block>
  );
}

/** «أكواد تقودك إلى هذا الدليل»: pick the card, then the code. Nothing while loading or offline: the rest of the guide is there. */
export function GuideCodes({ slug }: { slug: string }) {
  const c = useTheme().colors;
  const { t, meaning, board } = useFaultText();
  const nav = useGuideNav();
  const [picked, setPicked] = useState(0);
  const res = useApi((signal) => listCodesByGuide(slug, signal), [slug]);
  const boards = res.data ?? [];
  const at = boards[picked] ?? boards[0];
  if (!at) return null;
  return (
    <Block>
      <BlockTitle icon="hardware-chip-outline">{t('common.guides.tech.codes')}</BlockTitle>
      <Text variant="caption" tone="muted">
        {t('common.guides.tech.codesNote')}
      </Text>
      <View style={styles.wrap}>
        {boards.map((b, i) => (
          <Chip key={`${b.brand.slug}/${b.model.slug}`} label={board(b)} selected={b === at} onPress={() => setPicked(i)} />
        ))}
      </View>
      <View>
        {at.codes.map((x) => (
          <Pressable
            key={x.codeSlug}
            onPress={() => nav.openCode({ brand: at.brand.slug, model: at.model.slug, code: x.codeSlug })}
            accessibilityRole="button"
            accessibilityLabel={`${t('common.faults.code')} ${x.code}, ${meaning(x)}`}
            style={({ pressed }) => [styles.code, { backgroundColor: pressed ? c.background : 'transparent' }]}
          >
            <Text variant="bodyStrong" tone="link" tabular style={styles.number}>
              {x.code}
            </Text>
            <Text variant="body" style={styles.flex} numberOfLines={2}>
              {meaning(x)}
            </Text>
            <Icon name="chevron-forward" size={18} color={c.iconFaint} flipRTL />
          </Pressable>
        ))}
      </View>
    </Block>
  );
}

/** The visit, place by place; the ticks stay for this app session. */
export function VisitChecklist() {
  const { t } = useI18n();
  return (
    <View style={styles.groups}>
      <BlockTitle icon="clipboard-outline">{t('common.guides.tech.visit')}</BlockTitle>
      <Text variant="caption" tone="muted">
        {t('common.guides.tech.visitNote')}
      </Text>
      {VISIT_CHECKLIST.map((g) => (
        <VisitPlace key={g.key} id={g.key} title={g.titleAr} where={g.whereAr} items={g.items} />
      ))}
    </View>
  );
}

function VisitPlace({ id, title, where, items }: { id: string; title: string; where: string; items: string[] }) {
  const c = useTheme().colors;
  const { t } = useI18n();
  const { done, toggle } = useSessionChecklist(`visit:${id}`);
  return (
    <Block padded={false}>
      <View style={styles.placeHead}>
        <View style={styles.flex}>
          <Text variant="subheading" accessibilityRole="header">
            {title}
          </Text>
          <Text variant="small" tone="muted">
            {where}
          </Text>
        </View>
        <Text variant="label" tone={done.size === items.length ? 'link' : 'muted'} tabular accessibilityLiveRegion="polite">
          {t('common.guides.tech.visitCount', { done: done.size, total: items.length })}
        </Text>
      </View>
      {items.map((label, i) => {
        const on = done.has(i);
        return (
          <Pressable
            key={label}
            onPress={() => toggle(i)}
            accessibilityRole="checkbox"
            accessibilityState={{ checked: on }}
            accessibilityLabel={label}
            style={({ pressed }) => [styles.check, { backgroundColor: pressed ? c.background : 'transparent' }]}
          >
            <Icon name={on ? 'checkbox' : 'square-outline'} size={24} color={on ? c.action : c.textMuted} />
            <Text variant="body" style={[styles.flex, on ? { color: c.textMuted } : null]}>
              {label}
            </Text>
          </Pressable>
        );
      })}
    </Block>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  code: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 48, paddingVertical: 8 },
  number: { minWidth: 44 },
  groups: { gap: 12 },
  placeHead: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingTop: 16, paddingBottom: 8 },
  check: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 48, paddingHorizontal: 16, paddingVertical: 8 },
});
