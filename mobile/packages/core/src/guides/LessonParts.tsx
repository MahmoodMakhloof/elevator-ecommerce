/**
 * The tabs of a lesson, each tied to the model above it: the idea and its movement, the pieces, the faults with their
 * reasons, the checks, and a few «what if» questions. Native twins of frontend-client/components/guides/lesson.
 */
import { useState } from 'react';
import { I18nManager, Pressable, StyleSheet, View } from 'react-native';
import { useI18n } from '../i18n/I18nProvider';
import { Divider } from '../ui/Divider';
import { Icon } from '../ui/Icon';
import type { IconName } from '../ui/iconMap';
import { Text } from '../ui/Text';
import { useTheme } from '../ui/theme';
import { Block, PROSE, openExternal } from './ArticleParts';
import { BuyParts } from './BuyParts';
import { useSessionChecklist } from './checklistSession';
import { VALUE_SOURCES, type GuideLesson, type LessonFault, type LessonQuestion, type LessonValue, type ModelItem } from './content/lesson-types';
import type { Stage } from './stage/useStage';

/** A round number: quiet, in force (blue), or done (a check mark). */
export function Dot({ n, on, done }: { n: number; on?: boolean; done?: boolean }) {
  const c = useTheme().colors;
  const full = on || done;
  return (
    <View style={[styles.dot, { backgroundColor: full ? c.action : c.muted }]}>
      {done ? (
        <Icon name="checkmark" size={16} color={c.onAction} />
      ) : (
        <Text variant="label" tabular style={{ color: full ? c.onAction : c.text, fontWeight: '700' }}>
          {String(n)}
        </Text>
      )}
    </View>
  );
}

/** A text button with an icon, 44 high. */
export function LinkButton({ icon, label, onPress }: { icon: IconName; label: string; onPress: () => void }) {
  const c = useTheme().colors;
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={label} hitSlop={4} style={({ pressed }) => [styles.link, { opacity: pressed ? 0.6 : 1 }]}>
      <Icon name={icon} size={20} color={c.actionText} />
      <Text variant="label" tone="link" style={styles.shrink}>
        {label}
      </Text>
    </Pressable>
  );
}

export function Works({ lesson, stage }: { lesson: Pick<GuideLesson, 'ideaAr' | 'likeAr' | 'model'>; stage: Stage }) {
  const theme = useTheme();
  const c = theme.colors;
  const { t } = useI18n();
  const motion = lesson.model.motion;
  const run = stage.run && stage.run.clip === motion?.clip ? stage.run : null;
  return (
    <View style={styles.gap20}>
      <Text variant="body" style={styles.idea}>
        {lesson.ideaAr}
      </Text>
      <View style={[styles.like, { backgroundColor: c.actionSoft, borderRadius: theme.radius.md }]}>
        <Icon name="sparkles-outline" size={20} color={c.actionText} style={styles.top4} />
        <Text variant="body" style={[PROSE, styles.flex]}>
          <Text variant="body" style={[PROSE, styles.bold]}>
            {t('common.guides.lesson.like')}{' '}
          </Text>
          {lesson.likeAr}
        </Text>
      </View>
      {motion ? (
        <View>
          <View style={styles.between}>
            <Text variant="subheading" accessibilityRole="header">
              {t('common.guides.lesson.steps')}
            </Text>
            {stage.there ? <LinkButton icon={run?.on ? 'pause' : 'play'} label={run?.on ? t('common.guides.lesson.pause') : motion.labelAr} onPress={stage.toggle} /> : null}
          </View>
          <View style={styles.top8}>
            {motion.steps.map((s, i) => {
              const on = run?.step === i;
              const past = !!run && run.step > i;
              return (
                <Pressable
                  key={s.t}
                  onPress={() => stage.goStep(i)}
                  accessibilityRole="button"
                  accessibilityState={{ selected: on }}
                  accessibilityLabel={`${i + 1}. ${s.titleAr}. ${s.textAr}`}
                  style={({ pressed }) => [styles.step, { borderRadius: theme.radius.md, backgroundColor: on ? c.actionSoft : pressed ? c.muted : 'transparent' }]}
                >
                  <View style={styles.rail}>
                    <Dot n={i + 1} on={on || past} />
                    {i < motion.steps.length - 1 ? <View style={[styles.thread, { backgroundColor: past ? c.action : c.border }]} /> : null}
                  </View>
                  <View style={[styles.flex, styles.gap4, styles.stepText]}>
                    <Text variant="subheading">{s.titleAr}</Text>
                    <Text variant="body" tone="muted" style={PROSE}>
                      {s.textAr}
                    </Text>
                  </View>
                </Pressable>
              );
            })}
          </View>
          {motion.noteAr ? (
            <Text variant="caption" tone="muted" style={styles.top8}>
              {motion.noteAr}
            </Text>
          ) : null}
        </View>
      ) : (
        <Text variant="caption" tone="muted">
          {t('common.guides.lesson.tapNumber')}
        </Text>
      )}
    </View>
  );
}

