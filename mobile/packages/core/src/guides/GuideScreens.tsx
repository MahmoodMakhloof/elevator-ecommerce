/**
 * The guide's screens. In each of them the model stays at the top while what is read moves under it:
 *  - LessonScreen: one part, in tabs (how it works, its pieces, its faults, the checks, questions, more);
 *  - SafetyScreen: the safety chain on the whole lift, with its drill;
 *  - SymptomScreen: from a complaint to its cause, one question at a time;
 *  - VisitScreen: the maintenance visit, place by place;
 *  - PlainScreen: the owners' pages, which are text.
 */
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { Pressable, ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useI18n } from '../i18n/I18nProvider';
import { Button } from '../ui/Button';
import { Icon } from '../ui/Icon';
import { Text } from '../ui/Text';
import { useTheme } from '../ui/theme';
import { Block, BulletList, PROSE, Paragraphs } from './ArticleParts';
import { BuyParts } from './BuyParts';
import { ChainDrill } from './ChainDrill';
import { useSessionChecklist } from './checklistSession';
import { GUIDE_ENTRAPMENT_SLUG, TRAPPED_NOW } from './content/hub';
import type { GuideLesson } from './content/lesson-types';
import { ELEVATOR_MODEL, SAFETY_LESSON } from './content/lessons';
import { VISIT_PLACES } from './content/places';
import { VISIT_CHECKLIST, techPath, type VisitGroup } from './content/tech';
import type { SymptomTree, TreeEnd, TreeStep } from './content/trees';
import type { MaintenanceGuide } from './content/types';
import { GuideEnd, GuideMore, Steps } from './GuideMore';
import { GuideTabs, type GuideTab } from './GuideTabs';
import { shortName } from './guideNames';
import { Checks, Dot, Faults, LinkButton, Pieces, Quiz, Works } from './LessonParts';
import { useGuideNav } from './nav';
import type { Pin } from './stage/protocol';
import { StageView } from './stage/StageView';
import { useStage, type Stage } from './stage/useStage';

/** The whole lift stands upright in its picture. */
export const LIFT_ASPECT = 3 / 4;

/** Room for the model that still leaves most of the screen to read in. */
function useStageHeight(share = 0.36): number {
  const { width, height } = useWindowDimensions();
  return Math.round(Math.min(width * 0.75, height * share, 420));
}

const pinsOf = (lesson: GuideLesson): Pin[] => lesson.model.items.map((it, i) => ({ key: it.key, label: it.nameAr, n: i + 1 }));

/** In full screen the lists are out of sight: the piece in hand, or the moment of the movement. */
export function StageCaption({ stage }: { stage: Stage }) {
  const { t } = useI18n();
  const piece = stage.model.items.find((i) => i.key === stage.picked);
  const step = stage.run && stage.run.step >= 0 ? stage.model.motion?.steps[stage.run.step] : undefined;
  return (
    <View accessibilityLiveRegion="polite">
      <Text variant="subheading">{piece?.nameAr ?? step?.titleAr ?? t('common.guides.stage.hint')}</Text>
      {piece || step ? (
        <Text variant="caption" style={PROSE}>
          {piece?.roleAr ?? step?.textAr}
        </Text>
      ) : null}
    </View>
  );
}

/** Tabs whose content stays where it was left; a tab is built the first time it is opened. */
function TabbedBody<K extends string>({ tabs, value, onChange, children }: { tabs: GuideTab<K>[]; value: K; onChange: (k: K) => void; children: (k: K) => ReactNode }) {
  const insets = useSafeAreaInsets();
  const [seen, setSeen] = useState<ReadonlySet<K>>(new Set([value]));
  useEffect(() => setSeen((s) => (s.has(value) ? s : new Set(s).add(value))), [value]);
  return (
    <View style={styles.flex}>
      <GuideTabs tabs={tabs} value={value} onChange={onChange} />
      {tabs.map((x) =>
        seen.has(x.key) || x.key === value ? (
          <ScrollView key={x.key} style={[styles.flex, x.key === value ? null : styles.away]} contentContainerStyle={[styles.content, { paddingBottom: 24 + insets.bottom }]}>
            {children(x.key)}
          </ScrollView>
        ) : null,
      )}
    </View>
  );
}

