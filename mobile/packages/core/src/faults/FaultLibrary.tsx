/**
 * «أكواد الأعطال», shared by both apps (the web's /fault-codes, frontend-client/components/fault-codes):
 * press the bars that are lit on the card's display and the meaning appears beside them, or find the code by
 * its number, its meaning or its group in the list below. Reviewed codes only (docs/FAULT_CODES.md).
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import { Linking, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { listFaultBrands, listFaultCodes, searchFaultCodes, type FaultBrandRef, type FaultModelRef } from '../api/faultCodes';
import { useApi } from '../hooks/useApi';
import { useSupportWhatsapp } from '../hooks/useSiteConfig';
import { useI18n } from '../i18n/I18nProvider';
import { Button } from '../ui/Button';
import { Card } from '../ui/Card';
import { Chip } from '../ui/Chip';
import { EmptyState } from '../ui/EmptyState';
import { ErrorState } from '../ui/ErrorState';
import { Icon } from '../ui/Icon';
import { SearchField } from '../ui/SearchField';
import { ListSkeleton } from '../ui/Skeleton';
import { Text } from '../ui/Text';
import { toast } from '../ui/Toast';
import { elevation, useTheme } from '../ui/theme';
import { CardSheetView } from './CardSheet';
import { SegmentDisplay, SegmentTile } from './SegmentDisplay';
import { TOPICS, boardLabel, filterCodes, readShape, toggleBar, topicLabel, type FaultShape } from './reader';

/** Which code to open: the parts of its path. */
export interface FaultRef {
  brand: string;
  model: string;
  code: string;
}

interface Board {
  key: string;
  brand: FaultBrandRef;
  model: FaultModelRef;
}

/** What people read of a code in their language, and what the display does when it holds no shape. */
export function useFaultText() {
  const { t, locale } = useI18n();
  const lang: 'ar' | 'en' = locale === 'en' ? 'en' : 'ar';
  return {
    t,
    lang,
    meaning: (c: FaultShape) => (lang === 'en' && c.meaningEn ? c.meaningEn : c.meaningAr),
    other: (c: FaultShape) => (lang === 'en' ? c.meaningAr : c.meaningEn),
    note: (c: FaultShape) => (lang === 'en' ? c.displayNoteEn || c.displayNoteAr : c.displayNoteAr) || '',
    board: (b: { brand: FaultBrandRef; model: FaultModelRef }) => boardLabel(b, lang),
  };
}

export function FaultLibraryScreen({ initialQuery = '', onOpen }: { initialQuery?: string; onOpen: (ref: FaultRef) => void }) {
  const c = useTheme().colors;
  const insets = useSafeAreaInsets();
  const { t, board: boardName } = useFaultText();
  const [picked, setPicked] = useState<string | null>(null);
  const scroll = useRef<ScrollView>(null);
  const res = useApi((signal) => listFaultBrands(signal), []);
  const boards = useMemo(
    () =>
      (res.data ?? [])
        .flatMap((brand) => brand.models.filter((m) => m.codes > 0).map((model) => ({ key: `${brand.slug}/${model.slug}`, brand, model })))
        // The cards read by their shape first (the page opens on the first), then by how many codes they have.
        .sort((a, b) => (b.model.shapes ?? 0) - (a.model.shapes ?? 0) || b.model.codes - a.model.codes),
    [res.data],
  );
  const board = boards.find((b) => b.key === picked) ?? boards[0];

  if (res.loading) return <ListSkeleton rows={6} />;
  if (res.error && !res.data) return <ErrorState error={res.error} onRetry={res.retry} />;
  if (!board) return <EmptyState icon="hardware-chip-outline" title={t('common.faults.emptyTitle')} message={t('common.faults.emptyText')} />;

  return (
    <ScrollView
      ref={scroll}
      style={{ backgroundColor: c.background }}
      contentContainerStyle={{ paddingBottom: 32 + insets.bottom }}
      keyboardShouldPersistTaps="handled"
      keyboardDismissMode="on-drag"
    >
      {boards.length > 1 ? (
        <View style={[styles.boards, { backgroundColor: c.ink }]}>
          <Text variant="label" tone="onInkMuted">
            {t('common.faults.boards')}
          </Text>
          <View style={styles.wrap}>
            {boards.map((b) => (
              <InkToggle key={b.key} label={boardName(b)} on={b.key === board.key} onPress={() => setPicked(b.key)} />
            ))}
          </View>
        </View>
      ) : null}
      <BoardCodes
        key={board.key}
        board={board}
        single={boards.length === 1}
        initialQuery={initialQuery}
        onOpen={onOpen}
        scrollTo={(y) => scroll.current?.scrollTo({ y, animated: true })}
      />
    </ScrollView>
  );
}

