/**
 * Building blocks of the native guide article (GuideArticle.tsx). Long-form
 * text is 16 px with a 1.7 line height (Tajawal Arabic needs ≥ 1.6). Surfaces
 * follow the premium depth rules: one shadow-1 card per block, no border with a
 * shadow, dividers inside. The only amber on the screen is the safety callout.
 */

import { useState, type ReactNode } from 'react';
import { Linking, Pressable, StyleSheet, View } from 'react-native';
import { getT, useI18n } from '../i18n/I18nProvider';
import { Divider } from '../ui/Divider';
import { Icon } from '../ui/Icon';
import { Text } from '../ui/Text';
import { toast } from '../ui/Toast';
import { type IconName } from '../ui/iconMap';
import { elevation, useTheme } from '../ui/theme';
import type { FaqItem, GuideStep, MaintenanceGuide } from './content/types';
import { TECH_CHECKLIST_AR } from './content/hub';
import { useSessionChecklist } from './checklistSession';
import { useGuideNav } from './nav';

/** Long-form reading size (owner: body 16 / 1.6+). */
export const PROSE = { fontSize: 16, lineHeight: 27 } as const;

export async function openExternal(url: string): Promise<void> {
  try {
    await Linking.openURL(url);
  } catch {
    toast.error(getT()('common.guides.openFailed'));
  }
}

export function Paragraphs({ items, muted }: { items: string[]; muted?: boolean }) {
  return (
    <View style={styles.gap8}>
      {items.map((p, i) => (
        <Text key={i} variant="body" tone={muted ? 'muted' : 'default'} style={PROSE}>
          {p}
        </Text>
      ))}
    </View>
  );
}

/** Heading (16/700) with an optional leading icon. */
export function BlockTitle({ icon, children, tone }: { icon?: IconName; children: string; tone?: 'danger' | 'warning' }) {
  const theme = useTheme();
  const color = tone === 'danger' ? theme.colors.danger : tone === 'warning' ? theme.colors.warning : theme.colors.actionText;
  return (
    <View style={styles.titleRow}>
      {icon ? <Icon name={icon} size={20} color={color} /> : null}
      <Text variant="subheading" accessibilityRole="header" tone={tone ?? 'default'} style={styles.flex}>
        {children}
      </Text>
    </View>
  );
}

/** A shadow-1 card (layer 1). */
export function Block({ children, padded = true }: { children: ReactNode; padded?: boolean }) {
  const theme = useTheme();
  // Shadow outside, clipping inside (iOS drops the shadow of a clipped view) so pressed rows keep the corners.
  return (
    <View style={[{ backgroundColor: theme.colors.card, borderRadius: theme.radius.lg }, elevation(1)]}>
      <View style={[{ borderRadius: theme.radius.lg }, styles.clip, padded ? [styles.pad, styles.gap12] : null]}>{children}</View>
    </View>
  );
}

/** Safety first: amber surface, warning icon, every warning as its own line. */
export function SafetyCallout({ warnings }: { warnings: string[] }) {
  const theme = useTheme();
  const { t } = useI18n();
  if (!warnings.length) return null;
  return (
    <View
      accessibilityRole="summary"
      style={[styles.pad, styles.gap12, { backgroundColor: theme.colors.warningSoft, borderRadius: theme.radius.lg }]}
    >
      <BlockTitle icon="warning-outline" tone="warning">
        {t('common.guides.article.safety')}
      </BlockTitle>
      {warnings.map((w, i) => (
        <View key={i} style={styles.bulletRow}>
          <View style={[styles.dot, { backgroundColor: theme.colors.warning }]} />
          <Text variant="body" style={[PROSE, styles.flex]}>
            {w}
          </Text>
        </View>
      ))}
    </View>
  );
}

/** Stop conditions: the danger tone says «stop», not amber (amber is spent on safety). */
export function StopBlock({ items }: { items: string[] }) {
  const theme = useTheme();
  const { t } = useI18n();
  return (
    <View style={[styles.pad, styles.gap8, { backgroundColor: theme.colors.dangerSoft, borderRadius: theme.radius.lg }]}>
      <BlockTitle icon="alert-circle-outline" tone="danger">
        {t('common.guides.article.stop')}
      </BlockTitle>
      <Paragraphs items={items} />
    </View>
  );
}

