/**
 * «دليل الصيانة»: three ways in, one screen each, and one search over them.
 *  - الأجزاء: the whole lift in 3D; its places are named, a place lists its parts, a piece tapped says what it is;
 *  - الأعطال: the complaint in everyday words, each a few yes/no questions from its cause, and the codes;
 *  - الأدوات: the safety chain and its drill, the visit list.
 * The same content and the same order as the website's /guides.
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import { FlatList, Pressable, ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';
import { Image } from 'expo-image';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useI18n } from '../i18n/I18nProvider';
import { Button } from '../ui/Button';
import { Divider } from '../ui/Divider';
import { EmptyState } from '../ui/EmptyState';
import { Icon } from '../ui/Icon';
import type { IconName } from '../ui/iconMap';
import { Text } from '../ui/Text';
import { useTheme } from '../ui/theme';
import { Block, PROSE } from './ArticleParts';
import { ALL_GUIDES } from './content';
import { GUIDE_ENTRAPMENT_SLUG, GUIDE_SYMPTOMS, OWNER_SLUGS, TRAPPED_NOW, searchGuides } from './content/hub';
import { ELEVATOR_MODEL } from './content/lessons';
import { partAt, type PlaceKey } from './content/places';
import { quickOf } from './content/quick';
import { PLACE_SHELF } from './content/shelves';
import { SAFETY_GUIDE_SLUG, VISIT_GUIDE_SLUG } from './content/tech';
import { HYDRAULIC_SLUG, PLACE_CARDS, partCard, shortName, type PartCard } from './guideNames';
import { LIFT_ASPECT } from './GuideScreens';
import { HubBar } from './HubBar';
import { GuideNavContext, useGuideNav, type GuideNav } from './nav';
import type { Pin } from './stage/protocol';
import { StageView } from './stage/StageView';
import { useStage } from './stage/useStage';

const WAYS = ['parts', 'faults', 'tools'] as const;
export type GuideWay = (typeof WAYS)[number];

export function GuidesHubScreen({ nav, start }: { nav: GuideNav; /** The way in it opens on; the lift itself unless a link says otherwise. */ start?: string }) {
  const c = useTheme().colors;
  const { t } = useI18n();
  const insets = useSafeAreaInsets();
  const [way, setWay] = useState<GuideWay>(WAYS.find((k) => k === start) ?? 'parts');
  /** The lift is loaded the first time it is looked at, then stays where it was left while another list is read. */
  const lift = useRef(false);
  lift.current ||= way === 'parts';
  /** What is being searched for; null while the tabs are on show. */
  const [query, setQuery] = useState<string | null>(null);
  /** The lift has the whole screen. */
  const [full, setFull] = useState(false);
  const term = query?.trim() ?? '';
  return (
    <GuideNavContext.Provider value={nav}>
      <View style={[styles.flex, { backgroundColor: c.background }]}>
        <View style={{ paddingTop: insets.top, backgroundColor: c.card }}>
          {full ? null : <HubBar tabs={WAYS.map((key) => ({ key, label: t(`common.guides.hub.${key}`) }))} value={way} onChange={setWay} query={query} onQuery={setQuery} />}
        </View>
        {lift.current ? (
          <View style={[styles.flex, term || way !== 'parts' ? styles.away : null]}>
            <LiftMap onFull={setFull} />
          </View>
        ) : null}
        {term ? <Results term={term} /> : way === 'faults' ? <FaultWay /> : way === 'tools' ? <ToolWay /> : null}
      </View>
    </GuideNavContext.Provider>
  );
}

/** For a reader in another language: the lessons themselves are Arabic. */
function LanguageNote() {
  const { t, locale } = useI18n();
  return locale === 'ar' ? null : (
    <Text variant="caption" tone="muted">
      {t('common.guides.hub.contentLanguage')}
    </Text>
  );
}

/** One line of a list: a picture or an icon, what it is, and where it leads. */
function Row({ first, icon, thumb, title, text, warn, onPress }: { first?: boolean; icon?: IconName; thumb?: string; title: string; text?: string; warn?: boolean; onPress: () => void }) {
  const theme = useTheme();
  const c = theme.colors;
  return (
    <>
      {first ? null : <Divider />}
      <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={text ? `${title}. ${text}` : title} style={({ pressed }) => [styles.row, { backgroundColor: pressed ? c.background : 'transparent' }]}>
        {thumb ? (
          <Image source={{ uri: thumb }} style={[styles.rowThumb, { backgroundColor: c.photo, borderRadius: theme.radius.sm }]} contentFit="contain" cachePolicy="disk" />
        ) : icon ? (
          <View style={[styles.badge, { backgroundColor: warn ? c.warningSoft : c.actionSoft, borderRadius: theme.radius.md }]}>
            <Icon name={icon} size={20} color={warn ? c.warning : c.actionText} />
          </View>
        ) : null}
        <View style={styles.flex}>
          <Text variant="subheading">{title}</Text>
          {text ? (
            <Text variant="caption" tone="muted" numberOfLines={2}>
              {text}
            </Text>
          ) : null}
        </View>
        <Icon name="chevron-forward" size={20} color={c.iconFaint} flipRTL />
      </Pressable>
    </>
  );
}