const mark = I18nManager.isRTL ? '\u200f' : '';

export function Pieces({ items, stage, note }: { items: ModelItem[]; stage: Stage; note?: string }) {
  const c = useTheme().colors;
  const { t } = useI18n();
  return (
    <View style={styles.gap12}>
      {note ? (
        <Text variant="caption" tone="muted">
          {note}
        </Text>
      ) : null}
      <Block padded={false}>
        {items.map((it, i) => {
          const on = stage.picked === it.key;
          return (
            <View key={it.key}>
              {i > 0 ? <Divider /> : null}
              <Pressable
                onPress={() => stage.pick(it.key)}
                accessibilityRole="button"
                accessibilityState={{ expanded: on, selected: on }}
                accessibilityLabel={`${i + 1}. ${it.nameAr}`}
                style={({ pressed }) => [styles.row, on ? styles.topAlign : null, { backgroundColor: on ? c.actionSoft : pressed ? c.background : 'transparent' }]}
              >
                <Dot n={i + 1} on={on} />
                <View style={styles.flex}>
                  <Text variant="subheading">
                    {it.nameAr}
                    {it.tradeAr ? <Text variant="caption" tone="muted">{` (${it.tradeAr})`}</Text> : null}
                  </Text>
                  {on ? (
                    <View style={[styles.gap8, styles.top4]}>
                      <Text variant="body" style={PROSE}>
                        {it.roleAr}
                      </Text>
                      {it.checkAr ? (
                        <Text variant="body" style={PROSE}>
                          <Text variant="body" tone="link" style={[PROSE, styles.bold]}>
                            {t('common.guides.lesson.look')}{' '}
                          </Text>
                          {it.checkAr}
                        </Text>
                      ) : null}
                      <Text variant="small" tone="muted">
                        {/* Starts with a mark, so a line of Latin letters keeps to the Arabic side. */}
                        {`${mark}${it.nameEn}`}
                      </Text>
                    </View>
                  ) : (
                    <Text variant="caption" tone="muted" numberOfLines={1}>
                      {it.roleAr}
                    </Text>
                  )}
                </View>
                <Icon name={on ? 'chevron-up' : 'chevron-down'} size={20} color={c.textMuted} />
              </Pressable>
            </View>
          );
        })}
      </Block>
    </View>
  );
}

const REASONS = [
  ['whyAr', 'why'],
  ['proveAr', 'prove'],
  ['fixAr', 'fix'],
] as const;

export function Faults({ faults, stage }: { faults: LessonFault[]; stage: Stage }) {
  const c = useTheme().colors;
  const { t } = useI18n();
  const [open, setOpen] = useState<number | null>(null);
  return (
    <View style={styles.gap12}>
      <Text variant="caption" tone="muted">
        {t('common.guides.lesson.faultsNote')}
      </Text>
      {faults.map((f, i) => {
        const on = open === i;
        return (
          <Block key={f.seeAr} padded={false}>
            <Pressable
              onPress={() => {
                setOpen(on ? null : i);
                if (!on) stage.show(f.show);
              }}
              accessibilityRole="button"
              accessibilityState={{ expanded: on }}
              accessibilityLabel={f.seeAr}
              style={({ pressed }) => [styles.row, { backgroundColor: pressed ? c.background : 'transparent' }]}
            >
              <Text variant="subheading" style={styles.flex}>
                {f.seeAr}
              </Text>
              <Icon name={on ? 'chevron-up' : 'chevron-down'} size={20} color={c.textMuted} />
            </Pressable>
            {on ? (
              <View style={[styles.under, styles.gap12]}>
                {REASONS.map(([k, label]) => (
                  <View key={k} style={styles.gap4}>
                    <Text variant="label" tone="link" style={styles.bold}>
                      {t(`common.guides.lesson.${label}`)}
                    </Text>
                    <Text variant="body" style={PROSE}>
                      {f[k]}
                    </Text>
                  </View>
                ))}
                {f.show ? <LinkButton icon="eye-outline" label={f.show.clip ? t('common.guides.lesson.replay') : t('common.guides.lesson.point')} onPress={() => stage.show(f.show)} /> : null}
                <BuyParts wants={f.buy} />
              </View>
            ) : null}
          </Block>
        );
      })}
    </View>
  );
}