function BoardCodes({
  board,
  single,
  initialQuery,
  onOpen,
  scrollTo,
}: {
  board: Board;
  single: boolean;
  initialQuery: string;
  onOpen: (ref: FaultRef) => void;
  scrollTo: (y: number) => void;
}) {
  const theme = useTheme();
  const c = theme.colors;
  const { t, lang, meaning, note, board: boardName } = useFaultText();
  const [q, setQ] = useState(initialQuery);
  const [topic, setTopic] = useState<string | null>(null);
  const listAt = useRef(0);
  const res = useApi((signal) => listFaultCodes(board.brand.slug, board.model.slug, signal), []);
  const codes = res.data ?? [];
  const list = filterCodes(codes, { q, topic, board: boardName(board) });
  const shaped = codes.some((x) => x.segments);
  const topics = TOPICS.filter((x) => codes.some((x2) => x2.topic === x.id));
  const open = (x: FaultShape) => onOpen({ brand: board.brand.slug, model: board.model.slug, code: x.codeSlug });

  if (res.loading) return <ListSkeleton rows={6} />;
  if (res.error && !res.data) return <ErrorState error={res.error} onRetry={res.retry} />;

  return (
    <>
      {shaped ? <Reader codes={codes} board={boardName(board)} onOpen={open} /> : null}
      <View
        style={styles.body}
        onLayout={(e) => {
          const first = !listAt.current;
          listAt.current = e.nativeEvent.layout.y;
          // Opened from the parts search with something typed there: its result comes first.
          if (first && initialQuery) scrollTo(listAt.current);
        }}
      >
        <Text variant="small" tone="muted">
          {single ? t('common.faults.onlyBoard', { board: boardName(board) }) : t('common.faults.boardNote')}
        </Text>
        <Text variant="heading" accessibilityRole="header">
          {t('common.faults.allCodes', { count: codes.length })}
        </Text>
        <SearchField
          value={q}
          onChangeText={setQ}
          onFocus={() => scrollTo(listAt.current)}
          placeholder={t('common.faults.searchPlaceholder')}
          clearLabel={t('common.faults.clear')}
          maxLength={60}
          containerStyle={{ borderWidth: 1, borderColor: c.borderStrong }}
        />
        {topics.length > 1 ? (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" style={styles.bleed} contentContainerStyle={styles.chips}>
            <Chip label={t('common.faults.allTopics')} selected={!topic} onPress={() => setTopic(null)} />
            {topics.map((x) => (
              <Chip key={x.id} label={x[lang]} selected={topic === x.id} onPress={() => setTopic(x.id)} />
            ))}
          </ScrollView>
        ) : null}
        {list.map((x) => (
          <Pressable
            key={x.codeSlug}
            onPress={() => open(x)}
            accessibilityRole="button"
            accessibilityLabel={`${t('common.faults.code')} ${x.code}, ${meaning(x)}`}
            style={({ pressed }) => [styles.row, { backgroundColor: c.card, borderRadius: theme.radius.lg, opacity: pressed ? 0.85 : 1 }, elevation(1)]}
          >
            {shaped && (x.segments || note(x)) ? <SegmentTile lit={x.segments ?? ''} flashing={!x.segments} label={x.segments ? t('common.faults.shapeOf', { code: x.code }) : note(x)} /> : null}
            <View style={styles.flex}>
              <Text variant="heading" tabular>
                {x.code}
              </Text>
              <Text variant="body">{meaning(x)}</Text>
              {!x.segments && note(x) ? (
                <Text variant="small" tone="muted">
                  {note(x)}
                </Text>
              ) : null}
            </View>
            <Icon name="chevron-forward" size={20} color={c.tabInactive} flipRTL />
          </Pressable>
        ))}
        {!list.length ? (
          <Text variant="body" tone="muted">
            {t('common.faults.noneHere')}
          </Text>
        ) : null}
        <CardSheetView brand={board.brand.slug} model={board.model.slug} />
        {!single ? <OtherBoards q={q} except={board.key} onOpen={onOpen} /> : null}
        <MissingCode />
      </View>
    </>
  );
}