export function BulletList({ items, ordered }: { items: string[]; ordered?: boolean }) {
  const theme = useTheme();
  return (
    <View style={styles.gap8}>
      {items.map((it, i) => (
        <View key={i} style={styles.bulletRow}>
          {ordered ? (
            <Text variant="bodyStrong" tone="link" tabular style={[PROSE, styles.ordinal]}>
              {`${i + 1}.`}
            </Text>
          ) : (
            <View style={[styles.dot, { backgroundColor: theme.colors.textMuted }]} />
          )}
          <Text variant="body" tone="muted" style={[PROSE, styles.flex]}>
            {it}
          </Text>
        </View>
      ))}
    </View>
  );
}

/** Numbered steps: number on actionSoft, heading 16/700, body paragraphs and an optional list. */
export function StepsList({ steps }: { steps: GuideStep[] }) {
  const theme = useTheme();
  const { t } = useI18n();
  return (
    <Block padded={false}>
      {steps.map((s, i) => (
        <View key={s.key}>
          {i > 0 ? <Divider /> : null}
          <View style={[styles.pad, styles.gap12]}>
            <View style={styles.titleRow}>
              <View style={[styles.stepNum, { backgroundColor: theme.colors.actionSoft, borderRadius: theme.radius.full }]}>
                <Text variant="label" tone="link" tabular accessibilityLabel={t('common.guides.article.stepLabel', { n: i + 1 })}>
                  {String(i + 1)}
                </Text>
              </View>
              <Text variant="subheading" accessibilityRole="header" style={styles.flex}>
                {s.titleAr ?? t(`common.guides.steps.${s.key}`)}
              </Text>
            </View>
            {s.body?.length ? <Paragraphs items={s.body} muted /> : null}
            {s.list ? (
              <View style={styles.gap8}>
                {s.list.intro ? <Paragraphs items={[s.list.intro]} muted /> : null}
                <BulletList items={s.list.items} ordered={s.list.ordered} />
              </View>
            ) : null}
          </View>
        </View>
      ))}
    </Block>
  );
}

/** «تذكير للفني»: tap to tick, kept for this app session (checklistSession.ts). */
export function TechChecklist({ slug }: { slug: string }) {
  const theme = useTheme();
  const c = theme.colors;
  const { t } = useI18n();
  const { done, toggle } = useSessionChecklist(slug);
  return (
    <Block padded={false}>
      <View style={[styles.padTop, styles.gap4, styles.headGap]}>
        <BlockTitle icon="clipboard-outline">{t('common.guides.article.checklistTitle')}</BlockTitle>
        <Text variant="caption" tone="muted">
          {t('common.guides.article.checklistNote')}
        </Text>
      </View>
      {TECH_CHECKLIST_AR.map((label, i) => {
        const on = done.has(i);
        return (
          <Pressable
            key={label}
            onPress={() => toggle(i)}
            accessibilityRole="checkbox"
            accessibilityState={{ checked: on }}
            accessibilityLabel={label}
            style={({ pressed }) => [styles.checkRow, { backgroundColor: pressed ? c.background : 'transparent' }]}
          >
            <Icon name={on ? 'checkbox' : 'square-outline'} size={24} color={on ? c.action : c.textMuted} />
            <Text variant="body" style={[styles.flex, on ? { color: c.textMuted } : null]}>
              {label}
            </Text>
          </Pressable>
        );
      })}
      <Text variant="caption" tone="muted" tabular accessibilityLiveRegion="polite" style={styles.padBottom}>
        {t('common.guides.article.checklistCount', { done: done.size, total: TECH_CHECKLIST_AR.length })}
      </Text>
    </Block>
  );
}

/** FAQ accordion: one row per question, answer shown on tap (instant, no motion needed). */
export function FaqList({ faq }: { faq: FaqItem[] }) {
  const { t } = useI18n();
  const theme = useTheme();
  const [open, setOpen] = useState<number | null>(null);
  if (!faq.length) return null;
  return (
    <View style={styles.gap12}>
      <BlockTitle>{t('common.guides.article.faqTitle')}</BlockTitle>
      <Block padded={false}>
        {faq.map((f, i) => {
          const isOpen = open === i;
          return (
            <View key={i}>
              {i > 0 ? <Divider /> : null}
              <Pressable
                onPress={() => setOpen(isOpen ? null : i)}
                accessibilityRole="button"
                accessibilityState={{ expanded: isOpen }}
                accessibilityHint={isOpen ? t('common.guides.article.collapse') : t('common.guides.article.expand')}
                style={({ pressed }) => [styles.faqRow, { backgroundColor: pressed ? theme.colors.background : 'transparent' }]}
              >
                <Text variant="bodyStrong" style={styles.flex}>
                  {f.q}
                </Text>
                <Icon name={isOpen ? 'chevron-up' : 'chevron-down'} size={20} color={theme.colors.textMuted} />
              </Pressable>
              {isOpen ? (
                <View style={styles.faqAnswer}>
                  <Paragraphs items={[f.a]} muted />
                </View>
              ) : null}
            </View>
          );
        })}
      </Block>
    </View>
  );
}