const codeLike = (q: string) => /^[A-Za-z0-9.\-\s]{1,8}$/.test(q) && /[A-Za-z0-9]/.test(q);

function Results({ term }: { term: string }) {
  const { t } = useI18n();
  const nav = useGuideNav();
  const hits = useMemo(() => (term.length > 1 ? searchGuides(ALL_GUIDES, term) : []), [term]);
  const code = codeLike(term);
  if (!code && !hits.length)
    return term.length > 1 ? (
      <EmptyState
        icon="search-outline"
        title={t('common.guides.hub.noResultsTitle')}
        message={t('common.guides.hub.noResultsText')}
        action={nav.hireTechnician ? { label: t('common.guides.article.cta'), icon: 'construct-outline', onPress: () => nav.hireTechnician?.() } : undefined}
      />
    ) : null;
  return (
    <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag">
      <Block padded={false}>
        {code ? <Row first icon="hardware-chip-outline" title={t('common.guides.hub.codeSearch', { code: term })} onPress={() => nav.openFaults(term)} /> : null}
        {hits.map((g, i) => (
          <Row key={g.slug} first={i === 0 && !code} thumb={partCard(g.slug)?.thumb} icon="book-outline" title={shortName(g.slug)} text={quickOf(g.slug)?.oneLineAr} onPress={() => nav.openGuide(g.slug)} />
        ))}
      </Block>
    </ScrollView>
  );
}

const LIFT = { ...ELEVATOR_MODEL };
/** The places, second in the list, stay under the bar. */
const STICKY = [1];
const PLACE_PINS: Pin[] = PLACE_CARDS.map((p, i) => ({ key: { 'machine-room': 'motor', panel: 'panel', shaft: 'weight', car: 'cabin', landing: 'door_2', pit: 'buffer_2' }[p.key], label: p.nameAr, n: i + 1 }));

