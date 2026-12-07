/**
 * Camera, gallery, image compression and voice notes — the "minimal typing"
 * inputs. Photos are shrunk on the device before upload: a 4–5 MB camera
 * shot becomes a few hundred KB, which matters on weak networks and keeps us
 * far below the API's 5 MB cap.
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import { Alert, Linking, Platform } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import {
  AudioModule,
  AudioQuality,
  RecordingPresets,
  setAudioModeAsync,
  useAudioRecorder,
  useAudioRecorderState,
  type RecordingOptions,
} from 'expo-audio';
import { uploadImage, uploadRequestPhotoFile, uploadRequestVoiceFile, uploadVerificationDoc, uploadVoiceNote } from './api/uploads';
import { getT } from './i18n/I18nProvider';

export interface PickedImage {
  uri: string;
  width?: number;
  height?: number;
}

export type PickResult =
  | { status: 'picked'; images: PickedImage[] }
  | { status: 'cancelled' }
  | { status: 'denied' };

function toPicked(assets: ImagePicker.ImagePickerAsset[]): PickedImage[] {
  return assets.map((a) => ({ uri: a.uri, width: a.width, height: a.height }));
}

/** Opens the camera for one photo. */
export async function takePhoto(): Promise<PickResult> {
  const perm = await ImagePicker.requestCameraPermissionsAsync();
  if (!perm.granted) return { status: 'denied' };
  // quality 1: we compress ourselves afterwards with predictable settings.
  const res = await ImagePicker.launchCameraAsync({ mediaTypes: ['images'], quality: 1, exif: false });
  if (res.canceled || !res.assets?.length) return { status: 'cancelled' };
  return { status: 'picked', images: toPicked(res.assets) };
}

/** Gallery multi-select, capped at `max`. */
export async function pickImages(max = 1): Promise<PickResult> {
  if (max < 1) return { status: 'cancelled' };
  const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
  if (!perm.granted) return { status: 'denied' };
  const res = await ImagePicker.launchImageLibraryAsync({
    mediaTypes: ['images'],
    allowsMultipleSelection: max > 1,
    selectionLimit: max,
    quality: 1,
    exif: false,
  });
  if (res.canceled || !res.assets?.length) return { status: 'cancelled' };
  return { status: 'picked', images: toPicked(res.assets.slice(0, max)) };
}

export type CompressVariant = 'photo' | 'document';

const VARIANTS: Record<CompressVariant, { maxSide: number; quality: number }> = {
  photo: { maxSide: 1600, quality: 0.8 },
  // Documents keep more pixels so small print (ID numbers, stamps) stays legible.
  document: { maxSide: 2200, quality: 0.85 },
};

export interface CompressedImage {
  uri: string;
  name: string;
  type: string;
  width: number;
  height: number;
}

/**
 * Resizes so the longest side is at most 1600 px (2200 for documents) and
 * re-encodes: WebP on Android (smaller), JPEG on iOS (WebP encoding is not
 * available on every iOS version the app supports).
 */
export async function compressImage(
  input: PickedImage | string,
  variant: CompressVariant = 'photo',
): Promise<CompressedImage> {
  const src: PickedImage = typeof input === 'string' ? { uri: input } : input;
  const { maxSide, quality } = VARIANTS[variant];

  let width: number = src.width ?? 0;
  let height: number = src.height ?? 0;
  if (!width || !height) {
    // The picker usually reports dimensions; plain URIs need one decode to learn them.
    const probe = await ImageManipulator.manipulate(src.uri).renderAsync();
    width = probe.width;
    height = probe.height;
  }

  const ctx = ImageManipulator.manipulate(src.uri);
  const longest = Math.max(width, height);
  if (longest > maxSide) {
    // Resizing one side keeps the aspect ratio.
    ctx.resize(width >= height ? { width: maxSide } : { height: maxSide });
  }
  const rendered = await ctx.renderAsync();
  const webp = Platform.OS === 'android';
  const saved = await rendered.saveAsync({ compress: quality, format: webp ? SaveFormat.WEBP : SaveFormat.JPEG });
  return {
    uri: saved.uri,
    name: `photo-${Date.now()}.${webp ? 'webp' : 'jpg'}`,
    type: webp ? 'image/webp' : 'image/jpeg',
    width: saved.width,
    height: saved.height,
  };
}

