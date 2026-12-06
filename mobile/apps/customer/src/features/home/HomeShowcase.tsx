/**
 * «جرّب مونترا» (v7 motion showcase): the customer features as short scenes
 * that simulate their real flow — tender, open market, technicians, Cabin
 * Studio, store order, used market, assistant. A tap opens the real screen.
 * Only the slide in view plays (FeatureCarousel); «reduce motion» shows each
 * scene's final frame.
 */

import { router, type Href } from 'expo-router';
import {
  AssistantScene,
  CabinScene,
  FeatureCarousel,
  MarketScene,
  StoreScene,
  TechsScene,
  TenderScene,
  UsedScene,
  useI18n,
  type FeatureSlide,
} from '@montra/core';

/** One height for every slide so the cards line up (the tender scene needs the most). */
const H = 304;

export function HomeShowcase() {
  const { t } = useI18n();
  const slide = (key: string, href: Href, render: FeatureSlide['render']): FeatureSlide => ({
    key,
    tag: t(`common.motion.slides.${key}.tag`),
    title: t(`common.motion.slides.${key}.title`),
    render,
    onPress: () => router.push(href),
  });
  const slides: FeatureSlide[] = [
    slide('tender', '/tender', (a) => <TenderScene active={a} height={H} replayable={false} />),
    slide('market', '/request/new', (a) => <MarketScene active={a} height={H} replayable={false} />),
    slide('techs', '/technicians/request', (a) => <TechsScene active={a} height={H} replayable={false} />),
    slide('cabin', '/project/studio', (a) => <CabinScene active={a} height={H} replayable={false} />),
    slide('store', '/shop', (a) => <StoreScene active={a} height={H} replayable={false} />),
    slide('used', '/used', (a) => <UsedScene active={a} height={H} replayable={false} />),
    slide('assistant', '/project/assistant', (a) => <AssistantScene active={a} height={H} replayable={false} />),
  ];
  return <FeatureCarousel title={t('common.motion.slides.title')} slides={slides} />;
}