/** The lift, then its parts by place, in one list: scrolling gives the parts the whole screen and the places stay on top. */
function LiftMap({ onFull }: { onFull: (full: boolean) => void }) {
  const { t } = useI18n();
  const nav = useGuideNav();
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const list = useRef<ScrollView>(null);
  /** The list's own height: what the lift takes in full screen. */
  const [room, setRoom] = useState(0);
  const [full, setFull] = useState(false);
  const stage = useStage(LIFT, { tap, place: (k) => go(k as PlaceKey) });
  const place = stage.view as PlaceKey | null;
  const here = PLACE_CARDS.find((p) => p.key === place);
  const pins = useMemo<Pin[]>(() => here?.parts.map((x, i) => ({ key: x.node, label: x.nameAr, n: i + 1 })) ?? [], [here]);
  const hit = stage.picked ? partAt(stage.picked) : undefined;
  const chosen = here?.parts.find((x) => x.node === stage.picked) ?? (hit ? partCard(hit.slug) : null);
  const step = stage.run && stage.run.step >= 0 ? LIFT.motion?.steps[stage.run.step] : undefined;

  // The names while the whole lift is in view, the parts' numbers once a place is.
  const { there } = stage;
  useEffect(() => {
    if (!there) return;
    stage.places(true);
    stage.pins(pins);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the stage changes with every report of the page
  }, [there, pins]);
  // In the list a finger moving up or down scrolls it and one moving sideways turns the lift; alone it takes every drag.
  useEffect(() => {
    if (there) stage.free(full);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [there, full]);

  const top = (animated: boolean) => list.current?.scrollTo({ y: 0, animated });
  function go(key: PlaceKey | null) {
    if (key) stage.visit(key);
    else stage.reset();
    top(true);
  }
  function fill(on: boolean) {
    if (on) top(false);
    setFull(on);
    onFull(on);
  }
  function tap(node: string | null) {
    const at = node ? partAt(node) : undefined;
    // From far away a tap goes to the place; close up it names the piece.
    if (!place) return go(at?.place ?? (node === 'panel' || node === 'leaf' ? 'panel' : node === 'cabin' ? 'car' : null));
    if (at) stage.show({ piece: here?.parts.find((x) => x.slug === at.slug)?.node ?? node ?? undefined });
    else if (stage.picked) go(place);
  }

  const cell = (width - 32 - 16) / 3;
  const shown = here ? [here] : PLACE_CARDS;
  const hydraulic = partCard(HYDRAULIC_SLUG);
  return (
    <ScrollView ref={list} style={styles.flex} stickyHeaderIndices={STICKY} scrollEnabled={!full} onLayout={(e) => setRoom(e.nativeEvent.layout.height)}>
      <StageView
        stage={stage}
        height={Math.round(Math.min(width * 1.1, height * 0.42))}
        room={room}
        onFull={fill}
        aspect={LIFT_ASPECT}
        pins={pins}
        onPlace={{ items: PLACE_PINS, choose: (label) => go(PLACE_CARDS.find((p) => p.nameAr === label)?.key ?? null) }}
        always
        caption={(full) =>
          chosen ? (
            <View style={styles.caption}>
              <View style={styles.flex}>
                <Text variant="subheading">{chosen.nameAr}</Text>
                <Text variant="caption" tone="muted" numberOfLines={full ? 4 : 1}>
                  {chosen.ideaAr}
                </Text>
              </View>
              <Button label={t('common.guides.hub.open')} size="sm" onPress={() => nav.openGuide(chosen.slug)} />
            </View>
          ) : step ? (
            <View accessibilityLiveRegion="polite">
              <Text variant="subheading">{step.titleAr}</Text>
              <Text variant="caption" style={PROSE}>
                {step.textAr}
              </Text>
            </View>
          ) : null
        }
      />
      <Places place={place} onChoose={go} />
      <View style={[styles.content, { paddingBottom: 24 + insets.bottom }]}>
        <LanguageNote />
        {shown.map((p) => (
          <View key={p.key} style={styles.gap8}>
            <View style={styles.placeHead}>
              <Text variant="subheading" accessibilityRole="header" style={styles.flex}>
                {p.nameAr}
                <Text variant="caption" tone="muted">{`  ${p.textAr}`}</Text>
              </Text>
              {nav.openShelf ? (
                <Pressable onPress={() => nav.openShelf?.(PLACE_SHELF[p.key])} hitSlop={12} accessibilityRole="button" accessibilityLabel={`${t('common.guides.buy.place')}: ${p.nameAr}`} style={({ pressed }) => (pressed ? styles.dim : null)}>
                  <Text variant="label" tone="link">
                    {t('common.guides.buy.place')}
                  </Text>
                </Pressable>
              ) : null}
            </View>
            <View style={styles.grid}>
              {p.parts.map((x, i) => (
                <Part key={x.slug} card={x} width={cell} n={here ? i + 1 : undefined} on={chosen?.slug === x.slug} onPress={() => nav.openGuide(x.slug)} />
              ))}
            </View>
          </View>
        ))}
        {!here && hydraulic ? (
          <Block padded={false}>
            <Row first thumb={hydraulic.thumb} title={hydraulic.nameAr} text={t('common.guides.hub.hydraulic')} onPress={() => nav.openGuide(HYDRAULIC_SLUG)} />
          </Block>
        ) : null}
      </View>
    </ScrollView>
  );
}

const STOPS: (PlaceKey | null)[] = [null, ...PLACE_CARDS.map((p) => p.key)];

/** The lift's places in one row, the chosen one always in sight. */
function Places({ place, onChoose }: { place: PlaceKey | null; onChoose: (key: PlaceKey | null) => void }) {
  const theme = useTheme();
  const c = theme.colors;
  const { t } = useI18n();
  const row = useRef<FlatList<PlaceKey | null>>(null);
  const was = useRef(place);
  useEffect(() => {
    if (was.current === place) return;
    was.current = place;
    row.current?.scrollToIndex({ index: Math.max(0, STOPS.indexOf(place)), viewPosition: 0.5, animated: true });
  }, [place]);
  return (
    <View style={[styles.placesBar, { backgroundColor: c.card, borderBottomColor: c.border }]}>
      <FlatList
        ref={row}
        horizontal
        data={STOPS}
        keyExtractor={(k) => k ?? 'all'}
        extraData={place}
        initialNumToRender={STOPS.length}
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.places}
        // Not measured yet: the row is at its start, where the first choice stands.
        onScrollToIndexFailed={() => undefined}
        renderItem={({ item: k }) => {
          const on = place === k;
          return (
            <Pressable
              onPress={() => onChoose(k)}
              hitSlop={6}
              accessibilityRole="tab"
              accessibilityState={{ selected: on }}
              style={({ pressed }) => [styles.place, { borderRadius: theme.radius.full, borderColor: on ? c.action : c.borderStrong, backgroundColor: on ? c.action : pressed ? c.muted : c.card }]}
            >
              <Text variant="label" style={{ color: on ? c.onAction : c.text }}>
                {k ? PLACE_CARDS.find((p) => p.key === k)?.nameAr : t('common.guides.hub.whole')}
              </Text>
            </Pressable>
          );
        }}
      />
    </View>
  );
}

