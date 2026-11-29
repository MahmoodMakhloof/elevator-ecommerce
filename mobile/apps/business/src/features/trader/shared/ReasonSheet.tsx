import { useEffect, useState } from 'react';
import { View } from 'react-native';
import { Button, Chip, Input, Modal, Text, useI18n, useTheme } from '@montra/core';

export interface ReasonSheetProps<R extends string> {
  visible: boolean;
  onClose: () => void;
  title: string;
  hint?: string;
  /** Chips to pick from; omit for a free-text reason only. */
  reasons?: Array<{ key: R; label: string }>;
  /** Reason key that makes notes mandatory (e.g. OTHER). */
  notesRequiredFor?: R;
  /** Notes mandatory whatever the reason (reject / cancel reason). */
  notesRequired?: boolean;
  notesLabel: string;
  notesPlaceholder?: string;
  notesRequiredMessage?: string;
  submitLabel: string;
  destructive?: boolean;
  onSubmit: (reason: R | null, notes: string) => Promise<void>;
}

/**
 * Bottom sheet for "why?" steps: delivery failure, reject a return, cancel a
 * project order. Chips first (no typing), notes only when needed.
 */
export function ReasonSheet<R extends string>({
  visible,
  onClose,
  title,
  hint,
  reasons,
  notesRequiredFor,
  notesRequired,
  notesLabel,
  notesPlaceholder,
  notesRequiredMessage,
  submitLabel,
  destructive,
  onSubmit,
}: ReasonSheetProps<R>) {
  const { t } = useI18n();
  const theme = useTheme();
  const [reason, setReason] = useState<R | null>(null);
  const [notes, setNotes] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  // Fresh form each time the sheet opens.
  useEffect(() => {
    if (visible) {
      setReason(null);
      setNotes('');
      setError(null);
    }
  }, [visible]);

  const needsNotes = !!notesRequired || (!!notesRequiredFor && reason === notesRequiredFor);

  const submit = async () => {
    if (reasons && !reason) {
      setError(t('trader.common.reasonRequired'));
      return;
    }
    if (needsNotes && !notes.trim()) {
      setError(notesRequiredMessage ?? t('trader.common.detailsRequired'));
      return;
    }
    setBusy(true);
    try {
      await onSubmit(reason, notes.trim());
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      visible={visible}
      onClose={onClose}
      title={title}
      footer={<Button label={submitLabel} onPress={() => void submit()} loading={busy} variant={destructive ? 'destructive' : 'primary'} fullWidth />}
    >
      {hint ? <Text variant="caption">{hint}</Text> : null}
      {reasons ? (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: theme.spacing.sm }} accessibilityRole="radiogroup">
          {reasons.map((r) => (
            <Chip
              key={r.key}
              label={r.label}
              selected={reason === r.key}
              onPress={() => {
                setReason(r.key);
                setError(null);
              }}
            />
          ))}
        </View>
      ) : null}
      <Input
        label={notesLabel}
        placeholder={notesPlaceholder}
        value={notes}
        onChangeText={(v: string) => {
          setNotes(v);
          setError(null);
        }}
        multiline
        maxLength={1000}
      />
      {error ? (
        <Text variant="caption" tone="danger" accessibilityLiveRegion="polite">
          {error}
        </Text>
      ) : null}
    </Modal>
  );
}
