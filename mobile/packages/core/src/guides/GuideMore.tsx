/**
 * What stands under every guide, folded: the codes that lead here, questions, the long explanation, what an owner does,
 * the sources. And the way on: a part's price, a technician, the neighbouring parts.
 */
import { useState, type ReactNode } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { Image } from 'expo-image';
import { listCodesByGuide } from '../api/faultCodes';
import { useFaultText } from '../faults/FaultLibrary';
import { formatDate } from '../format';
import { useApi } from '../hooks/useApi';
import { useI18n } from '../i18n/I18nProvider';
import { Button } from '../ui/Button';
import { Chip } from '../ui/Chip';
import { Divider } from '../ui/Divider';
import { Icon } from '../ui/Icon';
import { Text } from '../ui/Text';
import { useTheme } from '../ui/theme';
import { Block, BulletList, PROSE, Paragraphs, openExternal } from './ArticleParts';
import { neighbours, placeOf } from './content/places';
import { ownerAdvice } from './content/hub';
import type { SymptomTree } from './content/trees';
import type { GuideStep, MaintenanceGuide } from './content/types';
import { BuyParts } from './BuyParts';
import { WANTS, guideBuy } from './content/buy';
import { lessonOf } from './content/lessons';
import { partCard, shortName } from './guideNames';
import { useGuideNav } from './nav';

function Fold({ title, note, start, first, children }: { title: string; note?: string; start?: boolean; first?: boolean; children: ReactNode }) {
  const c = useTheme().colors;
  const [open, setOpen] = useState(!!start);
  return (
    <View>
      {first ? null : <Divider />}
      <Pressable
        onPress={() => setOpen(!open)}
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        accessibilityLabel={title}
        style={({ pressed }) => [styles.fold, { backgroundColor: pressed ? c.background : 'transparent' }]}
      >
        <Text variant="subheading" style={styles.flex}>
          {title}
          {note ? <Text variant="caption" tone="muted" tabular>{`  ${note}`}</Text> : null}
        </Text>
        <Icon name={open ? 'chevron-up' : 'chevron-down'} size={20} color={c.textMuted} />
      </Pressable>
      {open ? <View style={styles.body}>{children}</View> : null}
    </View>
  );
}

export function Steps({ steps }: { steps: GuideStep[] }) {
  const { t } = useI18n();
  return (
    <View style={styles.gap20}>
      {steps.map((s) => (
        <View key={s.key} style={styles.gap8}>
          <Text variant="subheading" accessibilityRole="header">
            {s.titleAr ?? t(`common.guides.steps.${s.key}`)}
          </Text>
          {s.body?.length ? <Paragraphs items={s.body} /> : null}
          {s.list?.intro ? <Paragraphs items={[s.list.intro]} /> : null}
          {s.list ? <BulletList items={s.list.items} ordered={s.list.ordered} /> : null}
        </View>
      ))}
    </View>
  );
}

/** «أكواد تقودك إلى هنا»: pick the card, then the code. Nothing while loading or offline. */
function Codes({ slug, first }: { slug: string; first?: boolean }) {
  const c = useTheme().colors;
  const { t, meaning, board } = useFaultText();
  const nav = useGuideNav();
  const [picked, setPicked] = useState(0);
  const res = useApi((signal) => listCodesByGuide(slug, signal), [slug]);
  const boards = res.data ?? [];
  const at = boards[picked] ?? boards[0];
  if (!at) return null;
  return (
    <Fold first={first} title={t('common.guides.tech.codes')} note={String(boards.reduce((n, b) => n + b.codes.length, 0))}>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
        {boards.map((b, i) => (
          <Chip key={`${b.brand.slug}/${b.model.slug}`} label={board(b)} selected={b === at} onPress={() => setPicked(i)} />
        ))}
      </ScrollView>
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
    </Fold>
  );
}

