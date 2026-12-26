/**
 * «بكام؟» on WhatsApp, for whoever would rather write than send a request: the parts, their quantities and the
 * product's link are in the message already, and the assistant answers about that very product. The website's
 * `WhatsAppAsk` in the app; not shown while the admin has set no number.
 */

import { Pressable, StyleSheet } from 'react-native';
import { Button, Icon, config, useI18n, useTheme } from '@montra/core';
import { useSupportChat } from '../account/links';

export interface AskedPart {
  name: string;
  quantity: number;
  /** A catalogue product: its short link goes with the message. */
  itemId?: string;
}

export function WhatsAppAsk({ parts, square }: { parts: AskedPart[]; /** The icon alone, beside the main button. */ square?: boolean }) {
  const { t } = useI18n();
  const theme = useTheme();
  const c = theme.colors;
  const chat = useSupportChat();
  if (!chat) return null;

  const named = parts.filter((p) => p.name.trim());
  const only = named.length === 1 ? named[0] : null;
  const message = only
    ? [
        t('market.whatsapp.one', { part: only.name.trim() }),
        only.quantity > 1 ? t('market.whatsapp.quantity', { count: only.quantity }) : '',
        only.itemId ? `${config.webUrl}/items/${only.itemId}` : '',
      ]
    : named.length
      ? [t('market.whatsapp.many'), ...named.slice(0, 20).map((p) => `- ${p.name.trim()}${p.quantity > 1 ? ` (${p.quantity})` : ''}`)]
      : [t('market.whatsapp.free')];
  const open = () => chat(message.filter(Boolean).join('\n'));

  if (!square) return <Button label={t('market.whatsapp.or')} variant="whatsapp" icon="logo-whatsapp" onPress={open} fullWidth />;
  return (
    <Pressable
      onPress={open}
      accessibilityRole="button"
      accessibilityLabel={t('market.whatsapp.ask')}
      style={({ pressed }) => [styles.square, { backgroundColor: c.card, borderColor: c.borderStrong, borderRadius: theme.radius.md, opacity: pressed ? 0.85 : 1 }]}
    >
      <Icon name="logo-whatsapp" size={24} color={c.whatsapp} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  square: { width: 56, minHeight: 54, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center' },
});