/** The order of checks: ticks stay for this app session, so a visit can be left and picked up again. */
export function Checks({ slug, steps, values, safety }: { slug: string; steps: string[]; values?: LessonValue[]; safety: string[] }) {
  const theme = useTheme();
  const c = theme.colors;
  const { t } = useI18n();
  const { done, toggle } = useSessionChecklist(`path:${slug}`);
  const [more, setMore] = useState(false);
  return (
    <View style={styles.gap20}>
      <Pressable
        onPress={() => setMore(!more)}
        accessibilityRole="button"
        accessibilityState={{ expanded: more }}
        accessibilityLabel={t('common.guides.lesson.isolate')}
        style={[styles.like, { backgroundColor: c.warningSoft, borderRadius: theme.radius.md }]}
      >
        <Icon name="warning-outline" size={20} color={c.warning} style={styles.top4} />
        <View style={[styles.flex, styles.gap8]}>
          <Text variant="bodyStrong" style={{ fontWeight: '700' }}>
            {t('common.guides.lesson.isolate')}
          </Text>
          {more
            ? safety.map((s) => (
                <Text key={s} variant="caption" style={{ color: c.text }}>
                  {s}
                </Text>
              ))
            : null}
        </View>
        <Icon name={more ? 'chevron-up' : 'chevron-down'} size={20} color={c.warning} />
      </Pressable>

      <View style={styles.gap8}>
        <View style={styles.between}>
          <Text variant="subheading" accessibilityRole="header">
            {t('common.guides.lesson.order')}
          </Text>
          <Text variant="label" tone="muted" tabular accessibilityLiveRegion="polite">
            {t('common.guides.tech.visitCount', { done: done.size, total: steps.length })}
          </Text>
        </View>
        <Block padded={false}>
          {steps.map((s, i) => {
            const on = done.has(i);
            return (
              <View key={s}>
                {i > 0 ? <Divider /> : null}
                <Pressable
                  onPress={() => toggle(i)}
                  accessibilityRole="checkbox"
                  accessibilityState={{ checked: on }}
                  accessibilityLabel={s}
                  style={({ pressed }) => [styles.row, styles.topAlign, { backgroundColor: pressed ? c.background : 'transparent' }]}
                >
                  <Dot n={i + 1} done={on} />
                  <Text variant="body" tone={on ? 'muted' : 'default'} style={[PROSE, styles.flex]}>
                    {s}
                  </Text>
                </Pressable>
              </View>
            );
          })}
        </Block>
      </View>

      {values?.length ? (
        <View style={styles.gap8}>
          <Text variant="subheading" accessibilityRole="header">
            {t('common.guides.lesson.values')}
          </Text>
          <Block padded={false}>
            {values.map((v, i) => (
              <View key={v.nameAr}>
                {i > 0 ? <Divider /> : null}
                <View style={[styles.value, styles.gap4]}>
                  <Text variant="caption" tone="muted">
                    {v.nameAr}
                  </Text>
                  <Text variant="subheading">{v.valueAr}</Text>
                  <Text variant="caption" style={{ color: c.text }}>
                    {v.whyAr}
                  </Text>
                  <Pressable onPress={() => void openExternal(VALUE_SOURCES[v.source].url)} accessibilityRole="link" accessibilityLabel={t('common.guides.article.openSource', { title: VALUE_SOURCES[v.source].title })} hitSlop={8}>
                    <Text variant="small" tone="link">
                      {VALUE_SOURCES[v.source].title}
                    </Text>
                  </Pressable>
                </View>
              </View>
            ))}
          </Block>
          <Text variant="caption" tone="muted">
            {t('common.guides.lesson.valuesNote')}
          </Text>
        </View>
      ) : null}
    </View>
  );
}

