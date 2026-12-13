/**
 * One managed-market conversation (customer app and business app share it): bubbles, a composer, one photo at a time.
 * The customer sees «تاجر #N», the trader «العميل»; phone numbers and links come back as «[محجوب]».
 */
import { useEffect, useRef, useState } from 'react';
import { FlatList, Image, Pressable, StyleSheet, View } from 'react-native';
import { pickImages, uploadCompressedRequestPhoto, type PickedImage } from '../media';
import { useI18n } from '../i18n/I18nProvider';
import { Icon } from '../ui/Icon';
import { Input } from '../ui/Input';
import { Loading } from '../ui/Loading';
import { Text } from '../ui/Text';
import { toast } from '../ui/Toast';
import { useTheme } from '../ui/theme';
import { useThreadChat } from './useThreadChat';
import type { ChatMessage } from './api';
import { InvoiceCard, InvoiceComposer } from './InvoiceCard';


function timeOf(iso: string): string {
  try {
    return new Date(iso).toLocaleTimeString('ar-EG-u-nu-latn', { hour: '2-digit', minute: '2-digit' });
  } catch {
    return '';
  }
}

export function ChatRoom({ threadId, mine }: { threadId: string; mine: 'CUSTOMER' | 'TRADER' }) {
  const theme = useTheme();
  const { t } = useI18n();
  const c = theme.colors;
  const chat = useThreadChat(threadId);
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  const [photo, setPhoto] = useState<{ local: PickedImage; url: string } | null>(null);
  const [uploading, setUploading] = useState(false);
  const list = useRef<FlatList<ChatMessage>>(null);
  const open = chat.meta?.chatOpen !== false;

  useEffect(() => {
    const t = setTimeout(() => list.current?.scrollToEnd({ animated: true }), 50);
    return () => clearTimeout(t);
  }, [chat.messages.length]);

  const submit = async () => {
    const t = text.trim();
    if ((!t && !photo) || sending) return;
    setSending(true);
    const r = await chat.send({ text: t, attachments: photo ? [photo.url] : [] });
    setSending(false);
    if (r.ok) {
      setText('');
      setPhoto(null);
    } else toast.error(r.message);
  };

  const attach = async () => {
    const res = await pickImages(1);
    if (res.status !== 'picked') return;
    setUploading(true);
    try {
      const url = await uploadCompressedRequestPhoto(res.images[0]);
      setPhoto({ local: res.images[0], url });
    } catch {
      toast.error(t('common.chat.photoFailed'));
    } finally {
      setUploading(false);
    }
  };

  if (chat.loading) return <Loading />;
  if (chat.error) {
    return (
      <View style={styles.center}>
        <Text tone="danger" center>
          {t('common.chat.failed')}
        </Text>
      </View>
    );
  }

  return (
    <View style={styles.flex}>
      {!chat.live ? (
        <View style={[styles.banner, { backgroundColor: c.card, borderColor: c.border }]}>
          <Icon name="cloud-offline-outline" size={16} color={c.textMuted} />
          <Text variant="small" tone="muted">
            {t('common.chat.offline')}
          </Text>
        </View>
      ) : null}
      <FlatList
        ref={list}
        style={styles.flex}
        contentContainerStyle={{ gap: theme.spacing.sm, padding: theme.spacing.md }}
        data={chat.messages}
        keyExtractor={(m) => m.id}
        ListHeaderComponent={
          chat.hasMore ? (
            <Pressable onPress={() => void chat.loadMore()} accessibilityRole="button" style={styles.older}>
              <Text tone="link" variant="label">
                {t('common.chat.older')}
              </Text>
            </Pressable>
          ) : null
        }
        ListEmptyComponent={
          <Text tone="muted" center>
            {t('common.chat.empty')}
          </Text>
        }
        renderItem={({ item: m }) => {
          if (m.kind === 'INVOICE' && m.invoiceId) {
            return <InvoiceCard invoiceId={m.invoiceId} refreshKey={chat.messages.length} side={mine} />;
          }
          if (m.senderRole === 'SYSTEM') {
            return (
              <View style={[styles.system, { backgroundColor: c.card }]}>
                <Text variant="small" tone="muted" center>
                  {m.body}
                </Text>
              </View>
            );
          }
          const own = m.senderRole === mine;
          return (
            <View style={[styles.row, own ? styles.own : styles.other]}>
              <View style={[styles.bubble, { backgroundColor: own ? c.action : c.card, borderColor: c.border }]}>
                {m.attachments.map((a) => (
                  <Image key={a.url} source={{ uri: a.url }} style={styles.image} resizeMode="cover" />
                ))}
                {m.body ? <Text style={{ color: own ? c.onAction : c.text }}>{m.body}</Text> : null}
                <Text variant="small" style={{ color: own ? c.onAction : c.textMuted }}>
                  {timeOf(m.createdAt)}
                </Text>
              </View>
            </View>
          );
        }}
      />
      {open ? (
        <View style={[styles.composer, { borderTopColor: c.border, backgroundColor: c.background, padding: theme.spacing.md, gap: theme.spacing.sm }]}>
          {photo ? <Image source={{ uri: photo.local.uri }} style={styles.preview} /> : null}
          {mine === 'TRADER' ? <InvoiceComposer threadId={threadId} /> : null}
          <Text variant="small" tone="muted">
            {t('common.chat.noPhone')}
          </Text>
          <View style={styles.inputRow}>
            <Pressable onPress={() => void attach()} disabled={uploading || !!photo} accessibilityRole="button" accessibilityLabel={t('common.chat.photo')} style={[styles.iconBtn, { borderColor: c.borderStrong, backgroundColor: c.card }]}>
              <Icon name="image-outline" size={22} color={c.text} />
            </Pressable>
            <Input
              containerStyle={styles.flex}
              value={text}
              onChangeText={setText}
              placeholder={t('common.chat.placeholder')}
              multiline
              maxLength={2000}
              accessibilityLabel={t('common.chat.placeholder')}
            />
            <Pressable
              onPress={() => void submit()}
              disabled={sending || (!text.trim() && !photo)}
              accessibilityRole="button"
              accessibilityLabel={t('common.chat.send')}
              style={[styles.iconBtn, { backgroundColor: c.action, borderColor: c.action, opacity: sending || (!text.trim() && !photo) ? 0.5 : 1 }]}
            >
              <Icon name="send" size={22} color={c.onAction} />
            </Pressable>
          </View>
        </View>
      ) : (
        <View style={styles.center}>
          <Text tone="muted" center>
            {t('common.chat.closed')}
          </Text>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  center: { padding: 24, alignItems: 'center', justifyContent: 'center' },
  banner: { flexDirection: 'row', alignItems: 'center', gap: 8, padding: 12, borderBottomWidth: 1 },
  older: { minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  system: { alignSelf: 'center', maxWidth: '90%', borderRadius: 8, paddingHorizontal: 12, paddingVertical: 8 },
  row: { flexDirection: 'row' },
  own: { justifyContent: 'flex-start' },
  other: { justifyContent: 'flex-end' },
  bubble: { maxWidth: '85%', borderRadius: 12, borderWidth: 1, paddingHorizontal: 12, paddingVertical: 8, gap: 4 },
  image: { width: 220, height: 160, borderRadius: 8 },
  preview: { width: 64, height: 64, borderRadius: 8 },
  composer: { borderTopWidth: 1 },
  inputRow: { flexDirection: 'row', alignItems: 'flex-end', gap: 8 },
  iconBtn: { width: 44, height: 44, borderRadius: 8, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center' },
});