const LESSON_TABS = ['work', 'parts', 'faults', 'check', 'quiz', 'more'] as const;
type LessonTab = (typeof LESSON_TABS)[number];

export function LessonScreen({ guide, lesson, start }: { guide: MaintenanceGuide; lesson: GuideLesson; start?: string }) {
  const { t } = useI18n();
  const stage = useStage(lesson.model);
  const height = useStageHeight();
  const [tab, setTab] = useState<LessonTab>(LESSON_TABS.find((k) => k === start) ?? 'work');
  const pins = useMemo(() => pinsOf(lesson), [lesson]);
  /** Each tab starts from a clean model; the pieces are easier to tell apart when they stand apart. */
  const change = (k: LessonTab) => {
    setTab(k);
    stage.reset();
    if (k === 'parts') stage.spread(true);
  };
  return (
    <View style={styles.flex}>
      <StageView stage={stage} height={height} pins={pins} caption={() => <StageCaption stage={stage} />} />
      <TabbedBody tabs={LESSON_TABS.map((key) => ({ key, label: t(`common.guides.tabs.${key}`) }))} value={tab} onChange={change}>
        {(k) => (
          <>
            {k === 'work' ? <Works lesson={lesson} stage={stage} /> : null}
            {k === 'parts' ? <Pieces items={lesson.model.items} stage={stage} /> : null}
            {k === 'faults' ? <Faults faults={lesson.faults} stage={stage} /> : null}
            {k === 'check' ? <Checks slug={guide.slug} steps={techPath(guide.slug)} values={lesson.values} safety={guide.safetyWarnings} /> : null}
            {k === 'quiz' ? <Quiz questions={lesson.quiz} stage={stage} /> : null}
            {k === 'more' ? <GuideMore guide={guide} /> : null}
            {/* An open fault has its own parts. */}
            <GuideEnd guide={guide} parts={k !== 'faults'} />
          </>
        )}
      </TabbedBody>
    </View>
  );
}

const SAFETY_TABS = ['work', 'points', 'drill', 'faults', 'check', 'quiz', 'more'] as const;
type SafetyTab = (typeof SAFETY_TABS)[number];

export function SafetyScreen({ guide, start }: { guide: MaintenanceGuide; start?: string }) {
  const { t } = useI18n();
  const lesson = SAFETY_LESSON;
  const stage = useStage(lesson.model, { tap: (node) => node && pins.some((p) => p.key === node) && stage.pick(node) });
  const height = useStageHeight();
  const [tab, setTab] = useState<SafetyTab>(SAFETY_TABS.find((k) => k === start) ?? 'work');
  const pins = useMemo(() => pinsOf(lesson), [lesson]);
  const shown = tab === 'points';
  // The numbers stand on the lift only while its points are being read.
  const { there, pins: sendPins } = stage;
  useEffect(() => {
    if (there) sendPins(shown ? pins : []);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- sendPins changes with every report of the page
  }, [there, shown, pins]);
  const change = (k: SafetyTab) => {
    setTab(k);
    stage.reset();
  };
  return (
    <View style={styles.flex}>
      <StageView stage={stage} height={height} aspect={LIFT_ASPECT} pins={shown ? pins : []} caption={() => <StageCaption stage={stage} />} />
      <TabbedBody tabs={SAFETY_TABS.map((key) => ({ key, label: t(`common.guides.tabs.${key}`) }))} value={tab} onChange={change}>
        {(k) => (
          <>
            {k === 'work' ? <Works lesson={lesson} stage={stage} /> : null}
            {k === 'points' ? <Pieces items={lesson.model.items} stage={stage} note={t('common.guides.chain.orderNote')} /> : null}
            {k === 'drill' ? <ChainDrill stage={stage} /> : null}
            {k === 'faults' ? <Faults faults={lesson.faults} stage={stage} /> : null}
            {k === 'check' ? <Checks slug={guide.slug} steps={techPath(guide.slug)} safety={guide.safetyWarnings} /> : null}
            {k === 'quiz' ? <Quiz questions={lesson.quiz} stage={stage} /> : null}
            {k === 'more' ? <GuideMore guide={guide} /> : null}
            {k === 'drill' ? null : <GuideEnd guide={guide} parts={k !== 'faults'} />}
          </>
        )}
      </TabbedBody>
    </View>
  );
}

