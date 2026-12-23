/**
 * «ما يمكنك فعله» (v7 motion showcase, business app): what the account can
 * do, as short scenes of the real flows; a tap opens the real screen.
 * Trader: quick quote, sealed bid, order flow, team. Factory: cabin making,
 * team. Only the slide in view plays; «reduce motion» shows final frames.
 */

import { router, type Href } from 'expo-router';
import {
  FactoryScene,
  FeatureCarousel,
  OrdersFlowScene,
  QuickQuoteScene,
  SealedBidScene,
  TeamScene,
  pilotApi,
  useI18n,
  type FeatureSlide,
} from '@montra/core';
import { usePilot } from './usePilot';

const H = 262;

/** `onOpen` runs before a screen opens (the account shows this in a sheet, which must close first). */
export function BusinessShowcase({ mode, onOpen }: { mode: 'trader' | 'factory'; onOpen?: () => void }) {
  const { t } = useI18n();
  const pilot = usePilot();
  const slide = (key: string, href: Href, render: FeatureSlide['render']): FeatureSlide => ({
    key,
    tag: t(`common.motion.biz.${key}.tag`),
    title: t(`common.motion.biz.${key}.title`),
    render,
    onPress: () => {
      onOpen?.();
      router.push(href);
    },
  });
  const slides: FeatureSlide[] =
    mode === 'factory'
      ? [
          slide('factory', '/factory/cabin-orders', (a) => <FactoryScene active={a} height={H} replayable={false} />),
          slide('team', '/(factory)/team', (a) => <TeamScene active={a} height={H} replayable={false} />),
        ]
      : [
          slide('quote', '/trader/market', (a) => <QuickQuoteScene active={a} height={H} replayable={false} />),
          ...(pilotApi.isSectionOpen(pilot, 'tenders') ? [slide('bid', '/tenders', (a) => <SealedBidScene active={a} height={H} replayable={false} />)] : []),
          slide('orders', '/trader/orders', (a) => <OrdersFlowScene active={a} height={H} replayable={false} />),
          slide('team', '/(trader)/team', (a) => <TeamScene active={a} height={H} replayable={false} />),
        ];
  return <FeatureCarousel slides={slides} inset={16} />;
}
