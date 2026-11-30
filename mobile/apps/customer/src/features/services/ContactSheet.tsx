/** OWNER: agent "PROVIDERS". After «تواصل»: WhatsApp first, then call; the offer text unmasked. */

import { Linking, StyleSheet, View } from 'react-native';
import { Button, Modal, Text, useI18n, type servicesApi } from '@montra/core';

interface Props {
  visible: boolean;
  onClose: () => void;
  name: string;
  contact: servicesApi.ProviderContact | null;
}

export function ContactSheet({ visible, onClose, name, contact }: Props) {
  const { t } = useI18n();
  return (
    <Modal visible={visible && !!contact} onClose={onClose} title={t('services.contact.title', { name })}>
      {contact ? (
        <View style={styles.gap}>
          {contact.whatsappUrl ? (
            <Button
              label={t('services.contact.whatsapp')}
              variant="whatsapp"
              size="lg"
              icon="logo-whatsapp"
              fullWidth
              onPress={() => void Linking.openURL(contact.whatsappUrl!).catch(() => undefined)}
            />
          ) : null}
          {contact.phone ? (
            <Button
              label={t('services.contact.call')}
              variant="outline"
              size="lg"
              icon="call-outline"
              fullWidth
              onPress={() => void Linking.openURL(`tel:${contact.phone}`).catch(() => undefined)}
            />
          ) : null}
          {!contact.phone && !contact.whatsappUrl ? <Text tone="muted">{t('services.contact.noPhone')}</Text> : null}
          {contact.note || contact.availability ? (
            <View style={styles.gapSm}>
              <Text variant="label">{t('services.contact.note')}</Text>
              {contact.availability ? <Text>{contact.availability}</Text> : null}
              {contact.note ? <Text>{contact.note}</Text> : null}
            </View>
          ) : null}
        </View>
      ) : null}
    </Modal>
  );
}

const styles = StyleSheet.create({ gap: { gap: 12 }, gapSm: { gap: 4 } });