/** Before any question about the lift: a rider may be reading this from inside it. */
function TrappedNow() {
  const theme = useTheme();
  const c = theme.colors;
  return (
    <View style={[styles.trapped, { backgroundColor: c.dangerSoft, borderRadius: theme.radius.lg }]}>
      <View style={styles.row}>
        <Icon name="warning-outline" size={20} color={c.danger} />
        <Text variant="subheading" tone="danger" accessibilityRole="header" style={styles.flex}>
          {TRAPPED_NOW.titleAr}
        </Text>
      </View>
      <BulletList items={TRAPPED_NOW.stepsAr} ordered />
    </View>
  );
}

export function SymptomScreen({ guide, tree }: { guide: MaintenanceGuide; tree: SymptomTree }) {
  const theme = useTheme();
  const c = theme.colors;
  const { t } = useI18n();
  const nav = useGuideNav();
  const insets = useSafeAreaInsets();
  const stage = useStage(ELEVATOR_MODEL);
  const height = useStageHeight(0.32);
  const [trail, setTrail] = useState<{ id: string; yes: boolean }[]>([]);
  const byId = useMemo(() => new Map<string, TreeStep | TreeEnd>([...tree.steps, ...tree.ends].map((x) => [x.id, x])), [tree]);
  const last = trail[trail.length - 1];
  const here = (last ? byId.get((byId.get(last.id) as TreeStep)[last.yes ? 'yes' : 'no']) : byId.get(tree.start)) as TreeStep | TreeEnd;
  const step = 'askAr' in here ? here : null;
  const end = step ? null : (here as TreeEnd);
  const go = (next: { id: string; yes: boolean }[]) => {
    setTrail(next);
    const to = next[next.length - 1];
    if (!to) return stage.reset();
    const x = byId.get((byId.get(to.id) as TreeStep)[to.yes ? 'yes' : 'no']);
    if (x) stage.visit(x.place ?? null, x.nodes ?? null);
  };
  return (
    <View style={styles.flex}>
      <StageView stage={stage} height={height} aspect={LIFT_ASPECT} />
      <ScrollView style={styles.flex} contentContainerStyle={[styles.content, { paddingBottom: 24 + insets.bottom }]}>
        {guide.slug === GUIDE_ENTRAPMENT_SLUG ? <TrappedNow /> : null}
        <Block>
          {step ? (
            <View style={styles.gap8} accessibilityLiveRegion="polite">
              <Text variant="label" tone="link" tabular>
                {t('common.guides.tree.question', { n: trail.length + 1 })}
              </Text>
              <Text variant="heading" accessibilityRole="header">
                {step.askAr}
              </Text>
              <Text variant="body" style={PROSE}>
                {step.howAr}
              </Text>
              <Text variant="caption" tone="muted">
                <Text variant="caption" tone="muted" style={styles.bold}>
                  {t('common.guides.tree.why')}{' '}
                </Text>
                {step.whyAr}
              </Text>
              <View style={[styles.pair, styles.top8]}>
                {([['yes', true], ['no', false]] as const).map(([k, yes]) => (
                  <Button key={k} label={t(`common.guides.tree.${k}`)} variant="outline" size="lg" style={styles.flex} onPress={() => go([...trail, { id: step.id, yes }])} />
                ))}
              </View>
            </View>
          ) : end ? (
            <View style={styles.gap8} accessibilityLiveRegion="polite">
              <View style={styles.row}>
                {end.stop ? <Icon name="warning-outline" size={20} color={c.danger} /> : null}
                <Text variant="label" tone={end.stop ? 'danger' : 'link'}>
                  {end.stop ? t('common.guides.tree.stop') : t('common.guides.tree.found')}
                </Text>
              </View>
              <Text variant="heading" accessibilityRole="header">
                {end.titleAr}
              </Text>
              <Text variant="body" style={PROSE}>
                {end.textAr}
              </Text>
              {end.slug || end.to ? (
                <Button
                  style={styles.top8}
                  fullWidth
                  size="lg"
                  label={end.to ? t('common.guides.tree.openCodes') : t('common.guides.tree.openGuide', { name: shortName(end.slug ?? '') })}
                  onPress={() => (end.to ? nav.openFaults() : end.slug && nav.openGuide(end.slug, 'faults'))}
                />
              ) : null}
              {end.buy?.length ? (
                <View key={end.id} style={styles.top8}>
                  <BuyParts wants={end.buy} />
                </View>
              ) : null}
            </View>
          ) : null}
          {trail.length ? (
            <View style={styles.pair}>
              <LinkButton icon="arrow-undo-outline" label={t('common.guides.tree.back')} onPress={() => go(trail.slice(0, -1))} />
              <LinkButton icon="refresh" label={t('common.guides.tree.restart')} onPress={() => go([])} />
            </View>
          ) : null}
        </Block>
        {trail.length ? (
          <View style={styles.gap8}>
            {trail.map((x, i) => (
              <Pressable key={x.id} onPress={() => go(trail.slice(0, i))} accessibilityRole="button" accessibilityLabel={`${(byId.get(x.id) as TreeStep).askAr} ${t(`common.guides.tree.${x.yes ? 'yes' : 'no'}`)}`} style={styles.answer}>
                <Text variant="caption" tone="muted" style={styles.flex}>
                  {(byId.get(x.id) as TreeStep).askAr}
                </Text>
                <Text variant="label" tone="link" style={styles.bold}>
                  {t(`common.guides.tree.${x.yes ? 'yes' : 'no'}`)}
                </Text>
              </Pressable>
            ))}
          </View>
        ) : null}
        <GuideMore guide={guide} tree={tree} />
        <GuideEnd guide={guide} />
      </ScrollView>
    </View>
  );
}