/** The tree written out: every question with how to answer it, then every cause it can lead to. */
function TreeText({ tree }: { tree: SymptomTree }) {
  const nav = useGuideNav();
  const { t } = useI18n();
  return (
    <View style={styles.gap16}>
      {tree.steps.map((s, i) => (
        <View key={s.id} style={styles.gap4}>
          <Text variant="subheading">{`${i + 1}. ${s.askAr}`}</Text>
          <Text variant="body" style={PROSE}>
            {s.howAr}
          </Text>
          <Text variant="caption" tone="muted">
            {s.whyAr}
          </Text>
        </View>
      ))}
      <Text variant="subheading" accessibilityRole="header">
        {t('common.guides.tree.causes')}
      </Text>
      {tree.ends.map((e) => (
        <Pressable key={e.id} disabled={!e.slug && !e.to} onPress={() => (e.to ? nav.openFaults() : e.slug && nav.openGuide(e.slug, 'faults'))} accessibilityRole={e.slug || e.to ? 'button' : 'text'} style={styles.gap4}>
          <Text variant="bodyStrong" tone={e.slug || e.to ? 'link' : 'default'}>
            {e.titleAr}
          </Text>
          <Text variant="caption" style={PROSE}>
            {e.textAr}
          </Text>
        </Pressable>
      ))}
    </View>
  );
}

export function GuideMore({ guide, tree, plain }: { guide: MaintenanceGuide; tree?: SymptomTree; /** The guide's own text is already on the screen (owners' pages). */ plain?: boolean }) {
  const { t, locale } = useI18n();
  const c = useTheme().colors;
  const owner = ownerAdvice(guide);
  const nav = useGuideNav();
  // The customer's app on a complaint: what a rider or owner does comes first, and open. A technician finds it at the end.
  const ownerFirst = !!tree && !!nav.hireTechnician && owner.length > 0;
  const forOwner = (
    <Fold first={ownerFirst} start={ownerFirst} title={t('common.guides.article.owner')}>
      <BulletList items={owner} />
      <Text variant="body" style={PROSE}>
        <Text variant="body" tone="danger" style={[PROSE, { fontWeight: '700' }]}>
          {t('common.guides.article.stopIf')}{' '}
        </Text>
        {guide.stopConditions.join(' ')}
      </Text>
    </Fold>
  );
  return (
    <Block padded={false}>
      {ownerFirst ? forOwner : null}
      <Fold first={!ownerFirst} title={t('common.guides.article.faqTitle')} start={plain}>
        <View style={styles.gap16}>
          {guide.faq.map((f) => (
            <View key={f.q} style={styles.gap4}>
              <Text variant="bodyStrong" style={{ fontWeight: '700' }}>
                {f.q}
              </Text>
              <Text variant="body" style={PROSE}>
                {f.a}
              </Text>
            </View>
          ))}
        </View>
      </Fold>
      <Codes slug={guide.slug} />
      {tree ? (
        <Fold title={t('common.guides.tree.all')}>
          <TreeText tree={tree} />
        </Fold>
      ) : null}
      {plain ? null : (
        <Fold title={t('common.guides.article.detailTitle')}>
          <Paragraphs items={guide.summaryAr} />
          <Steps steps={guide.steps} />
          <Text variant="subheading" accessibilityRole="header">
            {t('common.guides.article.correction')}
          </Text>
          <Paragraphs items={[guide.correctionAr]} />
        </Fold>
      )}
      {plain || ownerFirst || !owner.length ? null : forOwner}
      <Fold title={t('common.guides.article.sourcesTitle')}>
        {guide.sources.map((s) => (
          <Pressable key={s.url} onPress={() => void openExternal(s.url)} accessibilityRole="link" accessibilityLabel={t('common.guides.article.openSource', { title: s.title })} style={styles.source}>
            <View style={styles.flex}>
              <Text variant="label" tone="link">
                {s.title}
              </Text>
              <Text variant="caption" tone="muted">
                {s.scope}
              </Text>
            </View>
            <Icon name="open-outline" size={20} color={c.textMuted} />
          </Pressable>
        ))}
        <Text variant="caption" tone="muted">
          {`${t('common.guides.article.sourcesNote')} ${t('common.guides.article.updated', { date: formatDate(`${guide.updatedAt}T00:00:00Z`, locale) })}`}
        </Text>
      </Fold>
    </Block>
  );
}

