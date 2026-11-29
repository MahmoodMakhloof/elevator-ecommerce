import { View } from 'react-native';
import { Image } from 'expo-image';
import { assetUrl } from '../config';
import { useI18n } from '../i18n/I18nProvider';
import { Text } from './Text';
import { useTheme } from './theme';

export interface AvatarProps {
  name?: string | null;
  uri?: string | null;
  size?: number;
}

function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  return parts.slice(0, 2).map((p) => p[0]).join('').toUpperCase();
}

/** Logo / photo, or initials on a tinted circle. */
export function Avatar({ name, uri, size = 40 }: AvatarProps) {
  const theme = useTheme();
  const { t } = useI18n();
  const src = assetUrl(uri);
  const label = name ? t('common.a11y.avatar', { name }) : undefined;
  const shape = { width: size, height: size, borderRadius: size / 2 };
  if (src) {
    return (
      <Image
        source={{ uri: src }}
        style={[shape, { backgroundColor: theme.colors.muted }]}
        contentFit="cover"
        accessibilityLabel={label}
        transition={150}
      />
    );
  }
  return (
    <View
      style={[shape, { backgroundColor: theme.colors.accent, alignItems: 'center', justifyContent: 'center' }]}
      accessibilityLabel={label}
    >
      <Text style={{ color: theme.colors.accentText, fontWeight: '700', fontSize: size * 0.4 }}>{name ? initials(name) : '?'}</Text>
    </View>
  );
}