export function VisitScreen({ guide }: { guide: MaintenanceGuide }) {
  const insets = useSafeAreaInsets();
  const stage = useStage(ELEVATOR_MODEL);
  const height = useStageHeight(0.32);
  const [open, setOpen] = useState(0);
  const go = (i: number) => {
    setOpen(i);
    const at = VISIT_CHECKLIST[i] ? VISIT_PLACES[VISIT_CHECKLIST[i].key] : undefined;
    if (at) stage.visit(at.place);
    else stage.reset();
  };
  return (
    <View style={styles.flex}>
      <StageView stage={stage} height={height} aspect={LIFT_ASPECT} />
      <ScrollView style={styles.flex} contentContainerStyle={[styles.content, { paddingBottom: 24 + insets.bottom }]}>
        <View style={styles.gap12}>
          {VISIT_CHECKLIST.map((g, i) => (
            <VisitPlace key={g.key} group={g} n={i + 1} open={open === i} stage={stage} next={VISIT_CHECKLIST[i + 1]?.titleAr} onToggle={() => (open === i ? setOpen(-1) : go(i))} onNext={() => go(i + 1)} />
          ))}
        </View>
        <GuideMore guide={guide} />
        <GuideEnd guide={guide} />
      </ScrollView>
    </View>
  );
}

