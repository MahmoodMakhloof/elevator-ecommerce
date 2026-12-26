/**
 * One fault code, shared by both apps (the web's /fault-codes/<brand>/<model>/<code>): how it looks on the
 * card's display, what it means, the guides and parts it points to, its source, and the codes around it.
 * The customer app adds «اطلب القطعة» and «اطلب فنيًا»; a trader's app only reads.
 */
import { useMemo, useState, type ReactNode } from 'react';
import { Linking, Pressable, ScrollView, Share, StyleSheet, View } from 'react-native';
import { Image } from 'expo-image';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { getFaultCode, type FaultCodeDetail } from '../api/faultCodes';
import { listParts } from '../api/parts';
import { config } from '../config';
import { codeBuy } from '../guides/content/buy';
import { spotOn } from '../guides/content/places';
import { partCard } from '../guides/guideNames';
import { PartsRow, type PartEntry } from '../guides/PartsRow';
import { useApi } from '../hooks/useApi';
import { Button } from '../ui/Button';
import { Card } from '../ui/Card';
import { Divider } from '../ui/Divider';
import { EmptyState } from '../ui/EmptyState';
import { ErrorState } from '../ui/ErrorState';
import { Icon } from '../ui/Icon';
import { DetailSkeleton } from '../ui/Skeleton';
import { Text } from '../ui/Text';
import { useTheme } from '../ui/theme';
import { useFaultText, type FaultRef } from './FaultLibrary';
import { CodePlace } from './CodePlace';
import { SegmentDisplay, SegmentTile } from './SegmentDisplay';
import { topicLabel, type FaultShape } from './reader';

/** A part the code points to: a catalogue part, a shelf, or one the store does not list. */
export interface FaultPart {
  name: string;
  categoryId?: string;
}

export interface FaultCodeScreenProps extends FaultRef {
  /** Another code of the same card. */
  onOpen: (codeSlug: string) => void;
  onOpenGuide: (slug: string, tab?: string) => void;
  /** Buttons under the meaning; `first` is the part to ask for, when the code names one. */
  actions?: (code: FaultCodeDetail, board: string, first: FaultPart | null) => ReactNode;
  /** The app's store: shows the products of the parts, and asks for one it does not list. Without it their names are read. */
  shop?: {
    openItem: (id: string) => void;
    openShelf: (idOrSlug: string) => void;
    ask: (code: FaultCodeDetail, board: string, part: FaultPart) => void;
  };
}