function Part({ card, width, n, on, onPress }: { card: PartCard; width: number; n?: number; on: boolean; onPress: () => void }) {
  const theme = useTheme();
  const c = theme.colors;
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={card.nameAr} style={({ pressed }) => [styles.part, { width, borderRadius: theme.radius.md, borderColor: on ? c.action : c.border, backgroundColor: pressed ? c.muted : c.card }]}>
      <Image source={{ uri: card.thumb }} style={[styles.partThumb, { height: width * 0.72, backgroundColor: c.photo }]} contentFit="contain" cachePolicy="disk" />
      {n ? (
        <View style={[styles.partNumber, { backgroundColor: c.ink }]}>
          <Text variant="small" tabular style={{ color: c.onInk, fontWeight: '700' }}>
            {String(n)}
          </Text>
        </View>
      ) : null}
      <View style={styles.partName}>
        <Text variant="label" center numberOfLines={2}>
          {card.nameAr}
        </Text>
      </View>
    </Pressable>
  );
}

function FaultWay() {
  const { t } = useI18n();
  const nav = useGuideNav();
  const insets = useSafeAreaInsets();
  return (
    <ScrollView contentContainerStyle={[styles.content, { paddingBottom: 24 + insets.bottom }]}>
      <LanguageNote />
      <Block padded={false}>
        <Row first icon="call-outline" warn title={TRAPPED_NOW.titleAr} text={TRAPPED_NOW.lineAr} onPress={() => nav.openGuide(GUIDE_ENTRAPMENT_SLUG)} />
      </Block>
      <View style={styles.gap8}>
        <Text variant="subheading" accessibilityRole="header">
          {t('common.guides.hub.symptomsTitle')}
        </Text>
        <Text variant="caption" tone="muted">
          {t('common.guides.hub.symptomsText')}
        </Text>
        <Block padded={false}>
          {GUIDE_SYMPTOMS.map((s, i) => (
            <Row key={s.key} first={i === 0} title={t(`common.guides.symptoms.${s.key}`)} onPress={() => (s.to === 'fault-codes' ? nav.openFaults() : nav.openGuide(s.slug))} />
          ))}
        </Block>
      </View>
    </ScrollView>
  );
}

function ToolWay() {
  const { t } = useI18n();
  const nav = useGuideNav();
  const insets = useSafeAreaInsets();
  return (
    <ScrollView contentContainerStyle={[styles.content, { paddingBottom: 24 + insets.bottom }]}>
      <LanguageNote />
      <View style={styles.gap8}>
        <Text variant="subheading" accessibilityRole="header">
          {t('common.guides.hub.audienceTech')}
        </Text>
        <Block padded={false}>
          <Row first icon="shield-checkmark-outline" title={t('common.guides.tech.chainLink')} text={t('common.guides.tech.chainHint')} onPress={() => nav.openGuide(SAFETY_GUIDE_SLUG)} />
          <Row icon="clipboard-outline" title={t('common.guides.tech.visitLink')} text={t('common.guides.tech.visitHint')} onPress={() => nav.openGuide(VISIT_GUIDE_SLUG)} />
          <Row icon="hardware-chip-outline" title={t('common.guides.faultCodes.tile')} text={t('common.guides.faultCodes.tileHint')} onPress={() => nav.openFaults()} />
        </Block>
      </View>
      <View style={styles.gap8}>
        <Text variant="subheading" accessibilityRole="header">
          {t('common.guides.hub.audienceOwner')}
        </Text>
        <Block padded={false}>
          {OWNER_SLUGS.slice(1).map((slug, i) => (
            <Row key={slug} first={i === 0} icon="people-outline" title={shortName(slug)} text={quickOf(slug)?.oneLineAr} onPress={() => nav.openGuide(slug)} />
          ))}
        </Block>
      </View>
      <Text variant="caption" tone="muted">
        {t('common.guides.hub.about')}
      </Text>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  away: { display: 'none' },
  gap8: { gap: 8 },
  content: { padding: 16, gap: 24 },
  row: { minHeight: 60, flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingVertical: 10 },
  badge: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center' },
  rowThumb: { width: 56, height: 42 },
  caption: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  placesBar: { borderBottomWidth: StyleSheet.hairlineWidth },
  places: { paddingHorizontal: 16, paddingVertical: 8, gap: 8 },
  place: { minHeight: 36, justifyContent: 'center', paddingHorizontal: 16, borderWidth: 1.5 },
  placeHead: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  dim: { opacity: 0.6 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  part: { borderWidth: 1, overflow: 'hidden' },
  partThumb: { width: '100%' },
  partNumber: { position: 'absolute', top: 6, start: 6, width: 24, height: 24, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  partName: { minHeight: 44, paddingHorizontal: 6, paddingVertical: 4, justifyContent: 'center' },
});