/** Compress + POST /upload/image → public URL. */
export async function uploadCompressedImage(input: PickedImage | string): Promise<string> {
  const file = await compressImage(input, 'photo');
  return (await uploadImage(file)).url;
}

/**
 * Compress + POST /market/files/photo → the private URL to send with a part
 * request (security audit 2026-12-07). The API answers request reads with
 * signed links, so screens keep rendering what it returns.
 */
export async function uploadCompressedRequestPhoto(input: PickedImage | string): Promise<string> {
  const file = await compressImage(input, 'photo');
  return (await uploadRequestPhotoFile(file)).url;
}

/** Compress (document settings) + POST /upload/verification-doc → private URL. */
export async function uploadDocumentImage(input: PickedImage | string): Promise<string> {
  const file = await compressImage(input, 'document');
  return (await uploadVerificationDoc(file)).url;
}

// ------------------------------------------------------------------ voice

export const MAX_VOICE_SECONDS = 180;

/**
 * Mono AAC in an .m4a container at 32 kbps / 22.05 kHz: clear speech at
 * ~240 KB per minute. The backend accepts M4A on both platforms (it rejects
 * the 3GP/AMR of the LOW_QUALITY preset).
 */
const SPEECH_RECORDING: RecordingOptions = {
  ...RecordingPresets.HIGH_QUALITY,
  extension: '.m4a',
  sampleRate: 22050,
  numberOfChannels: 1,
  bitRate: 32000,
  android: { ...RecordingPresets.HIGH_QUALITY.android, outputFormat: 'mpeg4', audioEncoder: 'aac' },
  ios: { ...RecordingPresets.HIGH_QUALITY.ios, audioQuality: AudioQuality.MEDIUM },
};

/**
 * started: recording now · denied: the microphone permission was refused
 * (call explainPermissionDenied('mic')) · failed: the recorder could not start
 * (another app holds the microphone, the OS refused the audio session…).
 */
export type VoiceStartResult = 'started' | 'denied' | 'failed';

export interface VoiceRecorder {
  /** Asks for the microphone if needed, then records. Never throws. */
  start: () => Promise<VoiceStartResult>;
  stop: () => Promise<string | null>;
  /** Discards the recording. */
  reset: () => void;
  recording: boolean;
  /** Elapsed seconds while recording, final length after stop. */
  durationSec: number;
  /** Local file of the finished recording. */
  uri: string | null;
  permissionDenied: boolean;
}

