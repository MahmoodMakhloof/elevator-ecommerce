import { useEffect, useState } from 'react';
import { View } from 'react-native';
import { Button, Chip, Loading, Modal, Price, Text, traderApi, useI18n, useTheme } from '@montra/core';

/**
 * Pick the shipment size. Used to ship (ASSIGNED → SHIPPED) and to correct
 * the size afterwards. Prices per size come from the platform rate table
 * (GET …/shipping-quotes); if that fails the trader can still pick a size.
 */
export function ShipSheet({
  visible,
  subOrderId,
  current,
  mode,
  onClose,
  onSubmit,
}: {
  visible: boolean;
  subOrderId: string;
  current: traderApi.ShippingClass | null;
  mode: 'ship' | 'repick';
  onClose: () => void;
  onSubmit: (cls: traderApi.ShippingClass) => Promise<void>;
}) {
  const { t } = useI18n();
  const theme = useTheme();
  const [quotes, setQuotes] = useState<traderApi.ShippingQuotes | null>(null);
  const [loading, setLoading] = useState(false);
  const [choice, setChoice] = useState<traderApi.ShippingClass | null>(current);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!visible) return;
    let alive = true;
    setError(null);
    setChoice(current);
    setLoading(true);
    traderApi
      .shippingQuotes(subOrderId)
      .then((q) => {
        if (!alive) return;
        setQuotes(q);
        setChoice((c) => c ?? q.suggestedClass);
      })
      .catch(() => undefined)
      .finally(() => alive && setLoading(false));
    return () => {
      alive = false;
    };
  }, [visible, subOrderId, current]);

  const submit = async () => {
    if (!choice) {
      setError(t('trader.orders.sizeRequired'));
      return;
    }
    setBusy(true);
    try {
      await onSubmit(choice);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      visible={visible}
      onClose={onClose}
      title={mode === 'ship' ? t('trader.orders.shipTitle') : t('trader.orders.changeSize')}
      footer={
        <Button
          label={mode === 'ship' ? t('trader.orders.confirmShip') : t('common.save')}
          icon={mode === 'ship' ? 'cube-outline' : 'save-outline'}
          variant="electric"
          fullWidth
          loading={busy}
          onPress={() => void submit()}
        />
      }
    >
      <Text variant="caption">{t('trader.orders.shipHint')}</Text>
      <Text variant="label">{t('trader.orders.shipmentSize')}</Text>
      {loading ? <Loading inline /> : null}
      <View style={{ gap: theme.spacing.sm }} accessibilityRole="radiogroup">
        {traderApi.SHIPPING_CLASSES.map((cls) => {
          const cost = quotes?.quotes.find((q) => q.shippingClass === cls)?.cost;
          return (
            <View key={cls} style={{ flexDirection: 'row', alignItems: 'center', gap: theme.spacing.sm }}>
              <Chip
                label={`${t(`trader.orders.shippingClasses.${cls}`)}${quotes?.suggestedClass === cls ? ` · ${t('trader.orders.suggested')}` : ''}`}
                selected={choice === cls}
                onPress={() => {
                  setChoice(cls);
                  setError(null);
                }}
              />
              {cost !== undefined ? <Price amount={cost} currency={traderApi.STORE_CURRENCY} variant="caption" /> : null}
            </View>
          );
        })}
      </View>
      {error ? (
        <Text variant="caption" tone="danger" accessibilityLiveRegion="polite">
          {error}
        </Text>
      ) : null}
    </Modal>
  );
}