/** Ticks stay for this app session, so the list survives a call or another screen. */
function VisitPlace({ group, n, open, stage, next, onToggle, onNext }: { group: VisitGroup; n: number; open: boolean; stage: Stage; next?: string; onToggle: () => void; onNext: () => void }) {
  const c = useTheme().colors;
  const { t } = useI18n();
  const { done, toggle } = useSessionChecklist(`visit:${group.key}`);
  const nodes = VISIT_PLACES[group.key]?.nodes;
  return (
    <Block padded={false}>
      <Pressable onPress={onToggle} accessibilityRole="button" accessibilityState={{ expanded: open }} accessibilityLabel={group.titleAr} style={({ pressed }) => [styles.placeHead, { backgroundColor: pressed ? c.background : 'transparent' }]}>
        <Dot n={n} on={open} done={done.size === group.items.length} />
        <View style={styles.flex}>
          <Text variant="subheading">{group.titleAr}</Text>
          <Text variant="small" tone="muted">
            {group.whereAr}
          </Text>
        </View>
        <Text variant="label" tone="muted" tabular accessibilityLiveRegion="polite">
          {t('common.guides.tech.visitCount', { done: done.size, total: group.items.length })}
        </Text>
        <Icon name={open ? 'chevron-up' : 'chevron-down'} size={20} color={c.textMuted} />
      </Pressable>
      {open ? (
        <View style={styles.placeBody}>
          {group.items.map((label, i) => {
            const on = done.has(i);
            const node = nodes?.[i];
            return (
              <View key={label} style={styles.checkRow}>
                <Pressable
                  onPress={() => toggle(i)}
                  accessibilityRole="checkbox"
                  accessibilityState={{ checked: on }}
                  accessibilityLabel={label}
                  style={({ pressed }) => [styles.check, { opacity: pressed ? 0.7 : 1 }]}
                >
                  <Icon name={on ? 'checkbox' : 'square-outline'} size={24} color={on ? c.action : c.textMuted} />
                  <Text variant="body" tone={on ? 'muted' : 'default'} style={styles.flex}>
                    {label}
                  </Text>
                </Pressable>
                {node && stage.there ? (
                  <Pressable onPress={() => stage.show({ piece: node })} accessibilityRole="button" accessibilityLabel={`${t('common.guides.lesson.point')}: ${label}`} style={styles.eye}>
                    <Icon name="eye-outline" size={20} color={c.actionText} />
                  </Pressable>
                ) : null}
              </View>
            );
          })}
          {next ? <Button label={t('common.guides.tech.nextPlace', { place: next })} variant="soft" size="sm" style={styles.next} onPress={onNext} /> : null}
        </View>
      ) : null}
    </Block>
  );
}

export function PlainScreen({ guide }: { guide: MaintenanceGuide }) {
  const theme = useTheme();
  const c = theme.colors;
  const { t } = useI18n();
  const insets = useSafeAreaInsets();
  return (
    <ScrollView contentContainerStyle={[styles.content, { paddingBottom: 24 + insets.bottom }]}>
      <Text variant="title" accessibilityRole="header">
        {guide.titleAr}
      </Text>
      <Paragraphs items={guide.summaryAr} muted />
      <Steps steps={guide.steps} />
      <View style={[styles.stop, { backgroundColor: c.dangerSoft, borderRadius: theme.radius.md }]}>
        <Icon name="warning-outline" size={20} color={c.danger} />
        <Text variant="body" style={[PROSE, styles.flex]}>
          <Text variant="body" style={[PROSE, styles.bold]}>
            {t('common.guides.article.stopIf')}{' '}
          </Text>
          {guide.stopConditions.join(' ')}
        </Text>
      </View>
      <GuideMore guide={guide} plain />
      <GuideEnd guide={guide} />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  trapped: { padding: 16, gap: 8 },
  flex: { flex: 1, minWidth: 0 },
  away: { display: 'none' },
  content: { padding: 16, gap: 24 },
  bold: { fontWeight: '700' },
  gap8: { gap: 8 },
  gap12: { gap: 12 },
  top8: { marginTop: 8 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  pair: { flexDirection: 'row', gap: 12 },
  answer: { minHeight: 36, flexDirection: 'row', alignItems: 'center', gap: 12 },
  placeHead: { minHeight: 56, flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingVertical: 10 },
  placeBody: { paddingBottom: 12 },
  checkRow: { flexDirection: 'row', alignItems: 'center' },
  check: { flex: 1, minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: 12, paddingStart: 16, paddingEnd: 8, paddingVertical: 8 },
  eye: { width: 48, height: 48, alignItems: 'center', justifyContent: 'center' },
  next: { alignSelf: 'flex-start', marginHorizontal: 16, marginTop: 8 },
  stop: { flexDirection: 'row', gap: 12, paddingHorizontal: 16, paddingVertical: 12 },
});