/** Hold-free voice note recorder, auto-stopping at MAX_VOICE_SECONDS. */
export function useVoiceRecorder(maxSeconds = MAX_VOICE_SECONDS): VoiceRecorder {
  const recorder = useAudioRecorder(SPEECH_RECORDING);
  const state = useAudioRecorderState(recorder, 250);
  const [uri, setUri] = useState<string | null>(null);
  const [finalDuration, setFinalDuration] = useState(0);
  const [permissionDenied, setPermissionDenied] = useState(false);
  const stopping = useRef(false);

  const stop = useCallback(async () => {
    if (stopping.current || !recorder.isRecording) return recorder.uri ?? null;
    stopping.current = true;
    try {
      const seconds = Math.round((state.durationMillis ?? 0) / 1000);
      await recorder.stop();
      setFinalDuration(seconds);
      setUri(recorder.uri ?? null);
      // Hand the audio route back to playback (loud speaker on iOS).
      await setAudioModeAsync({ allowsRecording: false, playsInSilentMode: true }).catch(() => undefined);
      return recorder.uri ?? null;
    } finally {
      stopping.current = false;
    }
  }, [recorder, state.durationMillis]);

  const start = useCallback(async (): Promise<VoiceStartResult> => {
    // Android: RECORD_AUDIO must be in the manifest (app.config.ts) or this answers
    // "denied" without ever showing the system prompt.
    let granted = false;
    try {
      const perm = await AudioModule.requestRecordingPermissionsAsync();
      granted = !!perm.granted;
    } catch {
      granted = false;
    }
    if (!granted) {
      setPermissionDenied(true);
      return 'denied';
    }
    setPermissionDenied(false);
    setUri(null);
    setFinalDuration(0);
    try {
      // iOS records only with allowsRecording; playsInSilentMode keeps playback audible afterwards.
      await setAudioModeAsync({ allowsRecording: true, playsInSilentMode: true });
      await recorder.prepareToRecordAsync();
      recorder.record();
      return 'started';
    } catch {
      await setAudioModeAsync({ allowsRecording: false, playsInSilentMode: true }).catch(() => undefined);
      return 'failed';
    }
  }, [recorder]);

  const reset = useCallback(() => {
    setUri(null);
    setFinalDuration(0);
  }, []);

  useEffect(() => {
    if (state.isRecording && (state.durationMillis ?? 0) >= maxSeconds * 1000) void stop();
  }, [state.isRecording, state.durationMillis, maxSeconds, stop]);

  return {
    start,
    stop,
    reset,
    recording: state.isRecording,
    durationSec: state.isRecording ? Math.floor((state.durationMillis ?? 0) / 1000) : finalDuration,
    uri,
    permissionDenied,
  };
}

/**
 * POST /upload/voice-note → URL. The recorder writes AAC in an MPEG-4
 * container (.m4a) on both platforms; the server identifies the format from
 * the bytes, so the declared type only has to be a valid audio type.
 */
export async function uploadVoice(uri: string): Promise<string> {
  const ext = /\.([a-z0-9]{2,4})$/i.exec(uri)?.[1]?.toLowerCase() ?? 'm4a';
  const type = ext === '3gp' ? 'audio/3gpp' : ext === 'aac' ? 'audio/aac' : ext === 'webm' ? 'audio/webm' : 'audio/mp4';
  const res = await uploadVoiceNote({ uri, name: `voice-${Date.now()}.${ext}`, type });
  return res.url;
}

/** Part-request voice note → POST /market/files/voice (private, security audit 2026-12-07) → URL to send. */
export async function uploadRequestVoice(uri: string): Promise<string> {
  const ext = /\.([a-z0-9]{2,4})$/i.exec(uri)?.[1]?.toLowerCase() ?? 'm4a';
  const type = ext === '3gp' ? 'audio/3gpp' : ext === 'aac' ? 'audio/aac' : ext === 'webm' ? 'audio/webm' : 'audio/mp4';
  const res = await uploadRequestVoiceFile({ uri, name: `voice-${Date.now()}.${ext}`, type });
  return res.url;
}

export type MediaPermission = 'camera' | 'gallery' | 'mic';

const PERMISSION_MESSAGE: Record<MediaPermission, string> = {
  camera: 'common.media.permissionCamera',
  gallery: 'common.media.permissionGallery',
  mic: 'common.media.permissionMic',
};

/**
 * A refused permission must not be a dead end: once refused the OS stops
 * asking, so explain why it is needed and offer «فتح الإعدادات».
 */
export function explainPermissionDenied(kind: MediaPermission): void {
  const t = getT();
  Alert.alert(t('common.media.permissionTitle'), t(PERMISSION_MESSAGE[kind]), [
    { text: t('common.cancel'), style: 'cancel' },
    { text: t('common.media.openSettings'), onPress: () => void Linking.openSettings().catch(() => undefined) },
  ]);
}
