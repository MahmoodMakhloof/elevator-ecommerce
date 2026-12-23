import { View } from 'react-native';
import { Image } from 'expo-image';
import { assetUrl } from '../config';
import { useI18n } from '../i18n/I18nProvider';
import { Icon } from './Icon';
import { Text } from './Text';
import { useTheme } from './theme';

export interface AvatarProps {
  name?: string | null;
  uri?: string | null;
  size?: number;
  /** v2 business avatars (traders, companies): rounded square (radius ≈ size/4.8). */
  square?: boolean;
  /** `ink` = navy tile with white initial (T-Contact), `inkSoft` = ink-2 tile on navy cards (T-Offer). */
  tone?: 'soft' | 'ink' | 'inkSoft';
}

function initials(name: string, square: boolean): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  // Arabic letters join («كف» reads as a word) and «ال» says nothing: one letter, without the article.
  // A «و» alone is drawn like a 9, so «وليد» gets «ول».
  if (/^[\u0600-\u06FF]/.test(parts[0] ?? '')) {
    const word = (parts[0] as string).replace(/^ال(?=..)/, '');
    return word.slice(0, word.startsWith('و') ? 2 : 1); // i18n-ignore: a letter of the name, not copy
  }
  return parts.slice(0, square ? 1 : 2).map((p) => p[0]).join('').toUpperCase();
}

/** Logo / photo, or initials on a tinted circle; a person without a name yet, the person icon. */
export function Avatar({ name, uri, size = 40, square = false, tone = 'soft' }: AvatarProps) {
  const theme = useTheme();
  const { t } = useI18n();
  const src = assetUrl(uri);
  const label = name ? t('common.a11y.avatar', { name }) : undefined;
  const shape = { width: size, height: size, borderRadius: square ? Math.round(size / 4.6) : size / 2 };
  const bg = tone === 'ink' ? theme.colors.ink : tone === 'inkSoft' ? theme.colors.ink2 : theme.colors.actionSoft;
  const fg = tone === 'soft' ? theme.colors.actionText : theme.colors.onInk;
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
      style={[shape, { backgroundColor: bg, alignItems: 'center', justifyContent: 'center' }]}
      accessibilityLabel={label}
    >
      {name ? (
        <Text style={{ color: fg, fontWeight: '700', fontSize: Math.round(size * 0.38), lineHeight: Math.round(size * 0.6) }}>{initials(name, square)}</Text>
      ) : (
        <Icon name="person-outline" size={Math.round(size * 0.46)} color={fg} />
      )}
    </View>
  );
}
