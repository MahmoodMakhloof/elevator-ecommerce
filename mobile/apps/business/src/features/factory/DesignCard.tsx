/**
 * OWNER: agent "business-factory-shared".
 * The lift and cabin as ordered: model, type, load, inside size, doors (wall,
 * opening, size, offset), control-panel cut-out and the chosen materials,
 * all frozen on the order at placement so later catalog edits never change
 * the job. The API exposes no design image or 3D link to factories, so the
 * card says so instead of leaving a gap.
 */

import { StyleSheet, View } from 'react-native';
import { Card, formatDate, Divider, SectionHeader, Text, useI18n, type cabinApi, listSeparator } from '@montra/core';
import { InfoRow } from '../shared/InfoRow';
import { dimensionsText, doorOpeningText, doorsText, elevatorTypeText, mm, modelName, pickName, ratedLoadText, wallText } from './format';

export function SummaryCard({ order }: { order: cabinApi.CabinOrder }) {
  const { t, locale } = useI18n();
  const d = order.design;
  return (
    <Card style={styles.card}>
      <SectionHeader title={t('factory.detail.summary')} />
      <InfoRow label={t('factory.detail.orderNumber')} value={order.orderNumber} ltr />
      <InfoRow label={t('factory.detail.placedOn')} value={formatDate(order.createdAt, locale)} />
      <InfoRow label={t('factory.detail.model')} value={modelName(d, t, locale)} />
      {d?.name ? <InfoRow label={t('factory.detail.designName')} value={d.name} /> : null}
      <InfoRow label={t('factory.detail.elevatorType')} value={elevatorTypeText(d, t)} />
      <InfoRow label={t('factory.detail.ratedLoad')} value={ratedLoadText(d, t)} />
      <InfoRow label={t('factory.detail.dimensions')} value={dimensionsText(d, t)} />
      <InfoRow label={t('factory.detail.doors')} value={doorsText(d, t)} />
      {d?.estimatedLeadTimeDays ? <InfoRow label={t('factory.detail.leadTime')} value={t('factory.units.days', { count: d.estimatedLeadTimeDays })} /> : null}
    </Card>
  );
}

export function DesignCard({ design }: { design: cabinApi.CabinOrderDesign }) {
  const { t, locale } = useI18n();

  // Group the lines by option group so the sheet reads "Walls: X", "Floor: Y".
  const groups = new Map<string, { name: string; options: string[] }>();
  for (const line of design.lines ?? []) {
    const key = line.groupCode ?? line.groupName ?? '';
    const name = pickName(line.groupName, line.groupNameAr, locale) || key;
    const option = pickName(line.optionName, line.optionNameAr, locale);
    if (!option) continue;
    const g = groups.get(key) ?? { name, options: [] };
    g.options.push(option);
    groups.set(key, g);
  }

  return (
    <Card style={styles.card}>
      <SectionHeader title={t('factory.detail.design')} />
      <Text variant="caption">{t('factory.detail.preview')}</Text>

      <Text variant="label">{t('factory.detail.options')}</Text>
      {groups.size === 0 ? (
        <Text variant="caption">{t('factory.detail.noOptions')}</Text>
      ) : (
        [...groups.values()].map((g) => <InfoRow key={g.name} label={g.name} value={g.options.join(listSeparator(locale))} />)
      )}

      <Divider />
      <Text variant="label">{t('factory.detail.doorPlacements')}</Text>
      {design.doorPlacements.map((door, i) => {
        const vars = {
          n: i + 1,
          wall: wallText(door.wall, t),
          opening: doorOpeningText(door.opening, t, design.elevatorType),
          width: mm(door.widthMm),
          height: mm(door.heightMm),
          offset: mm(door.offsetMm),
        };
        return (
          <Text key={`${door.wall}-${i}`} variant="body">
            • {door.heightMm ? t('factory.detail.doorItemHeight', vars) : t('factory.detail.doorItem', vars)}
          </Text>
        );
      })}

      {design.copPlacement ? (
        <View style={styles.block}>
          <Text variant="label">{t('factory.detail.copPlacement')}</Text>
          <Text variant="body">
            {t('factory.detail.copValue', {
              wall: wallText(design.copPlacement.wall, t),
              offset: mm(design.copPlacement.offsetMm),
              width: mm(design.copPlacement.widthMm),
            })}
          </Text>
        </View>
      ) : null}
    </Card>
  );
}

const styles = StyleSheet.create({
  card: { gap: 6 },
  block: { gap: 2, marginTop: 6 },
});
