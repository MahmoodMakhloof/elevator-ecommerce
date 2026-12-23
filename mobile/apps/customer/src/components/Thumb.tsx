/**
 * A small square photo in a list row (request, order), with an icon when there is none.
 * Decorative: the row around it carries the label.
 */

import { View } from 'react-native';
import { Image } from 'expo-image';
import { Icon, useTheme, type IconName } from '@montra/core';

export function Thumb({ uri, size, icon = 'cube-outline' }: { uri: string | null | undefined; size: number; icon?: IconName }) {
  const theme = useTheme();
  const c = theme.colors;
  return (
    <View
      style={{
        width: size,
        height: size,
        borderRadius: theme.radius.sm,
        borderWidth: uri ? 1 : 0,
        borderColor: c.border,
        backgroundColor: uri ? c.muted : c.actionSoft,
        overflow: 'hidden',
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      {uri ? (
        <Image source={{ uri }} style={{ width: '100%', height: '100%' }} contentFit="cover" cachePolicy="memory-disk" recyclingKey={uri} transition={150} accessible={false} />
      ) : (
        <Icon name={icon} size={Math.round(size * 0.46)} color={c.actionText} />
      )}
    </View>
  );
}
