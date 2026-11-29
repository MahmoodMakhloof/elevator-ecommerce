import { useEffect, useState } from 'react';
import { Alert, View } from 'react-native';
import { Button, Modal, Text, useI18n, useTheme, type projectsApi } from '@montra/core';
import { ChoiceChips } from '../shared/ChoiceChips';
import { Stepper } from '../shared/Stepper';
import { unitOptions } from './specOptions';

export interface BomLineDraft {
  title: string;
  quantity: number;
  unit: projectsApi.BomUnit;
}

/**
 * Quantity + unit editor for one BOM line, used both to add a picked catalog
 * item and to edit an existing line (with delete). Only quantity/unit are sent
 * on edit: re-sending the item would pin the line server-side.
 */
export function BomLineSheet({
  visible,
  draft,
  mode,
  onClose,
  onSave,
  onDelete,
}: {
  visible: boolean;
  draft: BomLineDraft | null;
  mode: 'add' | 'edit';
  onClose: () => void;
  onSave: (value: { quantity: number; unit: projectsApi.BomUnit }) => Promise<void>;
  onDelete?: () => Promise<void>;
}) {
  const { t } = useI18n();
  const theme = useTheme();
  const [quantity, setQuantity] = useState(1);
  const [unit, setUnit] = useState<projectsApi.BomUnit>('PCS');
  const [busy, setBusy] = useState<'save' | 'delete' | null>(null);

  useEffect(() => {
    if (draft) {
      setQuantity(draft.quantity);
      setUnit(draft.unit);
    }
  }, [draft]);

  const save = async () => {
    setBusy('save');
    try {
      await onSave({ quantity, unit });
    } finally {
      setBusy(null);
    }
  };

  const confirmDelete = () =>
    Alert.alert(t('projects.bom.deleteTitle'), t('projects.bom.deleteMessage'), [
      { text: t('common.cancel'), style: 'cancel' },
      {
        text: t('common.delete'),
        style: 'destructive',
        onPress: async () => {
          if (!onDelete) return;
          setBusy('delete');
          try {
            await onDelete();
          } finally {
            setBusy(null);
          }
        },
      },
    ]);

  return (
    <Modal
      visible={visible}
      onClose={onClose}
      title={mode === 'add' ? t('projects.bom.addTitle') : t('projects.bom.editTitle')}
      footer={
        <View style={{ gap: theme.spacing.sm }}>
          <Button label={t('common.save')} variant="electric" onPress={save} loading={busy === 'save'} disabled={!!busy} fullWidth />
          {mode === 'edit' && onDelete ? (
            <Button label={t('projects.bom.deleteLine')} variant="ghost" icon="trash-outline" onPress={confirmDelete} loading={busy === 'delete'} disabled={!!busy} fullWidth />
          ) : null}
        </View>
      }
    >
      <View style={{ gap: theme.spacing.lg }}>
        <Text variant="bodyStrong">{draft?.title}</Text>
        <Stepper label={t('projects.bom.quantity')} value={quantity} onChange={setQuantity} min={1} max={100000} />
        <ChoiceChips label={t('projects.bom.unit')} options={unitOptions(t)} value={unit} onChange={(u) => u && setUnit(u)} />
      </View>
    </Modal>
  );
}