/** At the end of what was read: ask for the part or a technician (where the app offers it), then the parts next to it. */
export function GuideEnd({ guide, parts = true }: { guide: MaintenanceGuide; /** The store's products of the part, too. */ parts?: boolean }) {
  const theme = useTheme();
  const c = theme.colors;
  const { t } = useI18n();
  const nav = useGuideNav();
  const { slug } = guide;
  const name = shortName(slug);
  const buy = guideBuy(slug);
  const part = buy[0] ? WANTS[buy[0]].nameAr : undefined;
  const place = placeOf(slug);
  const siblings = place?.parts.filter((x) => x.slug !== slug) ?? [];
  const { prev, next } = neighbours(slug);
  return (
    <View style={styles.gap20}>
      {parts && buy.length && nav.openItem ? (
        <Block>
          <BuyParts wants={buy} title={lessonOf(slug) ? t('common.guides.buy.inStore', { name }) : t('common.guides.buy.related')} note={t('common.guides.buy.from')} />
        </Block>
      ) : null}
      {(part && nav.requestPart) || nav.hireTechnician ? (
        <View style={styles.gap8}>
          {part && nav.requestPart ? <Button label={t('common.guides.article.quick.requestPart', { term: part })} icon="pricetag-outline" variant="outline" fullWidth onPress={() => nav.requestPart?.(part, name)} /> : null}
          {nav.hireTechnician ? <Button label={t('common.guides.article.cta')} icon="construct-outline" variant="outline" fullWidth onPress={() => nav.hireTechnician?.(name)} /> : null}
        </View>
      ) : null}
      {place && siblings.length ? (
        <View style={styles.gap8}>
          <Text variant="label" tone="muted">
            {t('common.guides.article.samePlace', { place: place.nameAr })}
          </Text>
          <View style={styles.wrap}>
            {siblings.map((x) => (
              <Chip key={x.slug} label={shortName(x.slug)} onPress={() => nav.openGuide(x.slug)} />
            ))}
          </View>
        </View>
      ) : null}
      {prev || next ? (
        <View style={styles.pair}>
          {([['prev', prev], ['next', next]] as const).map(([dir, to]) => {
            const card = to ? partCard(to) : null;
            if (!card) return <View key={dir} style={styles.flex} />;
            return (
              <Pressable
                key={dir}
                onPress={() => (nav.swapGuide ?? nav.openGuide)(card.slug)}
                accessibilityRole="button"
                accessibilityLabel={`${t(`common.guides.article.${dir}`)}: ${card.nameAr}`}
                style={({ pressed }) => [styles.flex, styles.near, { backgroundColor: pressed ? c.muted : c.card, borderRadius: theme.radius.lg, borderColor: c.border }]}
              >
                <Image source={{ uri: card.thumb }} style={[styles.thumb, { backgroundColor: c.photo }]} contentFit="contain" cachePolicy="disk" />
                <View style={styles.nearText}>
                  <Text variant="small" tone="muted">
                    {t(`common.guides.article.${dir}`)}
                  </Text>
                  <Text variant="bodyStrong" numberOfLines={1} style={{ fontWeight: '700' }}>
                    {card.nameAr}
                  </Text>
                </View>
              </Pressable>
            );
          })}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  gap4: { gap: 4 },
  gap8: { gap: 8 },
  gap16: { gap: 16 },
  gap20: { gap: 20 },
  fold: { minHeight: 56, flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingVertical: 12 },
  body: { paddingHorizontal: 16, paddingBottom: 16, gap: 12 },
  chips: { gap: 8 },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  code: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 48, paddingVertical: 8 },
  number: { minWidth: 44 },
  source: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 48 },
  pair: { flexDirection: 'row', gap: 12 },
  near: { borderWidth: 1, overflow: 'hidden' },
  thumb: { width: '100%', height: 84 },
  nearText: { paddingHorizontal: 12, paddingVertical: 8 },
});
