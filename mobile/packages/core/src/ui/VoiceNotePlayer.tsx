import { Pressable, StyleSheet, View } from 'react-native';
import { setAudioModeAsync, useAudioPlayer, useAudioPlayerStatus } from 'expo-audio';
import { assetUrl } from '../config';
import { useI18n } from '../i18n/I18nProvider';
import { Icon } from './Icon';
import { Text } from './Text';
import { useTheme } from './theme';

export interface VoiceNotePlayerProps {
  /** Remote URL/path from the API or a local recording URI. */
  uri: string;
  onDelete?: () => void;
}

function mmss(totalSeconds: number): string {
  const s = Math.max(0, Math.round(totalSeconds));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

/** Play/pause bar for a request's voice note (customer draft and trader view). */
export function VoiceNotePlayer({ uri, onDelete }: VoiceNotePlayerProps) {
  const theme = useTheme();
  const { t } = useI18n();
  const player = useAudioPlayer({ uri: assetUrl(uri) ?? uri });
  const status = useAudioPlayerStatus(player);
  const c = theme.colors;
  const duration = status.duration || 0;
  const progress = duration > 0 ? Math.min(1, status.currentTime / duration) : 0;

  const toggle = () => {
    if (status.playing) {
      player.pause();
      return;
    }
    if (duration > 0 && status.currentTime >= duration - 0.2) void player.seekTo(0);
    // Audible with the iPhone silent switch on, and out of the loudspeaker (not the earpiece) after a recording.
    void setAudioModeAsync({ playsInSilentMode: true, allowsRecording: false })
      .catch(() => undefined)
      .then(() => player.play());
  };

  return (
    <View style={[styles.wrap, { backgroundColor: c.accent, borderRadius: theme.radius.lg }]}>
      <Pressable
        onPress={toggle}
        hitSlop={8}
        accessibilityRole="button"
        accessibilityLabel={status.playing ? t('common.media.pauseVoice') : t('common.media.playVoice')}
        style={[styles.play, { backgroundColor: c.primary }]}
      >
        <Icon name={status.playing ? 'pause' : 'play'} size={20} color={c.onPrimary} />
      </Pressable>
      {/* Progress runs from the start edge, so it fills right-to-left in Arabic. */}
      <View style={[styles.track, { backgroundColor: c.border }]}>
        <View style={[styles.fill, { width: `${progress * 100}%`, backgroundColor: c.primary }]} />
      </View>
      <Text variant="small" style={{ color: c.accentText }}>
        {mmss(status.playing || status.currentTime > 0 ? status.currentTime : duration)}
      </Text>
      {onDelete ? (
        <Pressable onPress={onDelete} hitSlop={8} accessibilityRole="button" accessibilityLabel={t('common.media.deleteVoice')}>
          <Icon name="trash-outline" size={20} color={c.danger} />
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 8 },
  play: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  track: { flex: 1, height: 4, borderRadius: 2, overflow: 'hidden' },
  fill: { height: 4 },
});
