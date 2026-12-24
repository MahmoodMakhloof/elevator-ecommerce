import { useState } from 'react';
import { Image, Pressable, StyleSheet, View } from 'react-native';
import {
  Button,
  Card,
  EmptyState,
  Icon,
  Text,
  apiErrorMessage,
  assetUrl,
  formatMoney,
  localizedName,
  projectsApi,
  toast,
  useI18n,
  useTheme,
} from '@montra/core';
import { ItemPickerSheet } from '../shared/ItemPickerSheet';
import { BomLineSheet, type BomLineDraft } from './BomLineSheet';

/**
 * Bill of materials. While the BOM is a draft each line is tappable (edit
 * quantity / unit, delete) and catalog items can be added; once confirmed or
 * awarded the list is read-only, exactly like the web BOMTable.
 */
export function BomList({
  projectId,
  items,
  editable,
  onChanged,
  estimates,
}: {
  projectId: string;
  items: projectsApi.BomItem[];
  editable: boolean;
  onChanged: () => Promise<void> | void;
  /** «تقديري» line totals by bom item id (null = «غير متاح»); omit to hide. */
  estimates?: Record<string, number | null> | null;
}) {
  const { t, locale } = useI18n();
  const theme = useTheme();
  const c = theme.colors;
  const [picker, setPicker] = useState(false);
  const [adding, setAdding] = useState<projectsApi.CatalogItem | null>(null);
  const [editing, setEditing] = useState<projectsApi.BomItem | null>(null);

  const lineTitle = (line: projectsApi.BomItem) => (line.item ? localizedName(line.item, locale) : line.productRole);

  const draft: BomLineDraft | null = adding
    ? { title: localizedName(adding, locale), quantity: 1, unit: 'PCS' }
    : editing
      ? { title: lineTitle(editing), quantity: editing.quantity, unit: editing.unit }
      : null;

  const run = async (fn: () => Promise<unknown>, okKey: string, failKey: string) => {
    try {
      await fn();
      toast.success(t(okKey));
      setAdding(null);
      setEditing(null);
      await onChanged();
    } catch (err) {
      toast.error(apiErrorMessage(err, t(failKey)));
    }
  };

  return (
    <View style={{ gap: theme.spacing.sm }}>
      {items.length === 0 ? (
        <EmptyState icon="list-outline" title={t('projects.bom.empty')} message={editable ? t('projects.bom.emptyHint') : undefined} />
      ) : (
        <Card padded={false}>
          {items.map((line, i) => {
            const img = assetUrl(line.item?.images?.[0]);
            const title = lineTitle(line);
            const qty = `${line.quantity} ${t(`projects.spec.unit.${line.unit}`)}`;
            const content = (
              <>
                <View style={[styles.thumb, { backgroundColor: img ? c.photo : c.muted, borderRadius: theme.radius.md }]}>
                  {img ? (
                    <Image source={{ uri: img }} style={styles.thumb} accessibilityIgnoresInvertColors />
                  ) : (
                    <Icon name="cube-outline" size={20} color={c.textMuted} />
                  )}
                </View>
                <View style={{ flex: 1, gap: 2 }}>
                  <Text variant="bodyStrong" numberOfLines={2}>
                    {title}
                  </Text>
                  <Text variant="caption">{t(`projects.spec.category.${line.category}`)}</Text>
                  {estimates ? (
                    <Text variant="caption">
                      {typeof estimates[line.id] === 'number' && (estimates[line.id] as number) > 0
                        ? t('projects.bomTool.lineEstimate', { value: formatMoney(estimates[line.id] as number, projectsApi.DEFAULT_CURRENCY, 0, locale) })
                        : t('projects.bomTool.lineEstimateNa')}
                    </Text>
                  ) : null}
                </View>
                <Text variant="label" style={{ writingDirection: 'ltr' }}>
                  {qty}
                </Text>
                {editable ? <Icon name="create-outline" size={18} color={c.textMuted} /> : null}
              </>
            );
            const rowStyle = [styles.row, { gap: theme.spacing.md, padding: theme.spacing.md }, i > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: c.border }];
            return editable ? (
              <Pressable
                key={line.id}
                onPress={() => setEditing(line)}
                accessibilityRole="button"
                accessibilityLabel={t('projects.bom.editA11y', { name: title, qty })}
                style={({ pressed }) => [rowStyle, pressed && { backgroundColor: c.muted }]}
              >
                {content}
              </Pressable>
            ) : (
              <View key={line.id} style={rowStyle} accessible accessibilityLabel={`${title}, ${qty}`}>
                {content}
              </View>
            );
          })}
        </Card>
      )}
      {editable ? (
        <Button label={t('projects.bom.add')} icon="add-circle-outline" variant="outline" onPress={() => setPicker(true)} fullWidth />
      ) : null}

      <ItemPickerSheet
        visible={picker}
        onClose={() => setPicker(false)}
        title={t('projects.bom.addTitle')}
        onPick={(item) => {
          setPicker(false);
          setAdding(item);
        }}
      />
      <BomLineSheet
        visible={!!draft}
        draft={draft}
        mode={adding ? 'add' : 'edit'}
        onClose={() => {
          setAdding(null);
          setEditing(null);
        }}
        onSave={async ({ quantity, unit }) => {
          if (adding) {
            const item = adding;
            await run(() => projectsApi.addBomItem(projectId, { itemId: item.id, quantity, unit }), 'projects.bom.added', 'projects.bom.saveFailed');
          } else if (editing) {
            const line = editing;
            await run(() => projectsApi.updateBomItem(projectId, line.id, { quantity, unit }), 'projects.bom.updated', 'projects.bom.saveFailed');
          }
        }}
        onDelete={
          editing
            ? async () => {
                const line = editing;
                await run(() => projectsApi.removeBomItem(projectId, line.id), 'projects.bom.deleted', 'projects.bom.saveFailed');
              }
            : undefined
        }
      />
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', minHeight: 64 },
  thumb: { width: 44, height: 44, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' },
});