export function Quiz({ questions, stage }: { questions: LessonQuestion[]; stage: Stage }) {
  const theme = useTheme();
  const c = theme.colors;
  const { t } = useI18n();
  const [given, setGiven] = useState<Record<number, number>>({});
  const right = questions.filter((q, i) => given[i] === q.answer).length;
  return (
    <View style={styles.gap16}>
      <Text variant="caption" tone="muted">
        {t('common.guides.lesson.quizNote')}
      </Text>
      {questions.map((q, i) => {
        const mine = given[i];
        const done = mine !== undefined;
        return (
          <Block key={q.askAr}>
            <Text variant="subheading" accessibilityRole="header">
              {q.askAr}
            </Text>
            <View style={styles.gap8}>
              {q.options.map((o, k) => {
                const good = done && k === q.answer;
                const bad = done && k === mine && !good;
                return (
                  <Pressable
                    key={o}
                    disabled={done}
                    onPress={() => {
                      setGiven((g) => ({ ...g, [i]: k }));
                      stage.show(q.show);
                    }}
                    accessibilityRole="radio"
                    accessibilityState={{ checked: mine === k, disabled: done }}
                    accessibilityLabel={good ? `${o}. ${t('common.guides.lesson.rightAnswer')}` : o}
                    style={({ pressed }) => [
                      styles.option,
                      {
                        borderRadius: theme.radius.md,
                        borderColor: good ? c.success : bad ? c.danger : pressed ? c.action : c.borderStrong,
                        backgroundColor: good ? c.successSoft : bad ? c.dangerSoft : pressed ? c.actionSoft : 'transparent',
                      },
                    ]}
                  >
                    <Text variant="body" tone={done && !good && !bad ? 'muted' : 'default'} style={[styles.flex, good ? styles.bold : null]}>
                      {o}
                    </Text>
                    {good ? <Icon name="checkmark" size={20} color={c.success} /> : bad ? <Icon name="close" size={20} color={c.danger} /> : null}
                  </Pressable>
                );
              })}
            </View>
            {done ? (
              <View style={styles.gap4} accessibilityLiveRegion="polite">
                <Text variant="body" style={PROSE}>
                  <Text variant="body" style={[PROSE, styles.bold]}>
                    {mine === q.answer ? t('common.guides.lesson.correct') : t('common.guides.lesson.reason')}{' '}
                  </Text>
                  {q.whyAr}
                </Text>
                {q.show ? <LinkButton icon="eye-outline" label={t('common.guides.lesson.seeIt')} onPress={() => stage.show(q.show)} /> : null}
              </View>
            ) : null}
          </Block>
        );
      })}
      {Object.keys(given).length === questions.length ? (
        <View style={[styles.between, styles.score, { backgroundColor: c.actionSoft, borderRadius: theme.radius.md }]}>
          <Text variant="subheading" tabular>
            {t('common.guides.lesson.score', { good: right, total: questions.length })}
          </Text>
          <LinkButton icon="refresh" label={t('common.guides.lesson.again')} onPress={() => setGiven({})} />
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  shrink: { flexShrink: 1 },
  bold: { fontWeight: '700' },
  gap4: { gap: 4 },
  gap8: { gap: 8 },
  gap12: { gap: 12 },
  gap16: { gap: 16 },
  gap20: { gap: 20 },
  top4: { marginTop: 4 },
  top8: { marginTop: 8 },
  topAlign: { alignItems: 'flex-start' },
  idea: { fontSize: 17, lineHeight: 30 },
  like: { flexDirection: 'row', gap: 12, paddingHorizontal: 16, paddingVertical: 12 },
  between: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  link: { minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 8 },
  dot: { width: 28, height: 28, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  step: { flexDirection: 'row', gap: 12, paddingHorizontal: 8, paddingTop: 8 },
  stepText: { paddingBottom: 12 },
  rail: { alignItems: 'center' },
  thread: { flex: 1, width: 2, minHeight: 16, marginTop: 4 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 56, paddingHorizontal: 16, paddingVertical: 12 },
  under: { paddingHorizontal: 16, paddingBottom: 16 },
  value: { paddingHorizontal: 16, paddingVertical: 12 },
  option: { minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: 12, borderWidth: 1.5, paddingHorizontal: 16, paddingVertical: 10 },
  score: { paddingHorizontal: 16, paddingVertical: 4 },
});
