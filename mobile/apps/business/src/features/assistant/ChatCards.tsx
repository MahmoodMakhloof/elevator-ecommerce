/**
 * Business app copy of the customer app's assistant cards (same contract):
 * cards under an assistant reply («مساعد مونترا», POST /chat/message `cards`):
 * orders, lists (requests, jobs, tickets), offers compared, a trader's contact
 * after a confirmed reveal, links, and the confirm card «تأكيد / إلغاء» — the
 * only way a confirm-required action runs (POST /chat/actions/:id/confirm).
 * Labels arrive localized from the server; `link.app` opens the owning screen.
 */
import { useState } from 'react';
import { Linking, Pressable, StyleSheet, View } from 'react-native';
import { router, type Href } from 'expo-router';
import { Badge, Button, Icon, Price, Text, projectsApi, useI18n, useTheme, type BadgeTone } from '@montra/core';

const TONE: Record<projectsApi.ChatCardTone, BadgeTone> = {
  neutral: 'neutral',
  info: 'electric',
  success: 'success',
  warning: 'warning',
  danger: 'danger',
};

/**
 * Business-app routes only. Customer screens (store orders, the customer's own
 * requests) have no route here: those cards show without a link. A support
 * ticket opens the business support screen.
 */
const BUSINESS_ROUTES = /^\/(\(trader\)|\(factory\)|trader|factory|tenders|used|account)(\/|$)/;

export const appHref = (link?: projectsApi.ChatCardLink): Href | null => {
  const raw = link?.app;
  if (!raw || !raw.startsWith('/') || raw.startsWith('//')) return null;
  const mapped = raw.startsWith('/support/') ? `/account${raw}` : raw === '/support' ? '/account/support' : raw;
  return BUSINESS_ROUTES.test(mapped) ? (mapped as Href) : null;
};

