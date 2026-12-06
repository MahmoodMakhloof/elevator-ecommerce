/**
 * Record / stop / play / delete a voice note. The file stays on the device
 * and is uploaded when the request is sent (one upload, only if kept).
 * Many technicians would rather say "Montanari machine, 10 horse, the old
 * model" than type it.
 */

import { useEffect, useRef } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Icon, MAX_VOICE_SECONDS, Text, elevation, explainPermissionDenied, toast, useI18n, useTheme, useVoiceRecorder, VoiceNotePlayer } from '@montra/core';

interface Props {
  uri: string | null;
  onChange: (uri: string | null) => void;
  /** Start recording once on mount (home "record a voice note" shortcut). */
  autoStart?: boolean;
}

function mmss(sec: number): string {
  return `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`;
}

export function VoiceNoteField({ uri, onChange, autoStart }: Props) {
  const theme = useTheme();
  const { t } = useI18n();
  const rec = useVoiceRecorder();
  const c = theme.colors;
  const started = useRef(false);

  const start = async () => {
    const result = await rec.start();
    if (result === 'denied') explainPermissionDenied('mic');
    else if (result === 'failed') toast.error(t('common.media.recordFailed'));
  };

  const stop = async () => {
    const out = await rec.stop().catch(() => null);
    if (out) onChange(out);
  };

  useEffect(() => {
    if (autoStart && !started.current && !uri) {
      started.current = true;
      void start();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoStart]);

  // The recorder auto-stops at the time limit; pick up its file.
  useEffect(() => {
    if (!rec.recording && rec.uri && rec.uri !== uri) onChange(rec.uri);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rec.recording, rec.uri]);

  if (rec.recording) {
    return (
      <Pressable
        onPress={() => void stop()}
        accessibilityRole="button"
        accessibilityLabel={t('common.media.stopRecording')}
        accessibilityHint={t('common.media.recording', { seconds: rec.durationSec })}
        style={[styles.row, { backgroundColor: c.dangerSoft, borderRadius: theme.radius.lg }]}
      >
        <View style={[styles.circle, { backgroundColor: c.danger }]}>
          <Icon name="stop" size={22} color={c.onDanger} />
        </View>
        <View style={styles.flex}>
          <Text variant="bodyStrong" tone="danger">
            {t('market.new.recordingNow')}
          </Text>
          <Text variant="caption" tabular>{`${mmss(rec.durationSec)} / ${mmss(MAX_VOICE_SECONDS)}`}</Text>
        </View>
        <Text variant="label" tone="danger">
          {t('common.media.stopRecording')}
        </Text>
      </Pressable>
    );
  }

  if (uri) {
    return (
      <VoiceNotePlayer
        uri={uri}
        onDelete={() => {
          rec.reset();
          onChange(null);
        }}
      />
    );
  }

  return (
    <Pressable
      onPress={() => void start()}
      accessibilityRole="button"
      accessibilityLabel={t('common.media.recordVoice')}
      style={({ pressed }) => [
        styles.row,
        { backgroundColor: pressed ? c.background : c.card, borderRadius: theme.radius.lg },
        elevation(1),
      ]}
    >
      <View style={[styles.circle, { backgroundColor: c.actionSoft }]}>
        <Icon name="mic-outline" size={22} color={c.actionText} />
      </View>
      <View style={styles.flex}>
        <Text variant="label">{t('common.media.recordVoice')}</Text>
        <Text variant="small" tone="muted">{t('market.new.voiceHint')}</Text>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12, minHeight: 68 },
  circle: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  flex: { flex: 1, gap: 4 },
});