export function FaultCodeScreen({ brand, model, code, onOpen, onOpenGuide, actions, shop }: FaultCodeScreenProps) {
  const theme = useTheme();
  const c = theme.colors;
  const insets = useSafeAreaInsets();
  const { t, lang, meaning, other, note, board: boardName } = useFaultText();
  const en = lang === 'en';
  const res = useApi((signal) => getFaultCode(brand, model, code, signal), [brand, model, code]);
  const d = res.data;
  const [all, setAll] = useState(false);
  // What the card names first, then what its guides do (those are written in Arabic).
  const selling = !!shop;
  const wants = useMemo(() => (d && selling ? codeBuy(d.relatedCategories.map((x) => x.slug), en ? [] : (d.guides ?? []).map((g) => g.slug)) : []), [d, selling, en]);
  const asked = wants.flatMap((w) => (w.param ? [w.param] : []));
  const store = useApi((signal) => listParts(asked, 4, signal), [asked.join()], { enabled: asked.length > 0 });

  if (res.loading) return <DetailSkeleton />;
  if (res.error && !d) return <ErrorState error={res.error} onRetry={res.retry} />;
  if (!d) return <EmptyState icon="alert-circle-outline" title={t('common.faults.notFound')} />;

  const board = boardName(d);
  const causes = en && d.causesEn.length ? d.causesEn : d.causesAr;
  const steps = en && d.checkStepsEn.length ? d.checkStepsEn : d.checkStepsAr;
  const guides = d.guides ?? [];
  const partName = (x: { name: string; nameAr: string | null }) => (!en && x.nameAr ? x.nameAr : x.name);
  const parts: FaultPart[] = [
    ...d.relatedItems.map((x) => ({ name: partName(x), categoryId: x.categoryId })),
    ...d.relatedCategories.map((x) => ({ name: partName(x), categoryId: x.id })),
  ];
  const entries: PartEntry[] = shop
    ? [
        ...d.relatedItems.map((x) => ({ key: x.id, name: partName(x), onAsk: () => shop.ask(d, board, { name: partName(x), categoryId: x.categoryId }) })),
        ...wants.map((w) => {
          const shelf = d.relatedCategories.find((x) => x.slug === w.key);
          const name = w.nameAr ?? (shelf ? partName(shelf) : w.key);
          return { key: w.key, name, found: w.param ? store.data?.[asked.indexOf(w.param)] : null, onAsk: () => shop.ask(d, board, { name, categoryId: shelf?.id }) };
        }),
      ]
    : [];
  const row = [...d.siblings, d as FaultShape].sort((a, b) => a.code.localeCompare(b.code, 'en', { numeric: true }));
  const at = row.findIndex((x) => x.codeSlug === d.codeSlug);
  const [prev, next] = [row[at - 1], row[at + 1]];
  // On a card that writes its codes, a note («CAM TIMOUT ERR») is text, not a shape to draw.
  const drawn = row.some((x) => x.segments);
  const seen = drawn && (!!d.segments || !!note(d));
  const path = steps.length ? null : guides.find((g) => g.checksAr?.length);
  // The place card already leads to the first guide that is a part of the lift.
  const placed = guides.find((g) => spotOn(g.slug));
  const more = guides.filter((g) => g !== placed);
  const share = () => {
    const url = `${config.webUrl}/fault-codes/${[d.brand.slug, d.model.slug, d.codeSlug].map(encodeURIComponent).join('/')}`;
    void Share.share({ message: `${t('common.faults.codeOn', { code: d.code, board })}: ${meaning(d)}\n${url}` }).catch(() => undefined);
  };
  const warn = (
    <View style={[styles.warn, { backgroundColor: c.warningSoft, borderRadius: theme.radius.md }]}>
      <Icon name="warning-outline" size={18} color={c.warning} />
      <Text variant="caption" style={[styles.flex, { color: c.warning }]}>
        {t('common.faults.stepsWarn')}
      </Text>
    </View>
  );

  return (
    <ScrollView style={{ backgroundColor: c.background }} contentContainerStyle={{ paddingBottom: 32 + insets.bottom }}>
      <View style={[styles.panel, { backgroundColor: c.ink }]}>
        {seen ? <SegmentDisplay lit={d.segments ?? ''} flashing={!d.segments} height={132} label={d.segments ? t('common.faults.shapeOf', { code: d.code }) : note(d)} /> : null}
        <View style={styles.head}>
          <Text variant="label" tone="onInkMuted">
            {board}
          </Text>
          <Text variant="display" tone="onInk" tabular accessibilityRole="header" accessibilityLabel={t('common.faults.codeOn', { code: d.code, board })} style={styles.number}>
            {d.code}
          </Text>
          <Text variant="small" tone="onInkMuted">
            {d.segments ? topicLabel(d.topic, lang) : note(d) || topicLabel(d.topic, lang)}
          </Text>
        </View>
      </View>

      <View style={styles.body}>
        <Card style={styles.card}>
          <Text variant="label" tone="muted">
            {t('common.faults.meaning')}
          </Text>
          <Text variant="title">{meaning(d)}</Text>
          {other(d) ? (
            <Text variant="caption" tone="muted">
              {other(d)}
            </Text>
          ) : null}
          <View style={styles.actions}>
            {actions?.(d, board, parts[0] ?? null)}
            <Button label={t('common.faults.share')} icon="share-social-outline" variant={actions ? 'ghost' : 'outline'} fullWidth onPress={share} />
          </View>
        </Card>

        {placed ? <CodePlace slug={placed.slug} onOpen={() => onOpenGuide(placed.slug, 'faults')} /> : null}

        {causes.length ? (
          <Section title={t('common.faults.causes')}>
            {causes.map((x) => (
              <View key={x} style={styles.line}>
                <Icon name="checkmark-circle-outline" size={18} color={c.actionText} />
                <Text variant="body" style={styles.flex}>
                  {x}
                </Text>
              </View>
            ))}
          </Section>
        ) : null}

        {steps.length ? (
          <Section title={t('common.faults.steps')}>
            {warn}
            {steps.map((x, i) => (
              <View key={x} style={styles.line}>
                <Text variant="bodyStrong" tabular>
                  {`${i + 1}.`}
                </Text>
                <Text variant="body" style={styles.flex}>
                  {x}
                </Text>
              </View>
            ))}
          </Section>
        ) : null}

        {/* The card's catalogue gives no steps: the general order of checks of the first guide, named as such. */}
        {path ? (
          <Section title={t('common.faults.generalSteps', { guide: path.titleAr.split(':')[0] })}>
            {warn}
            {path.checksAr?.map((x, i) => (
              <View key={x} style={styles.line}>
                <Text variant="bodyStrong" tabular>
                  {`${i + 1}.`}
                </Text>
                <Text variant="body" style={styles.flex}>
                  {x}
                </Text>
              </View>
            ))}
          </Section>
        ) : null}

        {more.length ? (
          <Section title={t('common.faults.guides')}>
            {steps.length || path ? null : warn}
            <Card padded={false}>
              {more.map((g, i) => {
                const part = partCard(g.slug);
                return (
                  <View key={g.slug}>
                    {i > 0 ? <Divider inset={16} /> : null}
                    <Pressable
                      onPress={() => onOpenGuide(g.slug)}
                      accessibilityRole="button"
                      accessibilityLabel={g.titleAr}
                      style={({ pressed }) => [styles.guide, pressed && { backgroundColor: c.muted }]}
                    >
                      {part ? (
                        <Image source={{ uri: part.thumb }} style={[styles.thumb, { backgroundColor: c.photo, borderRadius: theme.radius.sm }]} contentFit="contain" cachePolicy="disk" />
                      ) : (
                        <Icon name="book-outline" size={20} color={c.actionText} />
                      )}
                      <View style={styles.flex}>
                        <Text variant="bodyStrong">{g.titleAr}</Text>
                        <Text variant="caption" tone="muted" numberOfLines={2}>
                          {g.summaryAr}
                        </Text>
                      </View>
                      <Icon name="chevron-forward" size={18} color={c.textMuted} flipRTL />
                    </Pressable>
                  </View>
                );
              })}
            </Card>
          </Section>
        ) : null}

        {shop && entries.length ? (
          <Section title={t('common.guides.buy.title')}>
            <Text variant="caption" tone="muted" style={styles.under}>
              {t('common.guides.buy.note')}
            </Text>
            <PartsRow bleed={16} entries={entries} loading={store.loading && !store.data} onItem={shop.openItem} onShelf={shop.openShelf} />
          </Section>
        ) : parts.length ? (
          <Section title={t('common.faults.parts')}>
            <Text variant="body">{parts.map((x) => x.name).join(' · ')}</Text>
          </Section>
        ) : null}

        <View style={[styles.source, { backgroundColor: c.muted, borderRadius: theme.radius.md }]}>
          <Text variant="caption">
            {`${t('common.faults.source')}: ${t(d.source.type === 'MANUFACTURER_MANUAL' ? 'common.faults.sourceManual' : 'common.faults.sourceTech')}. ${d.source.note}`}
          </Text>
          {d.source.url ? (
            <Text variant="label" tone="link" accessibilityRole="link" onPress={() => void Linking.openURL(d.source.url as string).catch(() => undefined)}>
              {t('common.faults.sourceLink')}
            </Text>
          ) : null}
        </View>

        {d.siblings.length ? (
          <Section title={t('common.faults.otherCodes')}>
            <View style={styles.pair}>
              {prev ? <Button label={`${t('common.faults.prev')} ${prev.code}`} variant="outline" onPress={() => onOpen(prev.codeSlug)} style={styles.flex} /> : null}
              {next ? <Button label={`${t('common.faults.next')} ${next.code}`} variant="outline" onPress={() => onOpen(next.codeSlug)} style={styles.flex} /> : null}
            </View>
            <Button label={t('common.faults.allCodes', { count: row.length })} icon={all ? 'chevron-up' : 'chevron-down'} variant="ghost" onPress={() => setAll(!all)} />
            <View style={[styles.wrap, all ? null : styles.away]}>
              {row
                .filter((x) => all && x.codeSlug !== d.codeSlug)
                .map((x) => (
                  <Pressable
                    key={x.codeSlug}
                    onPress={() => onOpen(x.codeSlug)}
                    accessibilityRole="button"
                    accessibilityLabel={`${t('common.faults.code')} ${x.code}, ${meaning(x)}`}
                    style={({ pressed }) => [styles.tile, { opacity: pressed ? 0.7 : 1 }]}
                  >
                    {drawn && (x.segments || note(x)) ? <SegmentTile lit={x.segments ?? ''} flashing={!x.segments} label={x.segments ? t('common.faults.shapeOf', { code: x.code }) : note(x)} /> : null}
                    <Text variant="label" tabular>
                      {x.code}
                    </Text>
                  </Pressable>
                ))}
            </View>
          </Section>
        ) : null}
      </View>
    </ScrollView>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <View style={styles.section}>
      <Text variant="heading" accessibilityRole="header">
        {title}
      </Text>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  panel: { padding: 20, gap: 20, flexDirection: 'row', alignItems: 'center' },
  head: { flex: 1, minWidth: 0, gap: 4 },
  number: { fontSize: 44 },
  body: { padding: 16, gap: 24 },
  card: { gap: 4 },
  actions: { marginTop: 16, gap: 4 },
  section: { gap: 12 },
  under: { marginTop: -8 },
  line: { flexDirection: 'row', gap: 8, alignItems: 'flex-start' },
  warn: { flexDirection: 'row', gap: 8, padding: 12, alignItems: 'flex-start' },
  guide: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 16, minHeight: 64 },
  thumb: { width: 64, height: 48 },
  away: { display: 'none' },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  pair: { flexDirection: 'row', gap: 8 },
  source: { padding: 12, gap: 8 },
  // Five in a row on every phone.
  tile: { width: '18%', minHeight: 48, alignItems: 'center', justifyContent: 'center', gap: 4 },
});
