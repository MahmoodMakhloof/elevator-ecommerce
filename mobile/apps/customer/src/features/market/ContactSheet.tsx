/**
 * Bottom sheet after «تواصل مع التاجر»: WhatsApp first (the region's main
 * channel, with a prefilled message naming the request), then call and
 * address. Revealing the contact is what unlocks rating, so the rating form
 * lives here too (or the given rating once done).
 */

import { StyleSheet, View } from 'react-native';
import {
  Avatar,
  Button,
  Divider,
  Icon,
  Modal,
  Stars,
  Text,
  formatDate,
  formatPhone,
  useI18n,
  useMarketCopy,
  useTheme,
  type PartOffer,
  type TraderContact,
} from '@montra/core';
import { callPhone, openWhatsApp } from './contactLinks';
import { RateForm } from './RateForm';

interface Props {
  visible: boolean;
  onClose: () => void;
  offer: PartOffer | null;
  contact: TraderContact | null;
  request: { title: string; reference: string };
  onRated: (offerId: string, review: { rating: number; comment: string | null }) => void;
  /** Open with only the rating (from a "rate the trader" notification). */
  rateOnly?: boolean;
}

/**
 * Ratings open a while after the contact reveal (server: MARKET_RATING_MIN_DELAY_HOURS);
 * `rateableAt` is only known after a reload, so a contact made just now waits too.
 */
function rateLater(o: PartOffer): boolean {
  return !o.rateableAt || new Date(o.rateableAt).getTime() > Date.now();
}

export function ContactSheet({ visible, onClose, offer, contact, request, onRated, rateOnly }: Props) {
  const theme = useTheme();
  const { t, locale } = useI18n();
  const { t: mt } = useMarketCopy();
  const c = theme.colors;
  const traderName = contact?.trader.companyName ?? offer?.trader.companyName ?? '';
  const message = t('market.contact.whatsappMessage', { title: request.title, ref: request.reference });

  return (
    <Modal visible={visible && !!offer} onClose={onClose} title={traderName}>
      {offer && contact && !rateOnly ? (
        <View style={styles.gap}>
          <View style={styles.trader}>
            <Avatar name={traderName} uri={contact.trader.logo} size={48} />
            <View style={styles.flex}>
              {contact.trader.rating > 0 ? <Stars rating={contact.trader.rating} size={14} /> : null}
              {contact.trader.isVerified ? (
                <View style={styles.row}>
                  <Icon name="checkmark-circle" size={16} color={c.success} />
                  <Text variant="small" tone="success">
                    {mt('market.offer.verified')}
                  </Text>
                </View>
              ) : null}
            </View>
          </View>
          {contact.whatsappUrl ? (
            <Button
              label={t('market.contact.whatsapp')}
              variant="whatsapp"
              size="lg"
              icon="logo-whatsapp"
              fullWidth
              onPress={() => void openWhatsApp(contact.whatsappUrl!, message)}
            />
          ) : null}
          {contact.phone ? (
            <Button
              label={`${t('market.contact.call')} ${formatPhone(contact.phone)}`}
              accessibilityLabel={`${t('market.contact.call')} ${contact.phone}`}
              variant="outline"
              size="lg"
              icon="call-outline"
              fullWidth
              onPress={() => void callPhone(contact.phone!)}
            />
          ) : null}
          {!contact.whatsappUrl && !contact.phone ? <Text variant="caption">{mt('market.contact.noChannels')}</Text> : null}
          {contact.trader.address ? (
            <View style={styles.row}>
              <Icon name="location-outline" size={18} color={c.textMuted} />
              <View style={styles.flex}>
                <Text variant="label">{t('market.contact.address')}</Text>
                <Text variant="body" selectable>
                  {contact.trader.address}
                </Text>
              </View>
            </View>
          ) : null}
        </View>
      ) : null}

      {offer && !offer.montra ? (
        <View style={styles.gap}>
          {!rateOnly ? <Divider /> : null}
          {offer.myReview ? (
            <View style={styles.row}>
              <Text variant="label">{t('market.offer.yourRating')}</Text>
              <Stars rating={offer.myReview.rating} size={18} />
            </View>
          ) : rateLater(offer) ? (
            <Text variant="small">
              {offer.rateableAt ? t('market.rate.laterFrom', { date: formatDate(offer.rateableAt, locale, true) }) : mt('market.rate.later')}
            </Text>
          ) : (
            <RateForm offerId={offer.id} traderName={traderName} onDone={(review) => onRated(offer.id, review)} />
          )}
        </View>
      ) : null}
    </Modal>
  );
}

const styles = StyleSheet.create({
  gap: { gap: 12 },
  trader: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  flex: { flex: 1, gap: 4 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 6 },
});
