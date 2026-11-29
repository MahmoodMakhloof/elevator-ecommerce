import { useState } from 'react';
import { router } from 'expo-router';
import { View } from 'react-native';
import { Button, Card, Input, Text, normalizeDigits, toast, useI18n, useTheme } from '@montra/core';
import { isEgyptianMobile, toEgyptianLocal } from './phone';

/**
 * Open a quote request with its reference (QR-XXXXXX) and the mobile it was
 * sent with — the same lookup as the web /quote/track page, for guests or
 * requests sent from another device.
 */
export function TrackQuoteForm() {
  const { t } = useI18n();
  const theme = useTheme();
  const [ref, setRef] = useState('');
  const [phone, setPhone] = useState('');

  const open = () => {
    const reference = normalizeDigits(ref).toUpperCase().replace(/[^A-Z0-9]/g, '').replace(/^QR/, '');
    if (reference.length < 4) {
      toast.error(t('projects.quotes.track.refInvalid'));
      return;
    }
    if (!isEgyptianMobile(phone)) {
      toast.error(t('projects.quotes.form.phoneInvalid'));
      return;
    }
    router.push({ pathname: '/project/quotes/[id]', params: { id: 'track', ref: `QR-${reference}`, phone: toEgyptianLocal(phone) } });
  };

  return (
    <Card>
      <View style={{ gap: theme.spacing.md }}>
        <Text variant="subheading">{t('projects.quotes.track.title')}</Text>
        <Text variant="caption">{t('projects.quotes.track.hint')}</Text>
        <Input label={t('projects.quotes.track.reference')} placeholder="QR-AB12CD" value={ref} onChangeText={setRef} autoCapitalize="characters" ltr />
        <Input label={t('projects.quotes.form.phone')} placeholder="01xxxxxxxxx" value={phone} onChangeText={setPhone} keyboardType="phone-pad" ltr />
        <Button label={t('projects.quotes.track.open')} icon="search-outline" variant="outline" onPress={open} fullWidth />
      </View>
    </Card>
  );
}
