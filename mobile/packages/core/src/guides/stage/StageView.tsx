/**
 * The model in its place at the top of a guide: its picture at once, then the live 3D page over it. One finger turns
 * it, two bring it closer; the expand button gives it the whole screen. Where the 3D cannot be shown the numbers stand
 * on the picture and are tapped there, and «3D» opens the model in the browser.
 */
import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { BackHandler, Pressable, StyleSheet, View, type LayoutChangeEvent } from 'react-native';
import { useFocusEffect } from 'expo-router';
import { Image } from 'expo-image';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useI18n } from '../../i18n/I18nProvider';
import { Icon } from '../../ui/Icon';
import type { IconName } from '../../ui/iconMap';
import { Text } from '../../ui/Text';
import { elevation, useTheme } from '../../ui/theme';
import { openExternal } from '../ArticleParts';
import { apart as spaced } from '../content/apart';
import { GUIDE_VIEWS, type GuideSpots } from '../content/views';
import { useGuideNav } from '../nav';
import { modelPage, partPoster } from './pictures';
import type { Pin } from './protocol';
import type { Stage } from './useStage';

const WIDE = 4 / 3;
const TOOL = 40;
const MARK = 28;

/** The numbers of a piece: `lining` also stands for lining_l and lining_r. */
const spotOf = (spots: GuideSpots, key: string) => spots[key] ?? spots[Object.keys(spots).find((k) => k.startsWith(`${key}_`)) ?? ''];

