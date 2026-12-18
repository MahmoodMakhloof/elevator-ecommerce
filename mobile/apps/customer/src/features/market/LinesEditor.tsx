/**
 * "More items in the same request": extra parts or services, each a name,
 * a kind (part/service), a quantity and optional notes. Traders then price
 * the request line by line (طلب عرض سعر بعدة بنود).
 */

import { Pressable, StyleSheet, View } from 'react-native';
import { Button, Card, Chip, Icon, Input, MAX_REQUEST_LINES, Text, toast, useI18n, useTheme, useMarketCopy } from '@montra/core';
import { looksLikeContact } from './contactHint';
import { newPhotoKey, type DraftLine } from './draft';
import { QuantityStepper } from './QuantityStepper';

interface Props {
  lines: DraftLine[];
  onChange: (lines: DraftLine[]) => void;
}

export function LinesEditor({ lines, onChange }: Props) {
  const theme = useTheme();
  const { t } = useI18n();
  const { t: mt } = useMarketCopy();
  const max = MAX_REQUEST_LINES - 1; // the main item is line 1
  const set = (key: string, patch: Partial<DraftLine>) => onChange(lines.map((l) => (l.key === key ? { ...l, ...patch } : l)));

  const add = () => {
    if (lines.length >= max) {
      toast.info(t('market.lines.max', { max: MAX_REQUEST_LINES }));
      return;
    }
    onChange([...lines, { key: newPhotoKey(), kind: 'PART', name: '', quantity: 1, notes: '' }]);
  };

  return (
    <View style={styles.gap}>
      <Text variant="subheading">{t('market.lines.title')}</Text>
      <Text variant="caption">{t('market.lines.hint')}</Text>
      {lines.map((l, i) => {
        const no = i + 2;
        return (
          <Card key={l.key}>
            <View style={styles.gap}>
              <View style={styles.head}>
                <Text variant="label" style={styles.flex}>{t('market.lines.item', { no })}</Text>
                <Chip label={t('market.lines.part')} selected={l.kind === 'PART'} onPress={() => set(l.key, { kind: 'PART' })} />
                <Chip label={t('market.lines.service')} selected={l.kind === 'SERVICE'} onPress={() => set(l.key, { kind: 'SERVICE' })} />
                <Pressable
                  onPress={() => onChange(lines.filter((x) => x.key !== l.key))}
                  hitSlop={8}
                  accessibilityRole="button"
                  accessibilityLabel={t('market.lines.remove', { no })}
                  style={styles.remove}
                >
                  <Icon name="trash-outline" size={20} color={theme.colors.danger} />
                </Pressable>
              </View>
              <Input
                placeholder={t('market.lines.namePlaceholder')}
                accessibilityLabel={t('market.lines.item', { no })}
                value={l.name}
                maxLength={200}
                onChangeText={(name) => set(l.key, { name })}
                hint={looksLikeContact(l.name) ? mt('market.new.contactHint') : undefined}
              />
              <QuantityStepper value={l.quantity} max={100000} onChange={(quantity) => set(l.key, { quantity })} />
              <Input
                placeholder={t('market.lines.notesPlaceholder')}
                accessibilityLabel={t('market.lines.notesPlaceholder')}
                value={l.notes}
                maxLength={1000}
                multiline
                onChangeText={(notes) => set(l.key, { notes })}
                hint={looksLikeContact(l.notes) ? mt('market.new.contactHint') : undefined}
              />
            </View>
          </Card>
        );
      })}
      <Button label={t('market.lines.add')} variant="outline" icon="add-circle-outline" fullWidth disabled={lines.length >= max} onPress={add} />
    </View>
  );
}

const styles = StyleSheet.create({
  gap: { gap: 10 },
  head: { flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' },
  flex: { flex: 1 },
  remove: { minWidth: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center' },
});
