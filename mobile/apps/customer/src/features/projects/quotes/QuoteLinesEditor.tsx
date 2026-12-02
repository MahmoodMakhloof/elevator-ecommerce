import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { Button, Card, Icon, Text, localizedName, useI18n, useTheme, projectsApi } from '@montra/core';
import { ItemPickerSheet } from '../shared/ItemPickerSheet';
import { Stepper } from '../shared/Stepper';

export interface QuoteDraftLine {
  item: projectsApi.CatalogItem;
  quantity: number;
}

/**
 * The parts to price: picked from the catalog (the backend snapshots the
 * catalog item, so free-text lines are not possible), each with a quantity.
 */
export function QuoteLinesEditor({ lines, onChange }: { lines: QuoteDraftLine[]; onChange: (lines: QuoteDraftLine[]) => void }) {
  const { t, locale } = useI18n();
  const theme = useTheme();
  const [picker, setPicker] = useState(false);
  const full = lines.length >= projectsApi.MAX_QUOTE_LINES;

  return (
    <View style={{ gap: theme.spacing.md }}>
      {lines.map((line, i) => {
        const name = localizedName(line.item, locale);
        return (
          <Card key={line.item.id}>
            <View style={{ gap: theme.spacing.sm }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: theme.spacing.sm }}>
                <Text variant="bodyStrong" style={{ flex: 1 }} numberOfLines={2}>
                  {name}
                </Text>
                <Pressable
                  onPress={() => onChange(lines.filter((_, j) => j !== i))}
                  accessibilityRole="button"
                  accessibilityLabel={t('projects.quotes.form.removeLine', { name })}
                  hitSlop={8}
                  style={{ padding: 8 }}
                >
                  <Icon name="trash-outline" size={20} color={theme.colors.danger} />
                </Pressable>
              </View>
              <Stepper
                label={t('projects.bom.quantity')}
                value={line.quantity}
                min={1}
                max={projectsApi.MAX_QUOTE_LINE_QUANTITY}
                onChange={(quantity) => onChange(lines.map((l, j) => (j === i ? { ...l, quantity } : l)))}
              />
            </View>
          </Card>
        );
      })}
      <Button label={t('projects.quotes.form.addPart')} icon="add-circle-outline" variant="outline" onPress={() => setPicker(true)} disabled={full} fullWidth />
      <ItemPickerSheet
        visible={picker}
        onClose={() => setPicker(false)}
        title={t('projects.quotes.form.addPart')}
        excludeIds={lines.map((l) => l.item.id)}
        onPick={(item) => {
          setPicker(false);
          onChange([...lines, { item, quantity: 1 }]);
        }}
      />
    </View>
  );
}