export function StageView({
  stage,
  height,
  pins = [],
  aspect = WIDE,
  caption,
  always,
  onPlace,
  room,
  onFull,
}: {
  stage: Stage;
  height: number;
  /** Numbered pieces, for the picture; the 3D page draws its own. */
  pins?: Pin[];
  /** Of the resting picture: the whole lift stands upright. */
  aspect?: number;
  /** Over the lower edge in full screen, where the lists are out of sight: the piece in hand, or the moment of the movement. */
  caption?: (full: boolean) => ReactNode;
  /** Shows the caption in the small frame as well. */
  always?: boolean;
  /** Named places of the lift, for the picture. */
  onPlace?: { items: Pin[]; choose: (key: string) => void };
  /** Standing in a list that scrolls: the height it grows to in full screen, where it cannot cover its parent. */
  room?: number;
  onFull?: (full: boolean) => void;
}) {
  const theme = useTheme();
  const c = theme.colors;
  const { t } = useI18n();
  const { model, web, onMessage, gone } = stage;
  const { webView: Web } = useGuideNav();
  const insets = useSafeAreaInsets();
  const [focused, setFocused] = useState(true);
  const [failed, setFailed] = useState(false);
  const [full, setWhole] = useState(false);
  const setFull = useCallback(
    (on: boolean) => {
      setWhole(on);
      onFull?.(on);
    },
    [onFull],
  );
  const [box, setBox] = useState({ w: 0, h: 0 });
  const uri = modelPage(model.key);

  // One live model at a time: a screen left behind goes back to its picture and gives its memory up.
  useFocusEffect(
    useCallback(() => {
      setFocused(true);
      return () => {
        setFocused(false);
        gone();
      };
    }, [gone]),
  );
  useEffect(() => {
    if (!full) return;
    const back = BackHandler.addEventListener('hardwareBackPress', () => {
      setFull(false);
      return true;
    });
    return () => back.remove();
  }, [full, setFull]);
  const fail = () => {
    setFailed(true);
    gone();
  };

  const view = GUIDE_VIEWS[model.key];
  const close = stage.view ? view?.viewSpots?.[stage.view] : undefined;
  const apart = stage.open && !!view?.openSpots;
  const spots = (apart ? view?.openSpots : (close ?? view?.spots)) ?? {};
  const shape = close ? WIDE : aspect;
  const live = !!Web && !failed && focused;
  /** In full screen the phone's own buttons lie over the lower edge. */
  const edge = full ? insets.bottom : 0;
  const frame = [StyleSheet.absoluteFill, { bottom: edge }];
  // The picture fits the frame whole; its numbers are placed on the picture, not the frame.
  const tall = box.h - edge;
  const pw = Math.min(box.w, tall * shape);
  const ph = pw / shape;
  const words = full || always ? caption?.(full) : null;
  const named = !!onPlace && !stage.view;
  // Numbers on pieces that touch step aside for each other.
  const marks =
    !stage.there && box.w > 0
      ? spaced(
          (named ? onPlace.items : pins).flatMap((p) => {
            const at = spotOf(spots, p.key);
            return at ? [{ p, x: (box.w - pw) / 2 + at[0] * pw, y: (tall - ph) / 2 + at[1] * ph }] : [];
          }),
          MARK + 2,
        )
      : [];

  return (
    <View
      style={[full ? (room ? { height: room } : [StyleSheet.absoluteFill, styles.full]) : { height }, { backgroundColor: c.photo }]}
      onLayout={(e: LayoutChangeEvent) => setBox({ w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height })}
    >
      <Image
        source={{ uri: partPoster(model.key, apart ? '-parts' : close ? `-${stage.view}` : '') }}
        style={frame}
        contentFit="contain"
        cachePolicy="disk"
        transition={150}
        accessibilityLabel={model.altAr}
      />
      {/* Positions are measured from the left on the picture whatever the language. */}
      <View pointerEvents="box-none" style={[StyleSheet.absoluteFill, styles.ltr]}>
        {marks.map(({ p, x, y }) => {
          const on = stage.picked === p.key;
          return (
            <Pressable
              key={p.key}
              onPress={() => (named ? onPlace?.choose(p.label) : stage.pick(p.key))}
              accessibilityRole="button"
              accessibilityState={{ selected: on }}
              accessibilityLabel={named ? p.label : `${p.n}. ${p.label}`}
              hitSlop={8}
              style={[styles.mark, { start: x - MARK / 2, top: y - MARK / 2, backgroundColor: on ? c.action : c.ink, borderColor: c.photo }]}
            >
              <Text variant="small" tabular style={{ color: c.onInk, fontWeight: '700' }}>
                {String(p.n)}
              </Text>
            </Pressable>
          );
        })}
      </View>
      {live && Web ? (
        <Web
          ref={web}
          source={{ uri }}
          style={[frame, { backgroundColor: 'transparent', opacity: stage.there ? 1 : 0 }]}
          onMessage={(e) => onMessage(e.nativeEvent.data)}
          onError={fail}
          onHttpError={(e) => e.nativeEvent.statusCode >= 400 && fail()}
          onRenderProcessGone={fail}
          onContentProcessDidTerminate={fail}
          onShouldStartLoadWithRequest={(e) => e.url.split(/[?#]/)[0] === uri}
          originWhitelist={['https://*', 'http://*']}
          scrollEnabled={false}
          bounces={false}
          overScrollMode="never"
          setSupportMultipleWindows={false}
          textInteractionEnabled={false}
          androidLayerType="hardware"
          accessibilityLabel={model.altAr}
        />
      ) : null}

      <View pointerEvents="box-none" style={styles.tools}>
        {live ? (
          <Tool icon={full ? 'close' : 'resize-outline'} label={full ? t('common.guides.stage.shrink') : t('common.guides.stage.expand')} onPress={() => setFull(!full)} />
        ) : (
          <Tool icon="cube-outline" text="3D" label={t('common.guides.stage.browser')} onPress={() => void openExternal(uri)} />
        )}
      </View>
      {/* Above the page's own row of buttons. */}
      {words ? (
        <View pointerEvents="box-none" style={[styles.caption, { bottom: edge + (stage.there ? 56 : 8) }]}>
          <View style={[styles.captionCard, { backgroundColor: c.card, borderRadius: theme.radius.md }, elevation(2)]}>{words}</View>
        </View>
      ) : null}
    </View>
  );
}

function Tool({ icon, text, label, onPress }: { icon: IconName; text?: string; label: string; onPress: () => void }) {
  const theme = useTheme();
  const c = theme.colors;
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      hitSlop={4}
      style={({ pressed }) => [styles.tool, { backgroundColor: pressed ? c.muted : c.card, borderRadius: theme.radius.sm, borderColor: c.border }]}
    >
      <Icon name={icon} size={20} color={c.text} />
      {text ? (
        <Text variant="label" style={{ fontWeight: '700' }}>
          {text}
        </Text>
      ) : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  full: { zIndex: 20, elevation: 20 },
  ltr: { direction: 'ltr' },
  mark: { position: 'absolute', width: MARK, height: MARK, borderRadius: MARK / 2, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  tools: { position: 'absolute', top: 8, end: 8, gap: 8 },
  tool: { minWidth: TOOL, height: TOOL, paddingHorizontal: 9, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, borderWidth: 1 },
  caption: { position: 'absolute', start: 8, end: 8 },
  captionCard: { paddingHorizontal: 16, paddingVertical: 12 },
});
