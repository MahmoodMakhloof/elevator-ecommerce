/**
 * OWNER: agent "business-factory-shared".
 * The frozen layout (backend FactoryLayout) as a readable build sheet: wall
 * finishes, fixtures with positions, lighting, control panel and the v2 "pro"
 * details. Only sections the customer actually set are shown; a null layout
 * means Montra's recommended standard placement.
 */

import { StyleSheet, View } from 'react-native';
import { Card, SectionHeader, Text, useI18n, type cabinApi, listSeparator } from '@montra/core';
import { InfoRow } from '../shared/InfoRow';
import { enumText, mm, optionText, wallText } from './format';

export function BuildSpec({ layout }: { layout: cabinApi.CabinFactoryLayout | null }) {
  const { t, locale } = useI18n();
  const opt = (ref: cabinApi.CabinOptionRef | null | undefined, fallback: string) => optionText(ref, t, locale, fallback);
  const main = t('factory.spec.mainFinish');
  const steel = t('factory.spec.steel');
  const none = t('factory.spec.none');
  const sep = listSeparator(locale);

  if (!layout) {
    return (
      <Card style={styles.card}>
        <SectionHeader title={t('factory.spec.title')} />
        <Text variant="body">{t('factory.spec.recommended')}</Text>
      </Card>
    );
  }

  const walls = Object.entries(layout.walls ?? {}) as Array<[string, cabinApi.CabinWallTreatment]>;

  return (
    <Card style={styles.card}>
      <SectionHeader title={t('factory.spec.title')} />

      {walls.length ? (
        <View style={styles.block}>
          <Text variant="label">{t('factory.spec.walls')}</Text>
          {walls.map(([wall, w]) => {
            const parts: string[] = [];
            if (w.glass) parts.push(t('factory.spec.glass'));
            else if (w.split) {
              parts.push(t('factory.spec.split', { height: mm(w.split.heightMm), lower: opt(w.split.lowerFinish, main), upper: opt(w.finish, main) }));
            } else parts.push(opt(w.finish, main));
            if (w.panels) parts.push(t('factory.spec.panels', { count: w.panels.count, joint: enumText(t, 'factory.spec.joints', w.panels.joint) }));
            if (w.rail) parts.push(t('factory.spec.rail', { height: mm(w.rail.heightMm), size: mm(w.rail.sizeMm), finish: opt(w.rail.finish, steel) }));
            return <InfoRow key={wall} label={wallText(wall, t)} value={parts.join(' — ')} />;
          })}
        </View>
      ) : null}

      <InfoRow label={t('factory.spec.doorFinish')} value={opt(layout.doorFinish, main)} />
      <InfoRow
        label={t('factory.spec.skirting')}
        value={layout.skirtingMm ? t('factory.spec.skirtingValue', { height: mm(layout.skirtingMm), finish: opt(layout.skirtingFinish, main) }) : none}
      />
      <InfoRow
        label={t('factory.spec.handrail')}
        value={
          layout.handrail && layout.handrail.walls.length
            ? [
                t('factory.spec.handrailValue', { walls: layout.handrail.walls.map((w) => wallText(w, t)).join(sep), height: mm(layout.handrail.heightMm) }),
                layout.handrailStyle
                  ? `${t('factory.spec.handrailStyle', { profile: enumText(t, 'factory.spec.profiles', layout.handrailStyle.profile), diameter: mm(layout.handrailStyle.diameterMm) })} — ${opt(layout.handrailStyle.finish, steel)}`
                  : null,
              ]
                .filter(Boolean)
                .join('\n')
            : none
        }
      />

      <InfoRow label={t('factory.spec.mirrors')}>
        <View style={styles.flex}>
          {layout.mirrors.length ? (
            layout.mirrors.map((m, i) => (
              <Text key={i} variant="bodyStrong">
                {t('factory.spec.mirrorItem', { wall: wallText(m.wall, t), offset: mm(m.offsetMm), width: mm(m.widthMm), height: mm(m.heightMm), bottom: mm(m.bottomMm) })}
              </Text>
            ))
          ) : (
            <Text variant="bodyStrong">{none}</Text>
          )}
          {layout.mirrorStyle ? (
            <Text variant="caption">
              {t('factory.spec.mirrorStyle', {
                shape: enumText(t, 'factory.spec.shapes', layout.mirrorStyle.shape),
                frame: enumText(t, 'factory.spec.mirrorFrames', layout.mirrorStyle.frame),
                tint: enumText(t, 'factory.spec.tints', layout.mirrorStyle.tint),
              })}
            </Text>
          ) : null}
        </View>
      </InfoRow>

      {layout.featurePanels.length ? (
        <InfoRow label={t('factory.spec.featurePanels')}>
          <View style={styles.flex}>
            {layout.featurePanels.map((p, i) => (
              <Text key={i} variant="bodyStrong">
                {t('factory.spec.featurePanelItem', { wall: wallText(p.wall, t), offset: mm(p.offsetMm), width: mm(p.widthMm), finish: opt(p.finish, t('factory.spec.contrast')) })}
                {p.led ? ` (${t('factory.spec.led')})` : ''}
              </Text>
            ))}
          </View>
        </InfoRow>
      ) : null}

      {layout.lighting ? (
        <InfoRow
          label={t('factory.spec.lighting')}
          value={[
            t('factory.spec.lightingValue', { temperature: enumText(t, 'factory.spec.temperatures', layout.lighting.temperature), brightness: layout.lighting.brightness }),
            layout.lighting.cove ? t('factory.spec.cove') : null,
          ]
            .filter(Boolean)
            .join('\n')}
        />
      ) : null}

      {layout.ceiling ? (
        <InfoRow
          label={t('factory.spec.ceiling')}
          value={[
            layout.ceiling.lights ? t('factory.spec.ceilingLights', { layout: enumText(t, 'factory.spec.lightLayouts', layout.ceiling.lights.layout) }) : null,
            layout.ceiling.dropMm ? t('factory.spec.ceilingDrop', { drop: mm(layout.ceiling.dropMm) }) : null,
            layout.ceiling.frameFinish ? opt(layout.ceiling.frameFinish, none) : null,
          ]
            .filter(Boolean)
            .join('\n') || none}
        />
      ) : null}

      {layout.floor ? (
        <InfoRow
          label={t('factory.spec.floor')}
          value={`${t('factory.spec.floorValue', { pattern: enumText(t, 'factory.spec.patterns', layout.floor.pattern), border: mm(layout.floor.borderMm) })}${
            layout.floor.borderFinish ? ` — ${opt(layout.floor.borderFinish, none)}` : ''
          }`}
        />
      ) : null}

      {layout.carDoor ? (
        <InfoRow
          label={t('factory.spec.carDoor')}
          value={[
            enumText(t, 'factory.spec.doorStyles', layout.carDoor.style),
            layout.carDoor.vision ? t('factory.spec.vision', { width: mm(layout.carDoor.vision.widthMm), height: mm(layout.carDoor.vision.heightMm) }) : null,
            layout.carDoor.frameFinish ? opt(layout.carDoor.frameFinish, steel) : null,
          ]
            .filter(Boolean)
            .join(' — ')}
        />
      ) : null}

      {layout.corners ? (
        <InfoRow label={t('factory.spec.corners')} value={`${enumText(t, 'factory.spec.cornerProfiles', layout.corners.profile)} — ${opt(layout.corners.finish, steel)}`} />
      ) : null}

      {layout.cop ? (
        <InfoRow
          label={t('factory.spec.cop')}
          value={`${t('factory.spec.copValue', {
            buttons: enumText(t, 'factory.spec.buttons', layout.cop.buttons),
            display: enumText(t, 'factory.spec.displays', layout.cop.display),
          })}${layout.cop.braille ? ` — ${t('factory.spec.braille')}` : ''}`}
        />
      ) : null}

      {layout.landing ? (
        <InfoRow
          label={t('factory.spec.landing')}
          value={t('factory.spec.landingValue', {
            frame: enumText(t, 'factory.spec.frames', layout.landing.frame),
            lop: enumText(t, 'factory.spec.lopStyles', layout.landing.lop.style),
            side: enumText(t, 'factory.spec.sides', layout.landing.lop.side),
            indicator: enumText(t, 'factory.spec.indicators', layout.landing.indicator),
          })}
        />
      ) : null}
    </Card>
  );
}

const styles = StyleSheet.create({
  card: { gap: 6 },
  block: { gap: 2 },
  flex: { flex: 1, gap: 2 },
});