/** «قطع ذات صلة»: store searches for the guide's part keywords (no call here; the store screen searches). */
export function RelatedParts({ terms }: { terms: string[] }) {
  const { t } = useI18n();
  const theme = useTheme();
  const c = theme.colors;
  const { searchPart } = useGuideNav();
  if (!terms.length || !searchPart) return null;
  return (
    <View style={styles.gap12}>
      <BlockTitle icon="storefront-outline">{t('common.guides.article.partsTitle')}</BlockTitle>
      <Text variant="caption" tone="muted">
        {t('common.guides.article.partsNote')}
      </Text>
      <View style={styles.wrap}>
        {terms.map((term) => (
          <Pressable
            key={term}
            onPress={() => searchPart(term)}
            accessibilityRole="button"
            accessibilityLabel={t('common.guides.article.partsSearch', { term })}
            style={({ pressed }) => [
              styles.partChip,
              { backgroundColor: pressed ? c.actionSoft : c.card, borderColor: c.border, borderRadius: theme.radius.md },
            ]}
          >
            <Icon name="search" size={20} color={c.actionText} />
            <Text variant="label" tone="link" numberOfLines={1}>
              {term}
            </Text>
          </Pressable>
        ))}
      </View>
    </View>
  );
}

/** References with their scope; each opens in the browser. */
export function SourcesList({ sources }: { sources: MaintenanceGuide['sources'] }) {
  const { t } = useI18n();
  const theme = useTheme();
  return (
    <View style={styles.gap12}>
      <BlockTitle icon="book-outline">{t('common.guides.article.sourcesTitle')}</BlockTitle>
      <Text variant="caption" tone="muted">
        {t('common.guides.article.sourcesNote')}
      </Text>
      <Block padded={false}>
        {sources.map((s, i) => (
          <View key={s.url}>
            {i > 0 ? <Divider /> : null}
            <Pressable
              onPress={() => void openExternal(s.url)}
              accessibilityRole="link"
              accessibilityLabel={t('common.guides.article.openSource', { title: s.title })}
              style={({ pressed }) => [styles.sourceRow, { backgroundColor: pressed ? theme.colors.background : 'transparent' }]}
            >
              <View style={[styles.flex, styles.gap4]}>
                <Text variant="label" tone="link">
                  {s.title}
                </Text>
                <Text variant="caption" tone="muted">
                  {s.scope}
                </Text>
              </View>
              <Icon name="open-outline" size={20} color={theme.colors.textMuted} />
            </Pressable>
          </View>
        ))}
      </Block>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  clip: { overflow: 'hidden' },
  gap4: { gap: 4 },
  gap8: { gap: 8 },
  gap12: { gap: 12 },
  pad: { padding: 16 },
  padTop: { paddingHorizontal: 16, paddingTop: 16 },
  padBottom: { paddingHorizontal: 16, paddingTop: 8, paddingBottom: 16 },
  headGap: { paddingBottom: 8 },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  bulletRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 12 },
  dot: { width: 6, height: 6, borderRadius: 3, marginTop: 12 },
  ordinal: { minWidth: 20 },
  stepNum: { width: 32, height: 32, alignItems: 'center', justifyContent: 'center' },
  checkRow: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 48, paddingHorizontal: 16, paddingVertical: 8 },
  faqRow: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 56, paddingHorizontal: 16, paddingVertical: 12 },
  faqAnswer: { paddingHorizontal: 16, paddingBottom: 16 },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  partChip: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 44, paddingHorizontal: 12, borderWidth: 1 },
  sourceRow: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 56, paddingHorizontal: 16, paddingVertical: 12 },
});