/** The card's display: press the lit bars, read the meaning beside them. */
function Reader({ codes, board, onOpen }: { codes: FaultShape[]; board: string; onOpen: (c: FaultShape) => void }) {
  const c = useTheme().colors;
  const { t, lang, meaning, other, note } = useFaultText();
  const [lit, setLit] = useState('');
  const [movingSlug, setMovingSlug] = useState<string | null>(null);
  const reading = readShape(codes, lit);
  const moving = codes.filter((x) => !x.segments && note(x));
  const found = codes.find((x) => x.codeSlug === movingSlug) ?? reading.exact;
  const near = reading.near.length > 0;
  const others = near ? reading.near : reading.more.slice(0, 6);
  const press = (next: string) => {
    setLit(next);
    setMovingSlug(null);
  };

  return (
    <>
      <View style={[styles.panel, { backgroundColor: c.ink }]}>
        <Text variant="label" tone="onInkMuted">
          {board}
        </Text>
        <Text variant="title" tone="onInk" accessibilityRole="header">
          {t('common.faults.readerTitle')}
        </Text>
        <Text variant="caption" tone="onInkMuted">
          {t('common.faults.readerHint')}
        </Text>
        {/* Aligned to the top: the bars must not move under the finger when the meaning takes more lines. */}
        <View style={styles.reader}>
          <View style={styles.display}>
            <SegmentDisplay
              lit={lit}
              flashing={!!movingSlug}
              height={DISPLAY}
              label={t('common.faults.display')}
              barName={(b) => t('common.faults.bar', { name: b[lang] })}
              onToggle={(b) => press(toggleBar(movingSlug ? '' : lit, b))}
            />
          </View>
          <View style={styles.answer} accessibilityLiveRegion="polite">
            {found ? (
              <>
                <Text variant="small" tone="onInkMuted">
                  {[t('common.faults.code'), topicLabel(found.topic, lang)].filter(Boolean).join(' · ')}
                </Text>
                <Text variant="display" tone="onInk" tabular style={styles.number}>
                  {found.code}
                </Text>
                <Text variant="subheading" tone="onInk">
                  {meaning(found)}
                </Text>
                {other(found) ? (
                  <Text variant="small" tone="onInkMuted">
                    {other(found)}
                  </Text>
                ) : null}
                <Button label={t('common.faults.open')} onPress={() => onOpen(found)} style={styles.open} />
              </>
            ) : (
              <Text variant="body" tone="onInkMuted">
                {t(`common.faults.${!lit ? 'idle' : reading.more.length ? 'keepPressing' : 'noShape'}`)}
              </Text>
            )}
          </View>
        </View>
        <View style={[styles.wrap, styles.choices]}>
          {moving.map((x) => (
            <InkToggle
              key={x.codeSlug}
              label={note(x)}
              on={movingSlug === x.codeSlug}
              onPress={() => {
                setLit('');
                setMovingSlug(movingSlug === x.codeSlug ? null : x.codeSlug);
              }}
            />
          ))}
          {lit || movingSlug ? (
            <Pressable onPress={() => press('')} accessibilityRole="button" style={({ pressed }) => [styles.clear, pressed && styles.pressed]}>
              <Icon name="close" size={18} color={c.onInkMuted} />
              <Text variant="label" tone="onInkMuted">
                {t('common.faults.clear')}
              </Text>
            </Pressable>
          ) : null}
        </View>
      </View>
      {others.length ? (
        <View style={styles.others}>
          <Text variant="label" tone="muted">
            {t(near ? 'common.faults.nearShapes' : 'common.faults.sameBars')}
          </Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.bleed} contentContainerStyle={styles.chips}>
            {others.map((x) => (
              <Pressable
                key={x.codeSlug}
                onPress={() => press(x.segments ?? '')}
                accessibilityRole="button"
                accessibilityLabel={`${t('common.faults.code')} ${x.code}, ${meaning(x)}`}
                style={({ pressed }) => [styles.other, pressed && styles.pressed]}
              >
                <SegmentTile lit={x.segments ?? ''} label={t('common.faults.shapeOf', { code: x.code })} />
                <Text variant="label" tabular>
                  {x.code}
                </Text>
                <Text variant="small" tone="muted" center numberOfLines={2}>
                  {meaning(x)}
                </Text>
              </Pressable>
            ))}
          </ScrollView>
        </View>
      ) : null}
    </>
  );
}

