/**
 * «غير متوفر»: why (OUT_OF_STOCK / NOT_MY_CATEGORY / PRICE_UNKNOWN / OTHER + note), then
 * POST …/decline hides the request and stops its reminders. Used by the request's own screen
 * and by the first card of the inbox.
 */

import { DECLINE_REASONS, marketApi, toast, useI18n, type DeclineReason } from '@montra/core';
import { ReasonSheet } from '../shared/ReasonSheet';
import { actionErrorMessage } from '../shared/errors';

export function DeclineSheet({ requestId, onClose, onDeclined }: { /** Open while set. */ requestId: string | null; onClose: () => void; onDeclined: (requestId: string) => void }) {
  const { t } = useI18n();
  const decline = async (reason: DeclineReason | null, note: string) => {
    if (!reason || !requestId) return;
    try {
      await marketApi.declineRequest(requestId, { reason, ...(note ? { note: note.slice(0, 500) } : {}) });
      toast.success(t('trader.offer.declined'));
      onDeclined(requestId);
    } catch (err) {
      toast.error(actionErrorMessage(err, t));
    }
  };
  return (
    <ReasonSheet<DeclineReason>
      visible={!!requestId}
      onClose={onClose}
      title={t('seller.decline.title')}
      hint={t('seller.decline.hint')}
      reasons={DECLINE_REASONS.map((r) => ({ key: r, label: t(`seller.decline.reasons.${r}`) }))}
      notesRequiredFor="OTHER"
      notesLabel={t('seller.decline.note')}
      notesPlaceholder={t('seller.decline.notePlaceholder')}
      submitLabel={t('seller.decline.confirm')}
      onSubmit={decline}
    />
  );
}