const safeWhatsapp = (url: string | null) => (url && /^https:\/\/(wa\.me|api\.whatsapp\.com)\//.test(url) ? url : null);
const telUrl = (phone: string | null) => {
  const d = (phone ?? '').replace(/[^\d+]/g, '');
  return d.length >= 6 ? `tel:${d}` : null;
};

function Pressed({ link, label, children, style }: { link?: projectsApi.ChatCardLink; label: string; children: React.ReactNode; style?: object }) {
  const theme = useTheme();
  const href = appHref(link);
  if (!href) return <View style={style}>{children}</View>;
  return (
    <Pressable
      onPress={() => router.push(href)}
      accessibilityRole="link"
      accessibilityLabel={label}
      style={({ pressed }) => [style, { backgroundColor: pressed ? theme.colors.muted : undefined, minHeight: 44 }]}
    >
      {children}
    </Pressable>
  );
}

function ConfirmCard({ card, onResult }: { card: projectsApi.ChatConfirmCard; onResult: (r: projectsApi.ChatActionResult) => void }) {
  const { t } = useI18n();
  const theme = useTheme();
  const c = theme.colors;
  const [state, setState] = useState<'idle' | 'busy' | 'done' | 'dismissed' | 'error'>('idle');
  const [error, setError] = useState<string | null>(null);

  const run = async (kind: 'confirm' | 'cancel') => {
    if (state === 'busy' || state === 'done' || state === 'dismissed') return;
    setState('busy');
    setError(null);
    try {
      const res = kind === 'confirm' ? await projectsApi.confirmChatAction(card.actionId) : await projectsApi.cancelChatAction(card.actionId);
      setState(res.status === 'DONE' ? 'done' : 'dismissed');
      onResult(res);
    } catch (err) {
      const e = err as { status?: number; message?: string; body?: { message?: unknown } };
      const status = e.status;
      const msg = typeof e.body?.message === 'string' ? e.body.message : null;
      if (status === 409 || status === 410) {
        setState('dismissed');
        setError(msg ?? t('shared.assistant.actionExpired'));
      } else {
        setState('error');
        setError(msg ?? t('shared.assistant.actionFailed'));
      }
    }
  };

  const settled = state === 'done' || state === 'dismissed';
  return (
    <View accessible={false} style={[styles.card, { borderColor: c.borderStrong, backgroundColor: c.card, borderRadius: theme.radius.lg, gap: theme.spacing.xs }]}>
      <Text variant="label">{card.title}</Text>
      {card.lines.map((l, i) => (
        <Text key={i} variant="small" tone="muted">
          {l}
        </Text>
      ))}
      {card.amount ? <Price amount={card.amount.value} currency={card.amount.currency} variant="label" /> : null}
      {card.note ? (
        <Text variant="small" tone="muted">
          {card.note}
        </Text>
      ) : null}
      {error ? (
        <Text variant="small" tone="danger" accessibilityLiveRegion="polite">
          {error}
        </Text>
      ) : null}
      {settled ? (
        <Text variant="small" tone="muted" accessibilityLiveRegion="polite">
          {state === 'done' ? t('shared.assistant.confirmed') : t('shared.assistant.dismissed')}
        </Text>
      ) : (
        <View style={{ flexDirection: 'row', gap: theme.spacing.sm, marginTop: theme.spacing.xs }}>
          <Button label={state === 'busy' ? t('shared.assistant.confirming') : card.confirmLabel} onPress={() => void run('confirm')} loading={state === 'busy'} style={{ flex: 1 }} />
          <Button label={card.cancelLabel} variant="outline" onPress={() => void run('cancel')} disabled={state === 'busy'} style={{ flex: 1 }} />
        </View>
      )}
    </View>
  );
}

export function ChatCards({ cards, onActionResult }: { cards: projectsApi.ChatCard[]; onActionResult: (r: projectsApi.ChatActionResult) => void }) {
  const { t } = useI18n();
  const theme = useTheme();
  const c = theme.colors;
  const box = [styles.card, { borderColor: c.border, backgroundColor: c.card, borderRadius: theme.radius.lg }];

  return (
    <View style={{ alignSelf: 'stretch', gap: theme.spacing.sm }}>
      {cards.map((card, i) => {
        if (card.kind === 'confirm') return <ConfirmCard key={card.actionId} card={card} onResult={onActionResult} />;
        if (card.kind === 'contact') {
          const tel = telUrl(card.phone);
          const wa = safeWhatsapp(card.whatsappUrl);
          return (
            <View key={i} style={[box, { gap: theme.spacing.xs }]}>
              <Text variant="label">{card.title}</Text>
              {card.phone ? (
                <Text variant="body" style={{ writingDirection: 'ltr' }} selectable>
                  {card.phone}
                </Text>
              ) : null}
              {card.subtitle ? (
                <Text variant="small" tone="muted">
                  {card.subtitle}
                </Text>
              ) : null}
              <View style={{ flexDirection: 'row', gap: theme.spacing.sm }}>
                {tel ? <Button label={t('shared.assistant.call')} icon="call-outline" onPress={() => void Linking.openURL(tel)} style={{ flex: 1 }} /> : null}
                {wa ? <Button label={t('shared.assistant.whatsapp')} icon="logo-whatsapp" variant="whatsapp" onPress={() => void Linking.openURL(wa)} style={{ flex: 1 }} /> : null}
              </View>
            </View>
          );
        }
        if (card.kind === 'offers' || card.kind === 'list') {
          return (
            <View key={i} style={[box, { padding: 0, overflow: 'hidden' }]}>
              <Pressed link={card.link} label={t('shared.assistant.openCard', { title: card.title })} style={[styles.row, { borderBottomWidth: StyleSheet.hairlineWidth, borderColor: c.border }]}>
                <View style={{ flex: 1 }}>
                  <Text variant="label" numberOfLines={1}>
                    {card.title}
                  </Text>
                  {card.subtitle ? (
                    <Text variant="small" tone="muted">
                      {card.subtitle}
                    </Text>
                  ) : null}
                </View>
                {appHref(card.link) ? <Icon name="chevron-forward" size={18} color={c.textMuted} flipRTL /> : null}
              </Pressed>
              {card.rows.map((row, j) => (
                <Pressed
                  key={row.id}
                  link={row.link}
                  label={t('shared.assistant.openCard', { title: row.title })}
                  style={[styles.row, j > 0 ? { borderTopWidth: StyleSheet.hairlineWidth, borderColor: c.border } : null]}
                >
                  <View style={{ flex: 1, gap: 2 }}>
                    <Text variant="body" numberOfLines={1}>
                      {row.title}
                    </Text>
                    {row.subtitle ? (
                      <Text variant="small" tone="muted" numberOfLines={2}>
                        {row.subtitle}
                      </Text>
                    ) : null}
                    {row.badges?.length ? (
                      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 4 }}>
                        {row.badges.map((b, k) => (
                          <Badge key={k} label={b.label} tone={TONE[b.tone] ?? 'neutral'} size="sm" />
                        ))}
                      </View>
                    ) : null}
                  </View>
                  {row.amount ? <Price amount={row.amount.value} currency={row.amount.currency} variant="label" /> : null}
                </Pressed>
              ))}
            </View>
          );
        }
        const info = card as projectsApi.ChatInfoCard;
        return (
          <Pressed key={i} link={info.link} label={t('shared.assistant.openCard', { title: info.title })} style={[box, styles.row, { padding: 12 }]}>
            <View style={{ flex: 1, gap: 2 }}>
              <Text variant="label">{info.title}</Text>
              {info.subtitle ? (
                <Text variant="small" tone="muted">
                  {info.subtitle}
                </Text>
              ) : null}
              {info.meta?.map((m, k) => (
                <Text key={k} variant="small" tone="muted">
                  {m}
                </Text>
              ))}
              {info.badge ? (
                <View style={{ flexDirection: 'row' }}>
                  <Badge label={info.badge.label} tone={TONE[info.badge.tone] ?? 'neutral'} size="sm" />
                </View>
              ) : null}
            </View>
            {info.amount ? <Price amount={info.amount.value} currency={info.amount.currency} variant="label" /> : null}
            {appHref(info.link) ? <Icon name="chevron-forward" size={18} color={c.textMuted} flipRTL /> : null}
          </Pressed>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderWidth: 1, padding: 12 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 12, paddingVertical: 10 },
});