/** With more than one card in the library: the same words or number on the others. */
function OtherBoards({ q, except, onOpen }: { q: string; except: string; onOpen: (ref: FaultRef) => void }) {
  const theme = useTheme();
  const c = theme.colors;
  const { t, meaning, board } = useFaultText();
  const [term, setTerm] = useState(q.trim());
  // 300 ms after the last keystroke.
  useEffect(() => {
    const id = setTimeout(() => setTerm(q.trim()), 300);
    return () => clearTimeout(id);
  }, [q]);
  const res = useApi((signal) => (term ? searchFaultCodes(term, signal) : Promise.resolve([])), [term]);
  const hits = term ? (res.data ?? []).filter((h) => `${h.brand.slug}/${h.model.slug}` !== except).slice(0, 8) : [];
  if (!hits.length) return null;
  return (
    <View style={styles.section}>
      <Text variant="subheading" accessibilityRole="header">
        {t('common.faults.otherBoards')}
      </Text>
      {hits.map((h) => (
        <Pressable
          key={h.path}
          onPress={() => onOpen({ brand: h.brand.slug, model: h.model.slug, code: h.codeSlug })}
          accessibilityRole="button"
          style={({ pressed }) => [styles.row, { backgroundColor: c.card, borderRadius: theme.radius.lg, opacity: pressed ? 0.85 : 1 }, elevation(1)]}
        >
          <View style={styles.flex}>
            <Text variant="bodyStrong">{`${h.code} · ${board(h)}`}</Text>
            <Text variant="body">{meaning(h)}</Text>
          </View>
          <Icon name="chevron-forward" size={20} color={c.tabInactive} flipRTL />
        </Pressable>
      ))}
    </View>
  );
}

/** A code we do not have: technicians send it, we add it after review. */
function MissingCode() {
  const { t } = useFaultText();
  const digits = useSupportWhatsapp();
  if (!digits) return null;
  const send = () =>
    void Linking.openURL(`https://wa.me/${digits}?text=${encodeURIComponent(t('common.faults.missingMessage'))}`).catch(() => toast.error(t('common.faults.openFailed')));
  return (
    <Card>
      <Text variant="subheading" accessibilityRole="header">
        {t('common.faults.missingTitle')}
      </Text>
      <Text variant="body" tone="muted">
        {t('common.faults.missingText')}
      </Text>
      <Button label={t('common.faults.missingButton')} icon="logo-whatsapp" variant="whatsapp" onPress={send} style={styles.missing} />
    </Card>
  );
}

/** A choice on the navy panel: amber when it is on. */
function InkToggle({ label, on, onPress }: { label: string; on: boolean; onPress: () => void }) {
  const theme = useTheme();
  const c = theme.colors;
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="togglebutton"
      accessibilityState={{ checked: on, selected: on }}
      style={({ pressed }) => [
        styles.toggle,
        { borderRadius: theme.radius.md, borderColor: on ? c.signal : c.inkRing, backgroundColor: on ? c.signal : 'transparent' },
        pressed && styles.pressed,
      ]}
    >
      <Text variant="label" style={{ color: on ? c.onSignal : c.onInk }}>
        {label}
      </Text>
    </Pressable>
  );
}

/** Height of the bars: at this size a finger has at least 44 on each. */
const DISPLAY = 208;

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  boards: { padding: 16, paddingBottom: 0, gap: 8 },
  panel: { padding: 16, gap: 4 },
  reader: { flexDirection: 'row', alignItems: 'flex-start', gap: 8, marginTop: 4 },
  // Its touch areas reach past the bars: pulled back so the first bar lines up with the text above.
  display: { marginStart: -12 },
  answer: { flex: 1, minWidth: 0, minHeight: 240, paddingTop: 14, gap: 4 },
  number: { fontSize: 44 },
  open: { marginTop: 12 },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  choices: { marginTop: 8 },
  toggle: { minHeight: 48, borderWidth: 1, paddingHorizontal: 16, justifyContent: 'center' },
  clear: { minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 12 },
  pressed: { opacity: 0.7 },
  others: { paddingHorizontal: 16, paddingTop: 16, gap: 8 },
  other: { width: 92, alignItems: 'center', gap: 4 },
  bleed: { marginHorizontal: -16 },
  chips: { paddingHorizontal: 16, gap: 8 },
  body: { padding: 16, gap: 12 },
  section: { gap: 12 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12, minHeight: 64 },
  missing: { marginTop: 12 },
});
