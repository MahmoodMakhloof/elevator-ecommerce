/**
 * Shared by the request and offer screens: reveal a trader's contact (which
 * the API records, enabling rating), open the sheet, and reflect contact /
 * rating in the loaded request optimistically.
 */

import { useCallback, useState } from 'react';
import { errorMessage, marketApi, toast, useI18n, type PartOffer, type PartRequestDetail, type TraderContact } from '@montra/core';

type SetRequest = (fn: (prev: PartRequestDetail | undefined) => PartRequestDetail | undefined) => void;

function patchOffer(req: PartRequestDetail | undefined, offerId: string, patch: Partial<PartOffer>) {
  return req ? { ...req, offers: req.offers.map((o) => (o.id === offerId ? { ...o, ...patch } : o)) } : req;
}

export function useContactFlow(setRequest: SetRequest) {
  const { t } = useI18n();
  const [revealing, setRevealing] = useState<string | null>(null);
  const [sheet, setSheet] = useState<{ offerId: string; contact: TraderContact | null; rateOnly: boolean } | null>(null);

  const reveal = useCallback(
    async (offer: PartOffer) => {
      setRevealing(offer.id);
      try {
        const contact = await marketApi.revealContact(offer.id);
        // The reveal returns the offer text unmasked (phones in the note were hidden until now).
        setRequest((r) =>
          patchOffer(r, offer.id, {
            contacted: true,
            contactMasked: false,
            contactedAt: offer.contactedAt ?? new Date().toISOString(),
            ...(contact.note !== undefined ? { note: contact.note } : {}),
            ...(contact.origin !== undefined ? { origin: contact.origin } : {}),
            ...(contact.options ? { options: contact.options } : {}),
            ...(contact.lineItems !== undefined ? { lineItems: contact.lineItems } : {}),
            ...(contact.attachment !== undefined ? { attachment: contact.attachment } : {}),
          }),
        );
        setSheet({ offerId: offer.id, contact, rateOnly: false });
      } catch (err) {
        toast.error(`${t('market.offer.contactFailed')} ${errorMessage(err, t)}`);
      } finally {
        setRevealing(null);
      }
    },
    [setRequest, t],
  );

  const openRating = useCallback((offerId: string) => setSheet({ offerId, contact: null, rateOnly: true }), []);

  const onRated = useCallback(
    (offerId: string, review: { rating: number; comment: string | null }) => {
      setRequest((r) => patchOffer(r, offerId, { myReview: review, contacted: true }));
      setSheet(null);
    },
    [setRequest],
  );

  return { revealing, sheet, reveal, openRating, onRated, closeSheet: () => setSheet(null) };
}
